import assert from 'node:assert/strict';
import { verifyTrainerMail } from './trainer-mail-checks.mjs';
import { createTrainerMissionOrderService } from '../../server/api/trainerMissionOrderService.js';

export async function verifyTrainerDocuments({ pool, request, trainer, owner, admin, secretary }) {
  const orders = async () =>
    (await (await request('/trainer/missions/session/orders', { cookie: trainer })).json()).orders;
  let versions = await orders();
  assert.equal(versions.length, 1);
  assert.equal(versions[0].version, 0);
  assert.equal(versions[0].generatedAt, null);
  assert.equal(
    (
      await pool.query(
        "select count(*)::int as n from outbound_mail_jobs where metadata ? 'trainerMissionOrderId'",
      )
    ).rows[0].n,
    0,
  );
  const generate = (id) =>
    request('/admin/trainer-mission-orders/' + id + '/generate', { method: 'POST', cookie: admin });
  assert.equal((await request('/admin/trainer-mission-orders', { cookie: owner })).status, 401);
  assert.equal((await request('/admin/trainer-mission-orders', { cookie: secretary })).status, 200);
  assert.deepEqual(
    (await Promise.all([generate(versions[0].id), generate(versions[0].id)])).map((result) => result.status),
    [200, 200],
  );
  versions = await orders();
  let current = versions[0];
  assert.equal(current.version, 1);
  assert.ok(current.assetId);
  const file = await request('/uploads/' + current.assetId, { cookie: trainer });
  assert.equal(file.status, 200);
  assert.equal((await file.text()).slice(0, 4), '%PDF');
  assert.equal((await request('/uploads/' + current.assetId)).status, 401);
  assert.equal((await request('/uploads/' + current.assetId, { cookie: owner })).status, 403);
  await pool.query(`insert into user_accounts(id,login,email,full_name,password_hash,professional_profile,account_role)
    select 'trainer-peer','trainer-peer','peer@example.test','Autre formateur',password_hash,professional_profile,'trainer' from user_accounts where id='trainer'`);
  await pool.query(
    "insert into training_session_trainers(session_id,user_id) values('session','trainer-peer')",
  );
  const peerLogin = await request('/auth/login', {
    method: 'POST',
    body: { loginOrEmail: 'trainer-peer', password: 'audit-test-password' },
  });
  const peerCookie = peerLogin.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');
  assert.equal((await request('/trainer/missions/session', { cookie: peerCookie })).status, 200);
  assert.equal((await request('/uploads/' + current.assetId, { cookie: peerCookie })).status, 403);
  const confirm = (id) =>
    request('/trainer/missions/session/orders/' + id + '/confirm', { method: 'POST', cookie: trainer });
  assert.equal((await confirm(current.id)).status, 200);
  const firstConfirmation = (await orders())[0].confirmedAt;
  assert.equal((await confirm(current.id)).status, 200);
  assert.equal((await orders())[0].confirmedAt, firstConfirmation);
  const queued = await pool.query(
    "select * from outbound_mail_jobs where metadata->>'trainerMissionOrderId'=$1",
    [current.id],
  );
  assert.equal(queued.rowCount, 1);
  assert.equal(queued.rows[0].metadata.generatedAssetId, current.assetId);

  await pool.query("update training_sessions set meal_included=true where id='session'");
  versions = await orders();
  assert.equal(versions[0].version, 2);
  assert.equal(versions[0].confirmedAt, null);
  assert.equal((await confirm(current.id)).status, 409);
  assert.equal(
    (await pool.query('select status from outbound_mail_jobs where id=$1', [queued.rows[0].id])).rows[0]
      .status,
    'archived',
  );
  // A failed PDF persistence rolls back its asset and outbox, then can be retried.
  await pool.query(`create function fail_mission_pdf() returns trigger language plpgsql as $$
    begin if new.storage_kind='generated_document' then raise exception 'synthetic PDF persistence failure'; end if; return new; end $$;
    create trigger fail_mission_pdf before insert on uploaded_assets for each row execute function fail_mission_pdf()`);
  assert.equal((await generate(versions[0].id)).status, 200);
  assert.ok((await orders())[0].errorMessage);
  assert.equal((await orders())[0].assetId, null);
  await pool.query('drop trigger fail_mission_pdf on uploaded_assets; drop function fail_mission_pdf()');
  assert.equal((await generate(versions[0].id)).status, 200);
  current = (await orders())[0];
  assert.ok(current.assetId);
  assert.equal(current.errorMessage, null);
  await pool.query("update training_sessions set meal_included=true where id='session'");
  assert.equal((await orders())[0].id, current.id);
  await verifyTrainerMail({ pool, orderId: current.id, request, admin });
  await pool.query("update training_sessions set meal_included=false where id='session'");
  await generate((await orders())[0].id);
  current = (await orders())[0];

  const documents = [
    {
      id: 'trainer-support',
      title: 'Support formateur',
      sourceFile: {
        assetId: 'trainer-support',
        url: '/api/uploads/trainer-support',
        fileName: 'formateur.txt',
      },
    },
    {
      id: 'shared-support',
      title: 'Support partagé',
      sourceFile: { url: 'http://127.0.0.1:31049/api/uploads/shared-support?download=1', fileName: 'partage.txt' },
    },
    {
      id: 'legacy-support',
      title: 'Support historique',
      sourceFile: {
        assetId: 'legacy-support',
        url: '/api/uploads/legacy-support',
        fileName: 'historique.txt',
      },
    },
  ];
  for (const document of documents) {
    await pool.query(
      `insert into uploaded_assets(id,storage_kind,document_visibility,file_name,mime_type,size_bytes,binary_data)
      values($1,'document_source','admin_private',$2,'text/plain',7,$3)`,
      [document.id, document.sourceFile.fileName, Buffer.from('support')],
    );
  }
  await pool.query(
    `insert into admin_templates_state(state_key,payload) values('variant:simghef',$1::jsonb)
    on conflict(state_key) do update set payload=excluded.payload`,
    [JSON.stringify({ documents })],
  );
  await pool.query(`update training_programs set document_assignments=$1 where id='program'`, [
    JSON.stringify([
      { documentId: 'trainer-support', audience: 'trainer' },
      { documentId: 'shared-support', audience: 'both' },
      { documentId: 'legacy-support' },
    ]),
  ]);
  const resources = await (await request('/trainer/missions/session/resources', { cookie: trainer })).json();
  assert.deepEqual(resources.resources.map((document) => document.id).sort(), [
    'shared-support',
    'trainer-support',
  ]);
  assert.equal(
    (await request('/trainer/missions/conference-session/resources', { cookie: trainer })).status,
    403,
  );
  assert.equal(
    (await request('/trainer/missions/session/resources/trainer-support', { cookie: trainer })).status,
    200,
  );
  assert.equal((await request('/uploads/trainer-support', { cookie: owner })).status, 403);
  assert.equal((await request('/uploads/trainer-support')).status, 401);
  // The requester has a confirmed registration in the integration fixture.
  assert.equal((await request('/uploads/shared-support', { cookie: owner })).status, 200);
  await pool.query("update training_programs set document_assignments=jsonb_set(document_assignments,'{1,audience}','\"participant\"') where id='program'");
  assert.equal((await request('/uploads/shared-support', { cookie: owner })).status,200);
  assert.equal((await request('/uploads/shared-support', { cookie: trainer })).status,403);
  await pool.query("update uploaded_assets set document_visibility='public' where id='shared-support'");
  assert.equal((await request('/uploads/shared-support')).status,200);
  await pool.query("update uploaded_assets set document_visibility='admin_private' where id='shared-support'");
  await pool.query("update training_programs set document_assignments=jsonb_set(document_assignments,'{1,audience}','\"both\"') where id='program'");
  const catalog = await (await request('/formations')).json();
  const assignments = catalog.programs.find((program) => program.id === 'program').documentAssignments;
  assert.ok(!assignments.some((assignment) => assignment.documentId === 'trainer-support'));
  assert.ok(assignments.some((assignment) => assignment.documentId === 'legacy-support'));
  const administrativeCatalog = await (await request('/formations', { cookie: admin })).json();
  const program = administrativeCatalog.programs.find((candidate) => candidate.id === 'program');
  let save = await request('/formations/program', { method: 'PUT', cookie: admin, body: program });
  assert.equal(save.status, 200, await save.text());
  const savedVersion = (await orders())[0].version;
  // An older editor omitting audience must preserve an existing restriction.
  const legacyEditor = {
    ...program,
    documentAssignments: program.documentAssignments.map(({ audience, ...assignment }) => assignment),
  };
  save = await request('/formations/program', { method: 'PUT', cookie: admin, body: legacyEditor });
  assert.equal(save.status, 200, await save.text());
  const savedAssignments = (
    await pool.query("select document_assignments from training_programs where id='program'")
  ).rows[0].document_assignments;
  assert.equal(
    savedAssignments.find((assignment) => assignment.documentId === 'trainer-support').audience,
    'trainer',
  );
  assert.equal((await orders())[0].version, savedVersion);
  assert.equal(
    (
      await request('/formations/program', {
        method: 'PUT',
        cookie: admin,
        body: {
          ...program,
          documentAssignments: [{ ...program.documentAssignments[0], audience: 'invalid' }],
        },
      })
    ).status,
    400,
  );
  await pool.query(`insert into training_sessions(id,program_id,date,start_time,end_time,seats)
    select 'inherited-session',program_id,date,start_time,end_time,seats from training_sessions where id='session'`);
  await pool.query(
    "insert into training_session_trainers(session_id,user_id) values('inherited-session','trainer')",
  );
  const inherited = await (
    await request('/trainer/missions/inherited-session/resources', { cookie: trainer })
  ).json();
  assert.deepEqual(inherited.resources.map((document) => document.id).sort(), [
    'shared-support',
    'trainer-support',
  ]);
  await pool.query("delete from training_session_trainers where session_id='inherited-session'");
  current = (await orders())[0];
  await generate(current.id);
  current = (await orders())[0];
  assert.equal(
    (await request('/check-in-session-statuses/session/archive-documents', { method: 'POST', cookie: admin }))
      .status,
    200,
  );
  assert.equal((await orders())[0].mailStatus, 'queued');
  // Even an accidental visibility change must not bypass the audience check.
  await pool.query("update uploaded_assets set document_visibility='public' where id='trainer-support'");
  assert.equal((await request('/uploads/trainer-support')).status, 401);
  await pool.query(
    "update uploaded_assets set document_visibility='admin_private' where id='trainer-support'",
  );
  await pool.query("delete from training_session_trainers where session_id='session' and user_id='trainer'");
  assert.equal((await request('/uploads/' + current.assetId, { cookie: trainer })).status, 403);
  assert.equal((await request('/uploads/trainer-support', { cookie: trainer })).status, 403);
  assert.equal((await confirm(current.id)).status, 403);
  assert.equal(
    (
      await pool.query("select status from outbound_mail_jobs where metadata->>'trainerMissionOrderId'=$1", [
        current.id,
      ])
    ).rows[0].status,
    'archived',
  );
  const staleJob = (
    await pool.query(
      `select id,related_session_id as "relatedSessionId",metadata
    from outbound_mail_jobs where metadata->>'trainerMissionOrderId'=$1`,
      [current.id],
    )
  ).rows[0];
  const delivery = createTrainerMissionOrderService({ pool });
  const rejectedSend = () => {
    throw new Error('A withdrawn mission must never be sent');
  };
  assert.equal(await delivery.deliverOrder(staleJob, rejectedSend, rejectedSend), null);
  await pool.query("insert into training_session_trainers(session_id,user_id) values('session','trainer')");
  assert.equal((await orders())[0].version, current.version + 1);
  assert.equal((await orders())[0].confirmedAt, null);
  await generate((await orders())[0].id);
  console.log(
    'PASS: trainer document audiences, direct download isolation, baseline upgrade, versioned PDF, explicit confirmation, rollback/retry and withdrawal.',
  );
}
