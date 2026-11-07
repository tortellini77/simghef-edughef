import { loadTrainerPreparation } from '../../server/api/trainerPreparationService.js';
import assert from 'node:assert/strict';
import { createTrainerAutomationService } from '../../server/api/trainerAutomationService.js';
export async function verifyTrainerCompletion({pool,request,trainer,owner,admin,secretary}){
  for(const cookie of [undefined,owner,secretary])assert.ok([401,403].includes((await request('/trainer/profile',{cookie})).status));
  assert.equal((await request('/admin/trainer-development',{cookie:secretary})).status,403);
  let response=await request('/trainer/missions/session/preparation',{cookie:trainer});assert.equal(response.status,200);let data=await response.json();assert.equal(data.preparation.state,'available');
  assert.ok(data.preparation.candidates.length);assert.deepEqual(Object.keys(data.preparation.candidates[0]).sort(),['firstName','lastName','role']);
  assert.equal((await request('/trainer/missions/conference-session/preparation',{cookie:trainer})).status,403);
  // Session end and three calendar months are interpreted by PostgreSQL in Paris.
  await pool.query("update training_sessions set date=(now() at time zone 'Europe/Paris')::date-interval '4 months' where id='session'");
  response=await request('/trainer/missions/session/preparation',{cookie:trainer});data=await response.json();assert.deepEqual(data.preparation,{state:'expired'});
  const feedback={satisfaction:4,selfEvaluation:'Auto-évaluation',personalPlus:'Communication',personalDelta:'Priorisation',environmentPlus:'Matériel prêt',environmentDelta:'Acoustique'};
  assert.equal((await request('/trainer/missions/session/feedback',{cookie:trainer,method:'POST',body:feedback})).status,200);
  assert.equal((await request('/trainer/missions/session/feedback',{cookie:trainer,method:'POST',body:{...feedback,satisfaction:5}})).status,200);
  assert.equal((await pool.query("select count(*)::int as count from trainer_session_feedback where session_id='session' and user_id='trainer'")).rows[0].count,1);
  assert.equal((await request('/trainer/missions/conference-session/feedback',{cookie:trainer,method:'POST',body:feedback})).status,403);
  await pool.query("update training_sessions set date='2027-01-10' where id='session'");
  assert.equal((await request('/trainer/missions/session/feedback',{cookie:trainer,method:'POST',body:feedback})).status,409);
  assert.equal((await request('/trainer/development-actions',{cookie:trainer,method:'POST',body:{title:'Améliorer le briefing',origin:'self',note:'Préparer une trame'}})).status,201);
  data=await(await request('/trainer/profile',{cookie:trainer})).json();const action=data.actions[0];
  assert.equal((await request('/trainer/development-actions/'+action.id,{cookie:trainer,method:'POST',body:{status:'achieved'}})).status,409);
  assert.equal((await request('/trainer/development-actions/'+action.id,{cookie:trainer,method:'POST',body:{status:'agree'}})).status,200);
  assert.equal((await pool.query('select status from trainer_development_actions where id=$1',[action.id])).rows[0].status,'proposed');
  assert.equal((await request('/admin/trainer-development/actions/'+action.id,{cookie:admin,method:'POST',body:{status:'agree'}})).status,200);
  for(const status of ['in_progress','reevaluate'])assert.equal((await request('/trainer/development-actions/'+action.id,{cookie:trainer,method:'POST',body:{status}})).status,200);
  assert.equal((await request('/admin/trainer-development/actions/'+action.id,{cookie:admin,method:'POST',body:{status:'achieved'}})).status,200);
  assert.equal((await request('/trainer/annual-reviews',{cookie:trainer,method:'POST',body:{}})).status,200);
  const year=new Date().getFullYear();
  assert.equal((await request(`/trainer/annual-reviews/${year}/submit`,{cookie:trainer,method:'POST',body:{noNewDiploma:true}})).status,409);
  const base='http://127.0.0.1:31049';
  for(const kind of ['cv','authorization']){
    response=await fetch(`${base}/trainer/annual-reviews/${year}/documents/${kind}`,{method:'POST',headers:{Cookie:trainer,'Content-Type':'application/pdf'},body:Buffer.from('%PDF-1.4\n% fixture only\n')});assert.equal(response.status,201);
  }
  data=await(await request('/trainer/profile',{cookie:trainer})).json();const document=data.documents[0];
  assert.equal((await request('/trainer/annual-documents/'+document.id,{cookie:trainer})).status,200);
  assert.equal((await request('/trainer/annual-documents/'+document.id,{cookie:owner})).status,403);
  assert.equal((await request(`/trainer/annual-reviews/${year}/submit`,{cookie:trainer,method:'POST',body:{noNewDiploma:true}})).status,200);
  assert.equal((await request(`/admin/trainer-development/reviews/trainer/${year}`,{cookie:admin,method:'POST',body:{status:'validated'}})).status,200);
  assert.equal((await request(`/trainer/annual-reviews/${year}/submit`,{cookie:trainer,method:'POST',body:{noNewDiploma:true}})).status,409);
  const queued=[];
  const automation=createTrainerAutomationService({pool,queueOutboundMailJob:async(_,job)=>queued.push(job),getPublicBaseUrl:()=>base});
  await automation.prepare();
  assert.equal(await automation.eligible({jobKind:'trainer_session_reminder',relatedUserId:'trainer',metadata:{trainerAutomation:'annual',year}}),false);
  await pool.query("delete from training_session_trainers where session_id='session' and user_id='trainer'");
  assert.equal((await request('/trainer/missions/session/preparation',{cookie:trainer})).status,403);
  await pool.query("insert into training_session_trainers(session_id,user_id) values('session','trainer')");
  const latest=(await pool.query("select id from trainer_mission_orders where session_id='session' and trainer_user_id='trainer' and revoked_at is null order by version desc limit 1")).rows[0];
  assert.equal((await request('/admin/trainer-mission-orders/'+latest.id+'/generate',{cookie:admin,method:'POST',body:{}})).status,200);
  // Calendar boundary checks use fixed instants only in this disposable harness.
  const calendar=(await pool.query("select to_char(('2027-01-31 17:00'::timestamp+interval '3 months'),'YYYY-MM-DD HH24:MI') as month_end, to_char((('2027-03-28 17:00'::timestamp+interval '3 months') at time zone 'Europe/Paris') at time zone 'UTC','YYYY-MM-DD HH24:MI') as summer")).rows[0];
  assert.equal(calendar.month_end,'2027-04-30 17:00');assert.equal(calendar.summer,'2027-06-28 15:00');
  let instant='2027-01-15T08:59:00Z';
  const clockPool={query:(sql,params)=>pool.query(sql.replaceAll('now()',"timestamptz '"+instant+"'"),params)};
  instant='2027-04-10T14:59:59Z';assert.equal((await loadTrainerPreparation(clockPool,'session')).state,'available');
  instant='2027-04-10T15:00:00Z';assert.deepEqual(await loadTrainerPreparation(clockPool,'session'),{state:'expired'});
  instant='2027-04-10T15:00:01Z';assert.deepEqual(await loadTrainerPreparation(clockPool,'session'),{state:'expired'});
  instant='2027-01-15T08:59:00Z';
  await pool.query("insert into training_sessions(id,program_id,date,end_date,start_time,end_time,seats) select 'automation-test',program_id,'2027-01-22','2027-01-23','09:00','17:00',seats from training_sessions where id='session'");
  await pool.query("insert into training_session_trainers(session_id,user_id) values('automation-test','trainer')");
  const planned=[];const scheduler=createTrainerAutomationService({pool:clockPool,queueOutboundMailJob:async(_,job)=>planned.push(job),getPublicBaseUrl:()=>base});
  await scheduler.prepare();const reminder=planned.find(j=>j.relatedSessionId==='automation-test'&&j.metadata.trainerAutomation==='j7');assert.ok(reminder);assert.equal(await scheduler.eligible(reminder),true);
  await pool.query("update training_sessions set end_date='2027-01-24' where id='automation-test'");assert.equal(await scheduler.eligible(reminder),false);
  await pool.query("update training_sessions set date='2027-01-14',end_date='2027-01-15' where id='automation-test'");instant='2027-01-15T18:00:00Z';planned.length=0;await scheduler.prepare();const invitation=planned.find(j=>j.relatedSessionId==='automation-test'&&j.metadata.trainerAutomation==='feedback');assert.ok(invitation);assert.equal(await scheduler.eligible(invitation),true);
  instant='2027-01-22T09:00:00Z';planned.length=0;await scheduler.prepare();const followup=planned.find(j=>j.relatedSessionId==='automation-test'&&j.metadata.trainerAutomation==='feedback-j7');assert.ok(followup);
  await pool.query("insert into trainer_session_feedback(session_id,user_id,satisfaction) values('automation-test','trainer',4)");assert.equal(await scheduler.eligible(followup),false);
  instant='2027-01-30T09:00:00Z';planned.length=0;await scheduler.prepare();assert.ok(planned.some(j=>j.metadata.trainerAutomation==='annual'&&j.idempotencyKey.endsWith(':2027:1')));
  await pool.query("delete from training_sessions where id='automation-test'");await pool.query("delete from trainer_annual_reviews where year=2027");
  // Uploaded progression evidence remains private and attached to its owner.
  response=await fetch(`${base}/trainer/development-actions/${action.id}/documents`,{method:'POST',headers:{Cookie:trainer,'Content-Type':'application/pdf'},body:Buffer.from('%PDF-1.4\n% fixture only\n')});assert.equal(response.status,201);
  const proof=(await(await request('/trainer/profile',{cookie:trainer})).json()).actionDocuments[0];assert.ok(proof);
  assert.equal((await request('/trainer/development-documents/'+proof.id,{cookie:trainer})).status,200);
  assert.equal((await request('/trainer/development-documents/'+proof.id,{cookie:owner})).status,403);
  await pool.query("insert into qualiopi_evidence_items(id,criterion_id,indicator_id,title) values('trainer-quality-test','criterion_1','indicator_1','Preuve fictive de recette')");
  const evidence={id:'trainer-quality-test'};
  assert.equal((await request('/admin/qualiopi/trainer-evidence/'+evidence.id,{cookie:admin,method:'POST',body:{trainerId:'trainer'}})).status,200);
  assert.equal((await request('/admin/qualiopi/trainer-evidence/'+evidence.id,{cookie:secretary,method:'POST',body:{trainerId:'trainer'}})).status,403);
  console.log('PASS: trainer preparation minimization/expiration, feedback, shared progression validation, annual private files, quality review and reminder suppression.');
}
