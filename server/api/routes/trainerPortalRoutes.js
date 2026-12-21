import { loadTrainerPreparation } from '../trainerPreparationService.js';
import { loadTrainerResources } from '../trainerDocumentService.js';

function toTrainerMissionDto(row, getTrainerMissionState) {
  const asText = (value) => (typeof value === 'string' ? value : '');
  return {
    sessionId: asText(row.session_id),
    program: row.program_id ? { id: asText(row.program_id), title: asText(row.program_title) } : null,
    date: asText(row.date_as_text),
    ...(row.end_date_as_text ? { endDate:row.end_date_as_text } : {}),
    startTime: asText(row.start_time_as_text),
    endTime: asText(row.end_time_as_text),
    site: asText(row.site),
    room: asText(row.room),
    location: asText(row.program_location),
    mealIncluded: typeof row.meal_included === 'boolean' ? row.meal_included : null,
    state: getTrainerMissionState({
      date: row.date_as_text,
      endDate:row.end_date_as_text,
      startTime: row.start_time_as_text,
      endTime: row.end_time_as_text,
    }),
  };
}

export default function registerTrainerPortalRoutes(app, deps) {
  const {
    asyncRoute,
    pool,
    requireTrainerUserSessionContext,
    requireAssignedTrainerSessionContext,
    getTrainerMissionState,
    trainerMissionOrders,
    loadGlobalAdminTemplates,
    authorizePortalAsset,
    requireAdminSessionContext,
  } = deps;

  const orderSelection = `select o.id,o.session_id as "sessionId",o.trainer_user_id as "trainerUserId",
    o.version,o.snapshot,o.generated_at as "generatedAt",o.confirmed_at as "confirmedAt",
    o.revoked_at as "revokedAt",o.error_message as "errorMessage",d.uploaded_asset_id as "assetId",
    m.status as "mailStatus",m.error_message as "mailError",m.last_attempt_at as "lastAttemptAt",
    (m.status='failed' and m.metadata ? 'smtpDeliveryStartedAt') as "deliveryUncertain"
    from trainer_mission_orders o left join session_generated_documents d on d.id=o.generated_document_id
    left join outbound_mail_jobs m on m.idempotency_key='trainer-mission-order:' || o.id`;

  async function missionAccess(req, res) {
    const context = await requireTrainerUserSessionContext(req, res);
    if (!context) return null;
    return (await requireAssignedTrainerSessionContext(req, res, req.params.sessionId, context))
      ? context
      : null;
  }

  app.get('/trainer/missions/:sessionId/preparation', asyncRoute(async (req,res) => {
    if (!(await missionAccess(req,res))) return;
    res.setHeader('Cache-Control','private, no-store');
    res.json({ok:true,preparation:await loadTrainerPreparation(pool,req.params.sessionId,loadGlobalAdminTemplates)});
  }));

  app.get(
    '/trainer/missions/:sessionId/resources',
    asyncRoute(async (req, res) => {
      if (!(await missionAccess(req, res))) return;
      res.setHeader('Cache-Control', 'private, no-store');
      res.json({ ok: true, resources: await loadTrainerResources(pool, req.params.sessionId) });
    }),
  );
  app.get(
    '/trainer/missions/:sessionId/resources/:documentId',
    asyncRoute(async (req, res) => {
      if (!(await missionAccess(req, res))) return;
      const resource = (await loadTrainerResources(pool, req.params.sessionId)).find(
        (document) => document.id === req.params.documentId,
      );
      if (!resource) return res.status(404).json({ ok: false, message: 'Document introuvable.' });
      const allowed = await authorizePortalAsset(req, res, resource.assetId);
      if (allowed === false) return;
      const result = await pool.query(
        'select binary_data,mime_type,file_name from uploaded_assets where id=$1',
        [resource.assetId],
      );
      if (!result.rowCount) return res.status(404).json({ ok: false, message: 'Fichier introuvable.' });
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res
        .type(result.rows[0].mime_type || 'application/octet-stream')
        .attachment(result.rows[0].file_name)
        .send(result.rows[0].binary_data);
    }),
  );
  app.get(
    '/trainer/missions/:sessionId/orders',
    asyncRoute(async (req, res) => {
      const context = await missionAccess(req, res);
      if (!context) return;
      const result = await pool.query(
        orderSelection + ' where o.session_id=$1 and o.trainer_user_id=$2 order by o.version desc',
        [req.params.sessionId, context.session.userId],
      );
      res.setHeader('Cache-Control', 'private, no-store');
      res.json({ ok: true, orders: result.rows });
    }),
  );
  app.post(
    '/trainer/missions/:sessionId/orders/:orderId/confirm',
    asyncRoute(async (req, res) => {
      const context = await missionAccess(req, res);
      if (!context) return;
      const client = await pool.connect();
      try {
        await client.query('begin');
        await client.query('select id from training_sessions where id=$1 for update', [req.params.sessionId]);
        const result = await client.query(
          `update trainer_mission_orders
        set confirmed_at=coalesce(confirmed_at,now()) where id=$1 and session_id=$2 and trainer_user_id=$3
        and version>0 and generated_at is not null and revoked_at is null
        and snapshot=trainer_mission_snapshot(session_id,trainer_user_id) returning confirmed_at`,
          [req.params.orderId, req.params.sessionId, context.session.userId],
        );
        await client.query('commit');
        if (!result.rowCount)
          return res.status(409).json({
            ok: false,
            message: 'Cet ordre a changé ou ne peut plus être confirmé. Rechargez la mission.',
          });
        res.json({ ok: true, confirmedAt: result.rows[0].confirmed_at });
      } catch (error) {
        await client.query('rollback');
        throw error;
      } finally {
        client.release();
      }
    }),
  );
  app.get(
    '/admin/trainer-mission-orders',
    asyncRoute(async (req, res) => {
      if (!(await requireAdminSessionContext(req, res))) return;
      const result = await pool.query(
        orderSelection + ' where ($1::text is null or o.session_id=$1) order by o.created_at desc limit 200',
        [req.query.sessionId || null],
      );
      res.setHeader('Cache-Control', 'private, no-store');
      res.json({ ok: true, orders: result.rows });
    }),
  );
  app.post(
    '/admin/trainer-mission-orders/:orderId/generate',
    asyncRoute(async (req, res) => {
      if (!(await requireAdminSessionContext(req, res))) return;
      const client = await pool.connect();
      let orderId = req.params.orderId;
      try {
        await client.query('begin');
        const existing = await client.query('select * from trainer_mission_orders where id=$1', [orderId]);
        if (!existing.rowCount) {
          await client.query('rollback');
          return res.status(404).json({ ok: false, message: 'Ordre introuvable.' });
        }
        const order = existing.rows[0];
        await client.query('select id from training_sessions where id=$1 for update', [order.session_id]);
        if (order.version === 0) {
          await client.query(
            'update trainer_mission_orders set revoked_at=coalesce(revoked_at,now()) where id=$1',
            [orderId],
          );
          await client.query('select refresh_trainer_mission_order($1,$2)', [
            order.session_id,
            order.trainer_user_id,
          ]);
          const latest = await client.query(
            'select id from trainer_mission_orders where session_id=$1 and trainer_user_id=$2 and revoked_at is null order by version desc limit 1',
            [order.session_id, order.trainer_user_id],
          );
          orderId = latest.rows[0]?.id;
        }
        const uncertain = await client.query(
          `select 1 from outbound_mail_jobs
          where idempotency_key='trainer-mission-order:' || $1 and status='failed'
          and metadata ? 'smtpDeliveryStartedAt'`,
          [orderId],
        );
        if (uncertain.rowCount) {
          throw Object.assign(
            new Error('Vérifiez le résultat de cet envoi dans la messagerie avant toute reprise.'),
            { statusCode: 409 },
          );
        }
        await client.query(
          `update outbound_mail_jobs set status='queued',attempt_count=0,next_attempt_at=now(),error_message=null
        where idempotency_key='trainer-mission-order:' || $1 and status='failed'
        and not (metadata ? 'smtpDeliveryStartedAt')
        and exists(select 1 from trainer_mission_orders where id=$1 and revoked_at is null
          and snapshot=trainer_mission_snapshot(session_id,trainer_user_id))`,
          [orderId],
        );
        await client.query('commit');
      } catch (error) {
        await client.query('rollback');
        throw error;
      } finally {
        client.release();
      }
      if (orderId) await trainerMissionOrders.processPendingOrders(orderId);
      res.json({ ok: true });
    }),
  );

  app.post(
    '/admin/trainer-mission-orders/:orderId/resolve-delivery',
    asyncRoute(async (req, res) => {
      const admin = await requireAdminSessionContext(req, res);
      if (!admin) return;
      await trainerMissionOrders.resolveDelivery(
        req.params.orderId,
        req.body?.resolution,
        admin.session.username,
      );
      res.json({ ok: true });
    }),
  );

  app.get(
    '/trainer/missions',
    asyncRoute(async (req, res) => {
      const userContext = await requireTrainerUserSessionContext(req, res);
      if (!userContext) {
        return;
      }

      const result = await pool.query(
        `
          select
            sessions.id as session_id,
            programs.id as program_id,
            programs.title as program_title,
            programs.location as program_location,
            to_char(sessions.date, 'YYYY-MM-DD') as date_as_text,
          to_char(sessions.end_date, 'YYYY-MM-DD') as end_date_as_text,
            to_char(sessions.start_time, 'HH24:MI') as start_time_as_text,
            to_char(sessions.end_time, 'HH24:MI') as end_time_as_text,
            sessions.site,
            sessions.room,
            sessions.meal_included
          from training_session_trainers assignments
          inner join user_accounts trainer
            on trainer.id = assignments.user_id
            and trainer.account_role = 'trainer'
          inner join training_sessions sessions on sessions.id = assignments.session_id
          left join training_programs programs on programs.id = sessions.program_id
          where assignments.user_id = $1
          order by sessions.date asc, sessions.start_time asc, sessions.id asc
        `,
        [userContext.session.userId],
      );

      res.json({
        ok: true,
        missions: result.rows.map((row) => toTrainerMissionDto(row, getTrainerMissionState)),
      });
    }),
  );

  app.get(
    '/trainer/missions/:sessionId',
    asyncRoute(async (req, res) => {
      const userContext = await requireTrainerUserSessionContext(req, res);
      if (!userContext) {
        return;
      }

      const access = await requireAssignedTrainerSessionContext(req, res, req.params.sessionId, userContext);
      if (!access) {
        return;
      }

      const result = await pool.query(
        `
          select
            sessions.id as session_id,
            programs.id as program_id,
            programs.title as program_title,
            programs.location as program_location,
            to_char(sessions.date, 'YYYY-MM-DD') as date_as_text,
          to_char(sessions.end_date, 'YYYY-MM-DD') as end_date_as_text,
            to_char(sessions.start_time, 'HH24:MI') as start_time_as_text,
            to_char(sessions.end_time, 'HH24:MI') as end_time_as_text,
            sessions.site,
            sessions.room,
            sessions.meal_included
          from training_sessions sessions
          left join training_programs programs on programs.id = sessions.program_id
          where sessions.id = $1
            and exists (
              select 1
              from training_session_trainers assignments
              inner join user_accounts trainer
                on trainer.id = assignments.user_id
                and trainer.account_role = 'trainer'
              where assignments.session_id = sessions.id
                and assignments.user_id = $2
            )
          limit 1
        `,
        [req.params.sessionId, userContext.session.userId],
      );

      if (result.rowCount === 0) {
        res.status(404).json({ ok: false, error: 'mission_not_found', message: 'Mission introuvable.' });
        return;
      }

      res.json({ ok: true, mission: toTrainerMissionDto(result.rows[0], getTrainerMissionState) });
    }),
  );
}
