import { hasAdminRequestPermission } from './adminPermissionPolicy.js';

export const isParticipantAssignment = (assignment) => assignment?.audience !== 'trainer';

export async function hasTrainerOnlyAssetBinding(queryable, assetId) {
  const result = await queryable.query(
    `select 1 from training_programs p
    cross join lateral jsonb_array_elements(coalesce(p.document_assignments,'[]'::jsonb)) a(item)
    cross join admin_templates_state t
    cross join lateral jsonb_array_elements(coalesce(t.payload->'documents','[]'::jsonb)) d(item)
    where a.item->>'audience'='trainer' and d.item->>'id'=a.item->>'documentId'
      and (d.item->'sourceFile'->>'assetId'=$1 or substring(d.item->'sourceFile'->>'url' from '/api/uploads/([^/?#]+)')=$1) limit 1`,
    [assetId],
  );
  return result.rowCount > 0;
}

export async function loadTrainerResources(queryable, sessionId) {
  const result = await queryable.query(
    `
    select distinct on (d.item->>'id') d.item as document
    from training_sessions s join training_programs p on p.id=s.program_id
    join lateral (
      select payload from admin_templates_state
      where state_key in (case when p.site_variant in ('conferences','soirees') then 'variant:conferences' else 'variant:simghef' end,'global')
      order by (state_key<>'global') desc limit 1
    ) t on true
    cross join lateral jsonb_array_elements(coalesce(p.document_assignments,'[]'::jsonb)) a(item)
    join lateral jsonb_array_elements(coalesce(t.payload->'documents','[]'::jsonb)) d(item) on d.item->>'id'=a.item->>'documentId'
    where s.id=$1 and a.item->>'audience' in ('trainer','both')
  `,
    [sessionId],
  );
  return result.rows
    .map(({ document }) => ({
      id: document.id,
      title: document.title,
      fileName: document.sourceFile?.fileName || '',
      assetId:
        document.sourceFile?.assetId ||
        /\/api\/uploads\/([^/?#]+)/.exec(document.sourceFile?.url || '')?.[1] ||
        '',
    }))
    .filter((document) => document.assetId);
}

export function createPortalAssetAuthorization({
  pool,
  resolveAdminSessionFromRequest,
  resolveUserSessionFromRequest,
}) {
  return async function authorizePortalAsset(req, res, assetId) {
    const orders = await pool.query(
      `select o.trainer_user_id,o.session_id,o.revoked_at
      from trainer_mission_orders o join session_generated_documents d on d.id=o.generated_document_id
      where d.uploaded_asset_id=$1`,
      [assetId],
    );
    const bindings = await pool.query(
      `
      select p.id as program_id,a.item->>'audience' as audience
      from training_programs p cross join lateral jsonb_array_elements(coalesce(p.document_assignments,'[]'::jsonb)) a(item)
      join admin_templates_state t on t.state_key in ('global',case when p.site_variant in ('conferences','soirees') then 'variant:conferences' else 'variant:simghef' end)
      cross join lateral jsonb_array_elements(coalesce(t.payload->'documents','[]'::jsonb)) d(item)
      where d.item->>'id'=a.item->>'documentId'
        and (d.item->'sourceFile'->>'assetId'=$1 or substring(d.item->'sourceFile'->>'url' from '/api/uploads/([^/?#]+)')=$1)
        and a.item->>'audience' in ('participant','trainer','both')
    `,
      [assetId],
    );
    if (!orders.rowCount && !bindings.rowCount) return null;
    if (!orders.rowCount && !bindings.rows.some((binding) => binding.audience === 'trainer')) {
      const asset = await pool.query('select document_visibility from uploaded_assets where id=$1', [assetId]);
      if (asset.rows[0]?.document_visibility === 'public') return null;
    }
    const admin = await resolveAdminSessionFromRequest(req);
    if (admin && hasAdminRequestPermission(admin.session, { originalUrl: '/uploads/' + assetId }))
      return true;
    const context = await resolveUserSessionFromRequest(req);
    if (!context) {
      res.status(401).json({ ok: false, message: 'Connectez-vous pour consulter ce document.' });
      return false;
    }
    const userId = context.session.userId;
    const isTrainer = context.session.accountRole === 'trainer';
    let allowed = false;
    if (orders.rowCount) {
      const order = orders.rows[0];
      const assigned = await pool.query(
        `select 1 from training_session_trainers a join user_accounts u on u.id=a.user_id
        where a.session_id=$1 and a.user_id=$2 and u.account_role='trainer'`,
        [order.session_id, userId],
      );
      allowed = isTrainer && order.trainer_user_id === userId && !order.revoked_at && assigned.rowCount > 0;
    } else if (isTrainer) {
      const assigned = await pool.query(
        `select 1 from training_session_trainers a join training_sessions s on s.id=a.session_id
        join user_accounts u on u.id=a.user_id where a.user_id=$1 and u.account_role='trainer' and s.program_id=any($2::text[]) limit 1`,
        [userId, bindings.rows.filter((binding) => binding.audience !== 'participant').map((binding) => binding.program_id)],
      );
      allowed = assigned.rowCount > 0;
    } else if (!bindings.rows.some((binding) => binding.audience === 'trainer')) {
      const registered = await pool.query(
        `select 1 from registrations where program_id=any($1::text[])
        and workflow_status='confirmed' and cancellation_status is distinct from 'approved'
        and (requester_user_id=$2 or lower(requester_email)=$3 or exists(
          select 1 from jsonb_array_elements(participants) participant where lower(participant->>'email')=$3)) limit 1`,
        [
          bindings.rows.map((binding) => binding.program_id),
          userId,
          String(context.account?.email || '').toLowerCase(),
        ],
      );
      allowed = registered.rowCount > 0;
    }
    if (!allowed) res.status(403).json({ ok: false, message: 'Ce document ne vous est pas accessible.' });
    return allowed;
  };
}

export async function validateTrainerResources(queryable, payload) {
  const restricted = (payload.documentAssignments || []).filter(
    (assignment) => assignment.audience === 'trainer',
  );
  if (!restricted.length) return;
  const result = await queryable.query(
    `select d.item as document from admin_templates_state t
    cross join lateral jsonb_array_elements(coalesce(t.payload->'documents','[]'::jsonb)) d(item)
    where t.state_key in ('global',$1) and d.item->>'id'=any($2::text[])`,
    [
      payload.siteVariant === 'conferences' ? 'variant:conferences' : 'variant:simghef',
      restricted.map((assignment) => assignment.documentId),
    ],
  );
  for (const { document } of result.rows) {
    const assetId =
      document.sourceFile?.assetId || /\/api\/uploads\/([^/?#]+)/.exec(document.sourceFile?.url || '')?.[1];
    const asset =
      assetId &&
      (await queryable.query('select document_visibility from uploaded_assets where id=$1', [assetId]));
    if (!asset || !asset.rowCount || asset.rows[0].document_visibility === 'public' || document.externalUrl) {
      const error = new Error(
        'Un support réservé aux formateurs doit être un fichier interne privé. Modifiez sa visibilité dans Documents.',
      );
      error.statusCode = 400;
      throw error;
    }
  }
  if (
    restricted.some(
      (assignment) => !result.rows.some(({ document }) => document.id === assignment.documentId),
    )
  ) {
    throw Object.assign(new Error('Support formateur introuvable dans la bibliothèque.'), {
      statusCode: 400,
    });
  }
}
