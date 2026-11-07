import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
const nodemailer = createRequire(new URL('../../server/api/package.json', import.meta.url))('nodemailer');
import { createMailQueueService } from '../../server/api/mailQueueService.js';
import { createPayloadNormalizationHelpers } from '../../server/api/payloadNormalization.js';
import { createTrainerMissionOrderService } from '../../server/api/trainerMissionOrderService.js';

export async function verifyTrainerMail({ pool, orderId, request, admin }) {
  const keys = ['MAIL_WORKER_ENABLED', 'SMTP_HOST', 'SMTP_FROM_EMAIL'];
  const savedEnvironment = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  process.env.MAIL_WORKER_ENABLED = 'true';
  process.env.SMTP_HOST = 'synthetic-only.invalid';
  process.env.SMTP_FROM_EMAIL = 'test@example.invalid';
  const normalize = createPayloadNormalizationHelpers({});
  const delivery = createTrainerMissionOrderService({ pool });
  const stream = nodemailer.createTransport({ streamTransport: true, buffer: true });
  const messages = [];
  let failedOnce = false;
  let ambiguousDelivery = false;
  let ambiguousAttempts = 0;
  const makeWorker = () =>
    createMailQueueService({
      pool,
      crypto,
      asTrimmedString: (value) => (typeof value === 'string' ? value.trim() : ''),
      normalizeLogin: (value) => String(value || '').toLowerCase(),
      parseIntegerEnv: (value, fallback) => Number.parseInt(value, 10) || fallback,
      parseBooleanEnv: (_value, fallback) => fallback,
      defaultMailProcessIntervalMs: 60_000,
      defaultMailProcessBatchSize: 100,
      getCurrentDateInTimeZone: () => new Date().toISOString().slice(0, 10),
      getCurrentHourInTimeZone: () => 12,
      normalizeMailJobRow: normalize.normalizeMailJobRow,
      normalizeSessionGeneratedDocumentRow: (row) => row,
      prepareFollowUpCampaignMailJobForDelivery: async () => null,
      syncFollowUpCampaignMailJobStatus: async () => null,
      upsertDocumentDeliveryLog: async () => null,
      appendActivityLog: async () => null,
      syncDocumentDeliveryLogFromMailJobOverride: async () => null,
      syncSessionGeneratedDocumentFromMailJobOverride: async () => null,
      deliverTrainerMissionOrder: (...args) => delivery.deliverOrder(...args),
      quarantineTrainerMissionDeliveries: (deadline) => delivery.quarantineUncertainDeliveries(deadline),
      smtpTransportFactory: () => ({
        sendMail: async (mail) => {
          if (mail.subject.startsWith('Ordre de mission')) {
            if (ambiguousDelivery) {
              ambiguousAttempts += 1;
              throw Object.assign(new Error('synthetic disconnect after DATA'), {
                code: 'ESOCKET',
                command: 'DATA',
              });
            }
            if (!failedOnce) {
              failedOnce = true;
              throw Object.assign(new Error('synthetic SMTP failure'), {
                code: 'ECONNREFUSED',
                command: 'CONN',
              });
            }
            assert.equal(mail.attachments[0].content.toString().slice(0, 4), '%PDF');
            const result = await stream.sendMail(mail);
            messages.push(result.message.toString());
          }
        },
      }),
    });
  try {
    const first = makeWorker();
    const second = makeWorker();
    await Promise.all([first.processOutboundMailQueue(), second.processOutboundMailQueue()]);
    let result = await pool.query(
      "select * from outbound_mail_jobs where metadata->>'trainerMissionOrderId'=$1",
      [orderId],
    );
    assert.equal(result.rows[0].attempt_count, 1);
    assert.equal(result.rows[0].status, 'queued');
    assert.ok(result.rows[0].next_attempt_at);
    await pool.query('update outbound_mail_jobs set next_attempt_at=now() where id=$1', [result.rows[0].id]);
    await Promise.all([first.processOutboundMailQueue(), second.processOutboundMailQueue()]);
    result = await pool.query(
      "select * from outbound_mail_jobs where metadata->>'trainerMissionOrderId'=$1",
      [orderId],
    );
    assert.equal(result.rows[0].status, 'sent');
    assert.equal(result.rows[0].attempt_count, 2);
    assert.equal(messages.length, 1);
    assert.match(messages[0], /application\/pdf/);
    assert.match(messages[0], /multipart\/mixed/);
    await first.processOutboundMailQueue();
    assert.equal(messages.length, 1);
    const document = await pool.query('select status,sent_at from session_generated_documents where id=$1', [
      result.rows[0].metadata.generatedDocumentId,
    ]);
    assert.equal(document.rows[0].status, 'sent');
    assert.ok(document.rows[0].sent_at);
    // A distinct fixture isolates delivery recovery from the trainer's UI scenario.
    await pool.query(`insert into training_programs(id,slug,title,category,site_variant)
      values('smtp-program','smtp-program','Recette de livraison incertaine','crisis','simghef')`);
    await pool.query(`insert into training_sessions(id,program_id,date,start_time,end_time,seats)
      select 'smtp-session','smtp-program',date,start_time,end_time,seats from training_sessions where id='session'`);
    await pool.query(
      "insert into training_session_trainers(session_id,user_id) values('smtp-session','trainer-peer')",
    );
    const latestOrder = async () =>
      (
        await pool.query(
          "select id from trainer_mission_orders where session_id='smtp-session' order by version desc limit 1",
        )
      ).rows[0].id;
    const generate = (id) =>
      request('/admin/trainer-mission-orders/' + id + '/generate', { method: 'POST', cookie: admin });
    const resolve = (id, resolution) =>
      request('/admin/trainer-mission-orders/' + id + '/resolve-delivery', {
        method: 'POST',
        cookie: admin,
        body: { resolution },
      });
    let deliveryOrder = await latestOrder();
    await generate(deliveryOrder);
    ambiguousDelivery = true;
    await first.processOutboundMailQueue();
    let uncertain = (
      await pool.query("select * from outbound_mail_jobs where metadata->>'trainerMissionOrderId'=$1", [
        deliveryOrder,
      ])
    ).rows[0];
    assert.equal(uncertain.status, 'failed');
    assert.equal(uncertain.metadata.smtpDeliveryUnknown, true);
    assert.equal(uncertain.next_attempt_at, null);
    await first.processOutboundMailQueue();
    assert.equal(ambiguousAttempts, 1);
    assert.equal((await generate(deliveryOrder)).status, 409);
    assert.equal((await resolve(deliveryOrder, 'not_sent')).status, 200);
    ambiguousDelivery = false;
    await first.processOutboundMailQueue();
    uncertain = (await pool.query('select * from outbound_mail_jobs where id=$1', [uncertain.id])).rows[0];
    assert.equal(uncertain.status, 'sent');
    assert.equal(uncertain.metadata.smtpDeliveryResolution.actor, 'admin');
    assert.equal(uncertain.metadata.smtpDeliveryResolutionHistory.length, 1);
    assert.equal(messages.length, 2);

    // SMTP accepts the PDF, then the database refuses recording success.
    await pool.query("update training_sessions set meal_included=true where id='smtp-session'");
    deliveryOrder = await latestOrder();
    await generate(deliveryOrder);
    await pool.query(`create function fail_trainer_send_commit() returns trigger language plpgsql as $$
      begin if new.status='sent' and new.metadata->>'trainerMissionOrderId'=$order$${deliveryOrder}$order$ then
        raise exception 'synthetic failure after SMTP acceptance'; end if; return new; end $$;
      create trigger fail_trainer_send_commit before update on outbound_mail_jobs for each row execute function fail_trainer_send_commit()`);
    await first.processOutboundMailQueue();
    const acceptedCount = messages.length;
    assert.equal(acceptedCount, 3);
    const interrupted = (
      await pool.query("select * from outbound_mail_jobs where metadata->>'trainerMissionOrderId'=$1", [
        deliveryOrder,
      ])
    ).rows[0];
    assert.equal(interrupted.status, 'processing');
    assert.ok(interrupted.metadata.smtpDeliveryStartedAt);
    await pool.query(
      'drop trigger fail_trainer_send_commit on outbound_mail_jobs; drop function fail_trainer_send_commit()',
    );
    await pool.query(
      "update outbound_mail_jobs set processing_started_at=now()-interval '20 minutes' where id=$1",
      [interrupted.id],
    );
    await second.processOutboundMailQueue();
    assert.equal(messages.length, acceptedCount);
    const quarantined = (await pool.query('select * from outbound_mail_jobs where id=$1', [interrupted.id]))
      .rows[0];
    assert.equal(quarantined.status, 'failed');
    assert.equal(quarantined.metadata.smtpDeliveryUnknown, true);
    assert.equal((await resolve(deliveryOrder, 'sent')).status, 200);
    assert.equal((await resolve(deliveryOrder, 'sent')).status, 200);
    await first.processOutboundMailQueue();
    assert.equal(messages.length, acceptedCount);
    const resolved = (await pool.query('select * from outbound_mail_jobs where id=$1', [interrupted.id]))
      .rows[0];
    assert.equal(resolved.status, 'sent');
    assert.equal(resolved.metadata.smtpDeliveryResolutionHistory.length, 1);
    assert.equal(resolved.metadata.smtpDeliveryUnknown, undefined);
    // Keep one uncertain delivery for the browser's administrative resolution.
    await pool.query("update training_sessions set meal_included=false where id='smtp-session'");
    deliveryOrder = await latestOrder();
    await generate(deliveryOrder);
    ambiguousDelivery = true;
    await first.processOutboundMailQueue();
    const browserFixture = (await pool.query("select status,metadata from outbound_mail_jobs where metadata->>'trainerMissionOrderId'=$1",[deliveryOrder])).rows[0];
    assert.equal(browserFixture.status,'failed');
    assert.equal(browserFixture.metadata.smtpDeliveryUnknown,true);
  } finally {
    stream.close();
    for (const key of keys) {
      if (savedEnvironment[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnvironment[key];
    }
  }
  console.log(
    'PASS: two mail workers, recoverable SMTP failure, MIME PDF, definite rejection retry, uncertain delivery quarantine, interrupted commit and explicit resolution.',
  );
}
