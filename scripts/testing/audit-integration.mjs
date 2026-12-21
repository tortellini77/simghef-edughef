import { verifyTrainerCompletion } from './trainer-completion-checks.mjs';
import { verifyTrainerDocuments } from './trainer-documents-checks.mjs';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import pg from '../../server/api/node_modules/pg/lib/index.js';
import { hashPassword } from '../../server/api/securityUtils.js';

// Deliberately hard-coded disposable target. Never accept DATABASE_URL here.
const pool = new pg.Pool({ connectionString: 'postgresql://postgres:audit-local-only@127.0.0.1:55439/simghef_audit' });
const base = 'http://127.0.0.1:31049';
const profile = { organization: 'external', discipline: 'paramedical', isManager: false, isIntern: false };
let child;
async function request(path, { cookie, method = 'GET', body } = {}) {
  return fetch(base + path, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
}
async function login(loginOrEmail, admin = false) {
  const res = await request(admin ? '/admin/auth/login' : '/auth/login', { method: 'POST', body: { loginOrEmail, username: loginOrEmail, login: loginOrEmail, password: 'audit-test-password' } });
  assert.equal(res.status, 200, 'fixture login: ' + loginOrEmail);
  return res.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
}
try {
  assert.equal((await pool.query('select current_database() as name')).rows[0].name, 'simghef_audit');
  // Exclusive local fixture only; production is never accepted by this harness.
  await pool.query('drop schema public cascade; create schema public');
  for (const name of (await readdir('server/db/migrations')).filter((name) => name.endsWith('.sql') && name < '040_').sort()) {
    await pool.query(await readFile('server/db/migrations/' + name, 'utf8'));
  }
  for (const id of ['owner', 'other', 'trainer']) {
    await pool.query(`insert into user_accounts(id,login,email,full_name,password_hash,professional_profile,account_role) values($1,$1,$2,$1,$3,$4,$5)`, [id, id + '@example.test', hashPassword('audit-test-password'), profile, id === 'trainer' ? 'trainer' : 'participant']);
  }
  await pool.query('update admin_accounts set password_hash=$1', [hashPassword('audit-test-password')]);
  await pool.query(`insert into training_programs(id,slug,title,category,site_variant) values('program','programme-test','Programme de recette','crisis','simghef'),('conference','conference-test','Conférence de recette','crisis','conferences')`);
  const seats = Object.fromEntries(['external_paramedical','external_medical','ghef_paramedical','ghef_medical'].map((key) => [key, { total: 20, available: 20 }]));
  await pool.query(`insert into training_sessions(id,program_id,date,start_time,end_time,seats) values('session','program','2027-01-10','09:00','17:00',$1),('conference-session','conference','2027-01-11','09:00','17:00',$1)`, [seats]);
  // 045 reattaches agenda sessions to catalogue programs that production gets from the seed.
  await pool.query(`insert into training_programs(id,slug,title,category,site_variant) values
    ('competence-reanimation-cardio-pulmonaire-crac','crac-recette','CRAC de recette','crisis','simghef'),
    ('detresses-vitales-adulte','detresses-adulte-recette','Détresses adulte de recette','crisis','simghef'),
    ('situations-urgence-soins-critiques','soins-critiques-recette','Soins critiques de recette','crisis','simghef')`);
  await pool.query(`insert into training_session_trainers(session_id,user_id) values('session','trainer')`);
  // Upgrade an existing assignment without retroactive generation or mail.
  await pool.query(await readFile('server/db/migrations/040_trainer_mission_orders.sql','utf8'));
  for (const name of (await readdir('server/db/migrations')).filter(name => name.endsWith('.sql') && name >= '041_').sort()) await pool.query(await readFile('server/db/migrations/'+name,'utf8'));
  await pool.query(`insert into training_programs(id,slug,title,category,site_variant) values('jour-j','jour-j-recette','Formation Jour J de recette','crisis','simghef')`);
  await pool.query(`insert into training_sessions(id,program_id,date,start_time,end_time,seats)
    values ('session-today','jour-j',(now() at time zone 'Europe/Paris')::date,'00:00','23:59',$1),
           ('other-today','jour-j',(now() at time zone 'Europe/Paris')::date,'09:00','17:00',$1),
           ('second-today','jour-j',(now() at time zone 'Europe/Paris')::date,'08:00','17:00',$1)`, [seats]);
  await pool.query(`insert into training_session_trainers(session_id,user_id) values ('session-today','trainer'),('second-today','trainer')`);
  child = spawn(process.execPath, ['server.js'], { cwd: 'server/api', env: {
    ...process.env, NODE_ENV: 'development', PORT: '31049', MAIL_WORKER_ENABLED: 'false',
    DATABASE_URL: 'postgresql://postgres:audit-local-only@127.0.0.1:55439/simghef_audit',
    SESSION_SECRET: 'isolated-audit-cookie-signature-key-only', SESSION_COOKIE_SECURE: 'false',
    TRAINER_LOGIN: 'recette-partage', TRAINER_PASSWORD: 'audit-test-password',
    APP_PUBLIC_BASE_URL: base, CORS_ALLOWED_ORIGINS: base, SMTP_HOST: '', SMTP_FROM_EMAIL: '',
  }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let attempt = 0; attempt < 100; attempt++) {
    try { if ((await request('/ready')).status === 200) break; } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.equal((await request('/ready')).status, 200);
  const sitemap = await (await request('/public/sitemap.xml')).text(); assert.ok(sitemap.includes('/formation/programme-test')); assert.ok(!sitemap.includes('/conference/conference-test')); assert.ok(!sitemap.includes('/admin'));
  const owner = await login('owner'); const other = await login('other'); const trainer = await login('trainer');
  const admin = await login('admin', true); const secretary = await login('secretaire', true);
  const payload = { id: 'request-1', programId: 'program', sessionId: 'session', submittedAt: '2000-01-01', requesterName: 'Client', requesterEmail: 'client@example.test', requesterUserId: 'other', profile, workflowStatus: 'confirmed', participants: [{ firstName: 'Alice', lastName: 'Recette', email: 'alice@example.test' }] };
  assert.equal((await request('/registrations', { method: 'POST', body: payload })).status, 401);
  assert.equal((await request('/registrations', { method: 'POST', cookie: owner, body: { ...payload, sessionId: 'conference-session' } })).status, 400);
  let res = await request('/registrations', { method: 'POST', cookie: owner, body: payload });
  assert.equal(res.status, 201, 'authenticated registration: ' + (res.status !== 201 ? await res.text() : 'ok'));
  const saved = (await res.json()).registration;
  assert.equal(saved.requesterUserId, 'owner'); assert.equal(saved.requesterEmail, 'owner@example.test');
  assert.notEqual(saved.submittedAt, payload.submittedAt);
  assert.equal((await pool.query(`select count(*)::int as count from outbound_mail_jobs where metadata->>'registrationId'='request-1'`)).rows[0].count, 1);
  const retry = await request('/registrations', { method:'POST',cookie:owner,body:payload }); assert.equal(retry.status,200); assert.equal((await retry.json()).registration.id,'request-1');
  const before = (await pool.query(`select cancellation_status from registrations where id='request-1'`)).rows[0];
  assert.equal((await request('/registrations/request-1/cancellation-request', { method: 'PATCH', body: { reason: 'test' } })).status, 401);
  assert.equal((await request('/registrations/request-1/cancellation-request', { method: 'PATCH', cookie: other, body: { reason: 'test' } })).status, 403);
  assert.deepEqual((await pool.query(`select cancellation_status from registrations where id='request-1'`)).rows[0], before);
  assert.equal((await request('/registrations/request-1/cancellation-request', { method: 'PATCH', cookie: owner, body: { reason: 'test' } })).status, 200);
  assert.equal((await request('/formations/program', { method: 'PUT', cookie: secretary, body: {} })).status, 403);
  assert.equal((await request('/formations/program', { method: 'PUT', cookie: admin, body: {} })).status, 400);
  const concurrent = { ...payload, participants: [{ firstName: 'Concurrent', lastName: 'Recette', email: 'concurrent@example.test' }] };
  const results = await Promise.all(['race-1','race-2'].map((id) => request('/registrations', { method: 'POST', cookie: owner, body: { ...concurrent, id } })));
  assert.deepEqual(results.map((res) => res.status).sort(), [201,409]);
  // Quotas are set by migration 050; exactly two seats (request-1 + race winner) must be taken.
  const quota = (await pool.query(`select (seats->'external_paramedical'->>'total')::int as total, (seats->'external_paramedical'->>'available')::int as available from training_sessions where id='session'`)).rows[0];
  assert.equal(quota.available, quota.total - 2);
  res = await request('/registrations?limit=1', { cookie: admin }); const page1 = await res.json(); assert.equal(page1.registrations.length,1); assert.ok(page1.nextCursor);
  const page2 = await (await request('/registrations?limit=1&cursor=' + encodeURIComponent(page1.nextCursor), { cookie: admin })).json(); assert.equal(page2.registrations.length,1); assert.notEqual(page1.registrations[0].id,page2.registrations[0].id);
  assert.equal((await request('/registrations?cursor=invalid', { cookie: admin })).status,400);
  assert.equal((await request('/trainer/missions/session', { cookie: trainer })).status,200);
  assert.equal((await request('/trainer/missions/conference-session', { cookie: trainer })).status,403);
  const context = await request('/client-context', { cookie: admin }); assert.equal(context.status,200); assert.ok((await context.json()).adminSession); assert.equal(context.headers.getSetCookie().length,0);
  await verifyTrainerDocuments({ pool, request, trainer, owner, admin, secretary });
  await verifyTrainerCompletion({ pool, request, trainer, owner, admin, secretary });
  // Fail the transactional outbox insert. No registration or seat change may survive.
  await pool.query(`create function fail_audit_mail() returns trigger language plpgsql as $$ begin raise exception 'synthetic outbox failure'; end $$; create trigger audit_fail_mail before insert on outbound_mail_jobs for each row execute function fail_audit_mail()`);
  res = await request('/registrations', { method: 'POST', cookie: owner, body: { ...payload, id: 'outbox-failure', participants: [{ firstName: 'Panne', lastName: 'Recette', email: 'panne@example.test' }] } });
  assert.equal(res.status,500);
  assert.equal((await pool.query(`select count(*)::int as count from registrations where id='outbox-failure'`)).rows[0].count,0);
  assert.equal((await pool.query(`select (seats->'external_paramedical'->>'available')::int as available from training_sessions where id='session'`)).rows[0].available, quota.available);
  await pool.query('drop trigger audit_fail_mail on outbound_mail_jobs; drop function fail_audit_mail()');
  res = await request('/registrations', { method: 'POST', body: { ...payload, id:'guest', programId:'conference', sessionId:'conference-session' } }); assert.equal(res.status,201); assert.equal((await res.json()).registration.requesterUserId,undefined);
  await pool.query("insert into check_in_drafts(draft_id,updated_at) values('old-draft',now()-interval '31 days'),('recent-draft',now())");
  const preview = await request('/admin/retention', { cookie: admin }); assert.equal(preview.status,200); assert.equal((await preview.json()).candidates.drafts,1);
  assert.equal((await request('/admin/retention/cleanup', { cookie:secretary, method:'POST', body:{} })).status,403);
  assert.equal((await request('/admin/retention/cleanup', { cookie:admin, method:'POST', body:{ confirm:'PURGE_TECHNICAL_RETENTION' } })).status,403);
  const cleanup = await request('/admin/retention/cleanup', { cookie:admin, method:'POST', body:{ currentPassword:'audit-test-password',confirm:'PURGE_TECHNICAL_RETENTION' } }); assert.equal(cleanup.status,200); assert.equal((await cleanup.json()).deleted.drafts,1);
  assert.equal((await pool.query("select count(*)::int as count from check_in_drafts where draft_id='recent-draft'")).rows[0].count,1);
  if (process.env.AUDIT_KEEP_API === 'yes') {
    console.log('Fixture API ready for browser tests on 127.0.0.1:31049');
    await new Promise((resolve) => process.once('SIGTERM', resolve));
  }
  console.log('PASS: real PostgreSQL migrations, login, ownership, RBAC, concurrency, capacity, pagination, trainer isolation, admin bootstrap and atomic outbox rollback.');
} finally {
  if (child && child.exitCode === null) { const done = new Promise((resolve) => child.once('exit', resolve)); child.kill('SIGTERM'); await done; }
  await pool.end();
}
