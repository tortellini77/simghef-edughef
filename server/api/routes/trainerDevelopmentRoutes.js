import crypto from 'node:crypto';
import express from 'express';
const text = (v) => (typeof v === 'string' ? v.trim() : '');
const fields = [
  'selfEvaluation',
  'personalPlus',
  'personalDelta',
  'environmentPlus',
  'environmentDelta',
];
export default function registerTrainerDevelopmentRoutes(
  app,
  {
    pool,
    asyncRoute,
    requireTrainerUserSessionContext,
    requireAssignedTrainerSessionContext,
    requireAdminSessionContext,
  },
) {
  const route = (method, path, handler) =>
    app[method](path, asyncRoute(handler));
  const user = async (req, res) => {
    const c = await requireTrainerUserSessionContext(req, res);
    if (c) res.setHeader('Cache-Control', 'private, no-store');
    return c?.session.userId;
  };
  const admin = async (req, res) => {
    const c = await requireAdminSessionContext(req, res);
    if (c) res.setHeader('Cache-Control', 'private, no-store');
    return c;
  };
  route('get', '/admin/qualiopi/trainer-options', async (req, res) => {
    if (!(await admin(req, res))) return;
    res.json({
      ok: true,
      trainers: (
        await pool.query(
          "select id,full_name from user_accounts where account_role='trainer' order by full_name,id",
        )
      ).rows,
    });
  });
  route(
    'post',
    '/admin/qualiopi/trainer-evidence/:evidenceId',
    async (req, res) => {
      if (!(await admin(req, res))) return;
      const id = text(req.body.trainerId);
      if (
        id &&
        !(
          await pool.query(
            "select 1 from user_accounts where id=$1 and account_role='trainer'",
            [id],
          )
        ).rowCount
      )
        return res
          .status(400)
          .json({ ok: false, message: 'Formateur introuvable.' });
      const result = await pool.query(
        'update qualiopi_evidence_items set related_trainer_user_id=$2 where id=$1 returning id',
        [req.params.evidenceId, id || null],
      );
      if (!result.rowCount)
        return res
          .status(404)
          .json({
            ok: false,
            message: 'Enregistrez la preuve avant de la rattacher.',
          });
      res.json({ ok: true });
    },
  );
  async function profile(id) {
    const [feedback, actions, reviews, documents, actionDocuments] =
      await Promise.all([
        pool.query(
          `select f.*,p.title as program_title,to_char(s.date,'YYYY-MM-DD') as session_date from trainer_session_feedback f join training_sessions s on s.id=f.session_id join training_programs p on p.id=s.program_id where f.user_id=$1 order by s.date desc`,
          [id],
        ),
        pool.query(
          'select * from trainer_development_actions where trainer_user_id=$1 order by created_at desc',
          [id],
        ),
        pool.query(
          'select * from trainer_annual_reviews where trainer_user_id=$1 order by year desc',
          [id],
        ),
        pool.query(
          'select d.id,d.year,d.kind,d.created_at,a.file_name from trainer_annual_documents d join uploaded_assets a on a.id=d.asset_id where d.trainer_user_id=$1 order by d.created_at desc',
          [id],
        ),
        pool.query(
          'select d.id,d.action_id,d.created_at,a.file_name from trainer_development_documents d join trainer_development_actions x on x.id=d.action_id join uploaded_assets a on a.id=d.asset_id where x.trainer_user_id=$1 order by d.created_at desc',
          [id],
        ),
      ]);
    return {
      actionDocuments: actionDocuments.rows,
      feedback: feedback.rows,
      actions: actions.rows,
      reviews: reviews.rows,
      documents: documents.rows,
    };
  }
  route('get', '/trainer/profile', async (req, res) => {
    const id = await user(req, res);
    if (id) res.json({ ok: true, ...(await profile(id)) });
  });
  route('get', '/admin/trainer-development', async (req, res) => {
    if (!(await admin(req, res))) return;
    const trainers = await pool.query(
      "select id,full_name from user_accounts where account_role='trainer' order by full_name,id",
    );
    const selected = text(req.query.trainerId) || trainers.rows[0]?.id;
    res.json({
      ok: true,
      trainers: trainers.rows,
      selected,
      ...(selected
        ? await profile(selected)
        : { feedback: [], actions: [], reviews: [], documents: [] }),
    });
  });
  route('post', '/trainer/missions/:sessionId/feedback', async (req, res) => {
    const context = await requireTrainerUserSessionContext(req, res);
    if (!context) return;
    if (
      !(await requireAssignedTrainerSessionContext(
        req,
        res,
        req.params.sessionId,
        context,
      ))
    )
      return;
    const ended = await pool.query(
      "select 1 from training_sessions where id=$1 and (coalesce(end_date,date)>date or start_time<end_time) and now()>=(coalesce(end_date,date)+end_time) at time zone 'Europe/Paris'",
      [req.params.sessionId],
    );
    if (!ended.rowCount)
      return res.status(409).json({
        ok: false,
        message: 'Le bilan sera disponible après la fin de la session.',
      });
    const rating = req.body.satisfaction;
    if (
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5 ||
      fields.some(
        (f) => typeof req.body[f] !== 'string' || req.body[f].length > 6000,
      )
    )
      return res.status(400).json({
        ok: false,
        message:
          'Renseignez une satisfaction de 1 à 5 et des commentaires de 6 000 caractères maximum.',
      });
    await pool.query(
      `insert into trainer_session_feedback(session_id,user_id,satisfaction,self_evaluation,personal_plus,personal_delta,environment_plus,environment_delta) values($1,$2,$3,$4,$5,$6,$7,$8)
      on conflict(session_id,user_id) do update set satisfaction=excluded.satisfaction,self_evaluation=excluded.self_evaluation,personal_plus=excluded.personal_plus,personal_delta=excluded.personal_delta,environment_plus=excluded.environment_plus,environment_delta=excluded.environment_delta`,
      [
        req.params.sessionId,
        context.session.userId,
        rating,
        ...fields.map((f) => text(req.body[f])),
      ],
    );
    res.json({ ok: true });
  });
  route('post', '/trainer/development-actions', async (req, res) => {
    const id = await user(req, res);
    if (!id) return;
    const title = text(req.body.title),
      origin = text(req.body.origin);
    if (
      !title ||
      title.length > 240 ||
      !['self', 'participants', 'manager', 'other'].includes(origin)
    )
      return res
        .status(400)
        .json({ ok: false, message: 'Précisez un objectif et son origine.' });
    await pool.query(
      'insert into trainer_development_actions(id,trainer_user_id,title,origin,note,history) values($1,$2,$3,$4,$5,$6)',
      [
        crypto.randomUUID(),
        id,
        title,
        origin,
        text(req.body.note).slice(0, 6000),
        JSON.stringify([
          {
            at: new Date().toISOString(),
            actor: 'trainer',
            status: 'proposed',
          },
        ]),
      ],
    );
    res.status(201).json({ ok: true });
  });
  async function actionUpdate(req, res, isAdmin) {
    const context = isAdmin
      ? await admin(req, res)
      : await requireTrainerUserSessionContext(req, res);
    if (!context) return;
    const client = await pool.connect();
    try {
      await client.query('begin');
      const result = await client.query(
        'select * from trainer_development_actions where id=$1 for update',
        [req.params.actionId],
      );
      const action = result.rows[0];
      if (
        !action ||
        (!isAdmin && action.trainer_user_id !== context.session.userId)
      ) {
        await client.query('rollback');
        return res
          .status(404)
          .json({ ok: false, message: 'Objectif introuvable.' });
      }
      const target = req.body.status;
      const trainerTransitions = {
        proposed: ['agree', 'abandoned'],
        agreed: ['in_progress', 'abandoned'],
        in_progress: ['reevaluate', 'abandoned'],
        reevaluate: ['in_progress', 'agree', 'abandoned'],
      };
      const managerTransitions = {
        proposed: ['agree', 'abandoned'],
        agreed: ['in_progress', 'abandoned'],
        in_progress: ['reevaluate', 'abandoned'],
        reevaluate: ['in_progress', 'achieved', 'abandoned'],
      };
      const allowed =
        (isAdmin ? managerTransitions : trainerTransitions)[action.status] ||
        [];
      if (target !== 'note' && !allowed.includes(target)) {
        await client.query('rollback');
        return res.status(409).json({
          ok: false,
          message: 'Cette transition ne correspond pas à l’état actuel.',
        });
      }
      const trainerAgreed =
        Boolean(action.trainer_agreed_at) || (!isAdmin && target === 'agree');
      const managerAgreed =
        Boolean(action.manager_agreed_at) || (isAdmin && target === 'agree');
      const status =
        target === 'note'
          ? action.status
          : target === 'agree'
            ? trainerAgreed && managerAgreed
              ? 'agreed'
              : action.status
            : target;
      await client.query(
        `update trainer_development_actions set status=$2,note=$3,trainer_agreed_at=case when $4 then coalesce(trainer_agreed_at,now()) else trainer_agreed_at end,manager_agreed_at=case when $5 then coalesce(manager_agreed_at,now()) else manager_agreed_at end,updated_at=now(),history=history||$6::jsonb where id=$1`,
        [
          action.id,
          status,
          text(req.body.note).slice(0, 6000) || action.note,
          trainerAgreed,
          managerAgreed,
          JSON.stringify([
            {
              at: new Date().toISOString(),
              actor: isAdmin ? 'manager' : 'trainer',
              actorId: isAdmin
                ? context.session?.username
                : context.session.userId,
              status: target,
              note: text(req.body.note).slice(0, 6000),
            },
          ]),
        ],
      );
      await client.query('commit');
      res.json({ ok: true });
    } catch (e) {
      await client.query('rollback');
      throw e;
    } finally {
      client.release();
    }
  }
  route('post', '/trainer/development-actions/:actionId', (req, res) =>
    actionUpdate(req, res, false),
  );
  route('post', '/admin/trainer-development/actions/:actionId', (req, res) =>
    actionUpdate(req, res, true),
  );
  route('post', '/trainer/annual-reviews', async (req, res) => {
    const id = await user(req, res);
    if (!id) return;
    const year = new Date().getFullYear();
    await pool.query(
      'insert into trainer_annual_reviews(trainer_user_id,year) values($1,$2) on conflict do nothing',
      [id, year],
    );
    res.json({ ok: true, year });
  });
  app.post(
    '/trainer/annual-reviews/:year/documents/:kind',
    express.raw({
      type: ['application/pdf', 'application/octet-stream'],
      limit: '10mb',
    }),
    asyncRoute(async (req, res) => {
      const id = await user(req, res);
      if (!id) return;
      if(!/^\d{4}$/.test(req.params.year)||Number(req.params.year)<2026||Number(req.params.year)>2200)return res.status(400).json({ok:false,message:'Année de dossier invalide.'});
    const year = Number(req.params.year),
        kind = req.params.kind;
      if (
        !['cv', 'authorization', 'diploma'].includes(kind) ||
        !Buffer.isBuffer(req.body) ||
        req.body.length < 5 ||
        req.body.subarray(0, 5).toString() !== '%PDF-'
      )
        return res.status(400).json({
          ok: false,
          message: 'Choisissez un document PDF (10 Mo maximum).',
        });
      const client = await pool.connect();
      try {
        await client.query('begin');
        const review = await client.query(
          'select status from trainer_annual_reviews where trainer_user_id=$1 and year=$2 for update',
          [id, year],
        );
        if (
          !review.rowCount ||
          !['draft', 'changes_requested'].includes(review.rows[0].status)
        ) {
          await client.query('rollback');
          return res.status(409).json({
            ok: false,
            message:
              'Ce dossier ne peut plus être modifié. Demandez sa réouverture.',
          });
        }
        const asset = crypto.randomUUID();
        await client.query(
          "insert into uploaded_assets(id,storage_kind,document_visibility,file_name,mime_type,size_bytes,binary_data) values($1,'document_source','admin_private',$2,'application/pdf',$3,$4)",
          [asset, `${kind}-${year}.pdf`, req.body.length, req.body],
        );
        await client.query(
          'insert into trainer_annual_documents(id,trainer_user_id,year,kind,asset_id) values($1,$2,$3,$4,$5)',
          [crypto.randomUUID(), id, year, kind, asset],
        );
        if (kind === 'diploma')
          await client.query(
            'update trainer_annual_reviews set no_new_diploma=false where trainer_user_id=$1 and year=$2',
            [id, year],
          );
        await client.query('commit');
        res.status(201).json({ ok: true });
      } catch (e) {
        await client.query('rollback');
        throw e;
      } finally {
        client.release();
      }
    }),
  );
  route('post', '/trainer/annual-reviews/:year/submit', async (req, res) => {
    const id = await user(req, res);
    if (!id) return;
    if(!/^\d{4}$/.test(req.params.year)||Number(req.params.year)<2026||Number(req.params.year)>2200)return res.status(400).json({ok:false,message:'Année de dossier invalide.'});
    const result = await pool.query(
      `update trainer_annual_reviews r set no_new_diploma=$3,status='submitted',submitted_at=now(),validated_at=null,validated_by=null,history=history||jsonb_build_array(jsonb_build_object('at',now(),'actor','trainer','status','submitted')) where trainer_user_id=$1 and year=$2 and status in ('draft','changes_requested')
      and exists(select 1 from trainer_annual_documents where trainer_user_id=$1 and year=$2 and kind='cv')
      and exists(select 1 from trainer_annual_documents where trainer_user_id=$1 and year=$2 and kind='authorization')
      and ($3 or exists(select 1 from trainer_annual_documents where trainer_user_id=$1 and year=$2 and kind='diploma')) returning year`,
      [id, Number(req.params.year), req.body.noNewDiploma === true],
    );
    if (!result.rowCount)
      return res.status(409).json({
        ok: false,
        message:
          'Ajoutez CV, autorisation et diplôme, ou confirmez l’absence de nouveau diplôme.',
      });
    res.json({ ok: true });
  });
  route(
    'post',
    '/admin/trainer-development/reviews/:trainerId/:year',
    async (req, res) => {
      const context = await admin(req, res);
      if (!context) return;
      if(!/^\d{4}$/.test(req.params.year)||Number(req.params.year)<2026||Number(req.params.year)>2200)return res.status(400).json({ok:false,message:'Année de dossier invalide.'});
      const status = req.body.status;
      if (!['validated', 'changes_requested'].includes(status))
        return res
          .status(400)
          .json({ ok: false, message: 'Décision invalide.' });
      const note = text(req.body.note).slice(0, 6000);
      if (status === 'changes_requested' && !note)
        return res.status(400).json({
          ok: false,
          message: 'Indiquez les modifications attendues.',
        });
      const result = await pool.query(
        `update trainer_annual_reviews set status=$3,review_note=$4,validated_at=case when $3='validated' then now() else null end,validated_by=$5,history=history||jsonb_build_array(jsonb_build_object('at',now(),'actor',$5::text,'status',$3::text,'note',$4::text)) where trainer_user_id=$1 and year=$2 and status in ('submitted','validated') returning year`,
        [
          req.params.trainerId,
          Number(req.params.year),
          status,
          note,
          context.session?.username || 'administration',
        ],
      );
      if (!result.rowCount)
        return res.status(409).json({
          ok: false,
          message: 'Le dossier doit être soumis avant validation.',
        });
      res.json({ ok: true });
    },
  );
  async function download(req, res, isAdmin) {
    const context = isAdmin
      ? await admin(req, res)
      : await requireTrainerUserSessionContext(req, res);
    if (!context) return;
    const result = await pool.query(
      `select d.trainer_user_id,a.binary_data,a.file_name from trainer_annual_documents d join uploaded_assets a on a.id=d.asset_id join user_accounts u on u.id=d.trainer_user_id and u.account_role='trainer' where d.id=$1`,
      [req.params.documentId],
    );
    const doc = result.rows[0];
    if (!doc || (!isAdmin && doc.trainer_user_id !== context.session.userId))
      return res
        .status(404)
        .json({ ok: false, message: 'Document introuvable.' });
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.type('application/pdf').attachment(doc.file_name).send(doc.binary_data);
  }
  route('get', '/trainer/annual-documents/:documentId', (req, res) =>
    download(req, res, false),
  );
  route('get', '/admin/trainer-development/documents/:documentId', (req, res) =>
    download(req, res, true),
  );
  app.post(
    '/trainer/development-actions/:actionId/documents',
    express.raw({
      type: ['application/pdf', 'application/octet-stream'],
      limit: '10mb',
    }),
    asyncRoute(async (req, res) => {
      const id = await user(req, res);
      if (!id) return;
      const action = await pool.query(
        'select 1 from trainer_development_actions where id=$1 and trainer_user_id=$2',
        [req.params.actionId, id],
      );
      if (!action.rowCount)
        return res
          .status(404)
          .json({ ok: false, message: 'Objectif introuvable.' });
      if (
        !Buffer.isBuffer(req.body) ||
        req.body.subarray(0, 5).toString() !== '%PDF-'
      )
        return res
          .status(400)
          .json({
            ok: false,
            message: 'Choisissez un document PDF (10 Mo maximum).',
          });
      const client = await pool.connect();
      try {
        await client.query('begin');
        const assetId = crypto.randomUUID();
        await client.query(
          "insert into uploaded_assets(id,storage_kind,document_visibility,file_name,mime_type,size_bytes,binary_data) values($1,'document_source','admin_private','justificatif-progression.pdf','application/pdf',$2,$3)",
          [assetId, req.body.length, req.body],
        );
        await client.query(
          'insert into trainer_development_documents(id,action_id,asset_id) values($1,$2,$3)',
          [crypto.randomUUID(), req.params.actionId, assetId],
        );
        await client.query('commit');
        res.status(201).json({ ok: true });
      } catch (e) {
        await client.query('rollback');
        throw e;
      } finally {
        client.release();
      }
    }),
  );
  async function actionDocument(req, res, isAdmin) {
    const context = isAdmin
      ? await admin(req, res)
      : await requireTrainerUserSessionContext(req, res);
    if (!context) return;
    const result = await pool.query(
      'select x.trainer_user_id,a.binary_data,a.file_name from trainer_development_documents d join trainer_development_actions x on x.id=d.action_id join uploaded_assets a on a.id=d.asset_id where d.id=$1',
      [req.params.documentId],
    );
    const doc = result.rows[0];
    if (!doc || (!isAdmin && doc.trainer_user_id !== context.session.userId))
      return res
        .status(404)
        .json({ ok: false, message: 'Justificatif introuvable.' });
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.type('application/pdf').attachment(doc.file_name).send(doc.binary_data);
  }
  route('get', '/trainer/development-documents/:documentId', (req, res) =>
    actionDocument(req, res, false),
  );
  route(
    'get',
    '/admin/trainer-development/action-documents/:documentId',
    (req, res) => actionDocument(req, res, true),
  );
}
