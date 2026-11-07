import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
const nodemailer = createRequire(new URL('../../server/api/package.json', import.meta.url))('nodemailer');
import { createMailQueueService } from '../../server/api/mailQueueService.js';
import { createPayloadNormalizationHelpers } from '../../server/api/payloadNormalization.js';
import { createTrainerMissionOrderService } from '../../server/api/trainerMissionOrderService.js';

export async function verifyTrainerMail({ pool, orderId }) {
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
      smtpTransportFactory: () => ({
        sendMail: async (mail) => {
          if (mail.subject.startsWith('Ordre de mission')) {
            if (!failedOnce) {
              failedOnce = true;
              throw new Error('synthetic SMTP failure');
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
  } finally {
    stream.close();
    for (const key of keys) {
      if (savedEnvironment[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnvironment[key];
    }
  }
  console.log(
    'PASS: two mail workers, recoverable SMTP failure, one MIME PDF attachment, sent status and no resend.',
  );
}
