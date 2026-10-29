import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { createMailQueueService } from './mailQueueService.js';

function normalizeMailJobRow(row) {
  return {
    id: row.id,
    jobKind: row.job_kind,
    recipientEmail: row.recipient_email,
    recipientName: row.recipient_name ?? undefined,
    subject: row.subject,
    bodyText: row.body_text,
    status: row.status,
    errorMessage: row.error_message ?? undefined,
    idempotencyKey: row.idempotency_key ?? undefined,
    attemptCount: row.attempt_count ?? 0,
    lastAttemptAt: row.last_attempt_at ?? undefined,
    nextAttemptAt: row.next_attempt_at ?? undefined,
    metadata: row.metadata ?? {},
  };
}

function createMemoryPool(getNow = () => new Date()) {
  const jobs = [];

  return {
    jobs,
    async query(sql, params = []) {
      if (sql.includes('insert into outbound_mail_jobs')) {
        const [id, jobKind, recipientEmail, recipientName, subject, bodyText, relatedUserId, relatedProgramId, relatedSessionId, status, errorMessage, metadata, idempotencyKey] = params;
        if (sql.includes('on conflict') && jobs.some((job) => job.idempotency_key === idempotencyKey)) {
          return { rowCount: 0, rows: [] };
        }
        const row = {
          id, job_kind: jobKind, recipient_email: recipientEmail, recipient_name: recipientName,
          subject, body_text: bodyText, related_user_id: relatedUserId, related_program_id: relatedProgramId,
          related_session_id: relatedSessionId, status, error_message: errorMessage,
          metadata: JSON.parse(metadata), idempotency_key: idempotencyKey,
          attempt_count: 0, last_attempt_at: null, next_attempt_at: null,
          created_at: new Date(0), updated_at: new Date(0),
        };
        jobs.push(row);
        return { rowCount: 1, rows: [row] };
      }

      if (sql.includes('select * from outbound_mail_jobs where idempotency_key')) {
        const row = jobs.find((job) => job.idempotency_key === params[0]);
        return { rowCount: row ? 1 : 0, rows: row ? [row] : [] };
      }

      if (sql.includes("set status = 'queued', processing_started_at = null")) {
        const deadline = params[0].getTime();
        jobs.forEach((job) => {
          if (job.status === 'processing' && job.processing_started_at?.getTime() <= deadline) {
            job.status = 'queued';
            job.processing_started_at = null;
            job.next_attempt_at = getNow();
          }
        });
        return { rowCount: 0, rows: [] };
      }

      if (sql.includes("set status = 'processing'")) {
        const now = getNow().getTime();
        const [batchSize, startedAt] = params;
        const rows = jobs
          .filter((job) => job.status === 'queued' && (!job.next_attempt_at || job.next_attempt_at.getTime() <= now))
          .slice(0, batchSize);
        rows.forEach((job) => {
          job.status = 'processing';
          job.processing_started_at = startedAt;
          job.next_attempt_at = null;
        });
        return { rowCount: rows.length, rows };
      }

      if (sql.includes('where status = \'queued\'')) {
        const now = getNow().getTime();
        const rows = jobs.filter((job) => job.status === 'queued' && (!job.next_attempt_at || job.next_attempt_at.getTime() <= now));
        return { rowCount: rows.length, rows };
      }

      if (sql.includes('attempt_count = $4')) {
        const job = jobs.find((candidate) => candidate.id === params[0]);
        Object.assign(job, {
          status: params[1], error_message: params[2], attempt_count: params[3],
          last_attempt_at: params[4], next_attempt_at: params[5], processing_started_at: null,
        });
        return { rowCount: 1, rows: [job] };
      }

      throw new Error(`Unexpected SQL in test: ${sql}`);
    },
  };
}

function createService(pool, { sendMail, getNow, terminalEvents = [] }) {
  return createMailQueueService({
    pool,
    crypto,
    asTrimmedString: (value) => (typeof value === 'string' ? value.trim() : ''),
    parseBooleanEnv: (_value, fallback) => fallback,
    parseIntegerEnv: (value, fallback) => Number.isFinite(Number.parseInt(value, 10)) ? Number.parseInt(value, 10) : fallback,
    normalizeLogin: (value) => (typeof value === 'string' ? value.trim().toLowerCase() : ''),
    defaultMailProcessIntervalMs: 60_000,
    defaultMailProcessBatchSize: 20,
    getCurrentDateInTimeZone: () => '2026-01-01',
    getCurrentHourInTimeZone: () => 12,
    upsertDocumentDeliveryLog: async (_queryable, input) => {
      terminalEvents.push(`document:${input.status}`);
      return null;
    },
    appendActivityLog: async () => null,
    normalizeMailJobRow,
    normalizeSessionGeneratedDocumentRow: (row) => row,
    prepareFollowUpCampaignMailJobForDelivery: async () => null,
    syncFollowUpCampaignMailJobStatus: async (_queryable, _job, status) => {
      terminalEvents.push(`followup:${status}`);
      return null;
    },
    syncDocumentDeliveryLogFromMailJobOverride: async (_queryable, _job, status) => {
      terminalEvents.push(`document:${status}`);
      return null;
    },
    syncSessionGeneratedDocumentFromMailJobOverride: async (_queryable, _job, status) => {
      terminalEvents.push(`generated:${status}`);
      return null;
    },
    smtpTransportFactory: () => ({ sendMail }),
    getNow,
  });
}

function mailInput(extra = {}) {
  return {
    jobKind: 'manual', recipientEmail: 'trainer@example.test', subject: 'Test', bodyText: 'Body', ...extra,
  };
}

test('queueOutboundMailJob deduplicates concurrent idempotent inserts but not jobs without a key', async () => {
  const pool = createMemoryPool();
  const service = createService(pool, { sendMail: async () => {}, getNow: () => new Date() });

  const [first, second] = await Promise.all([
    service.queueOutboundMailJob(pool, mailInput({ idempotencyKey: 'document:session-1:recipient-1' })),
    service.queueOutboundMailJob(pool, mailInput({ idempotencyKey: 'document:session-1:recipient-1' })),
  ]);

  assert.equal(pool.jobs.length, 1);
  assert.equal(first.id, second.id);

  await service.queueOutboundMailJob(pool, mailInput());
  await service.queueOutboundMailJob(pool, mailInput());
  assert.equal(pool.jobs.length, 3);
});

test('SMTP retries use bounded configurable schedule and sent jobs are not selected again', async () => {
  const previousEnv = {
    SMTP_HOST: process.env.SMTP_HOST, SMTP_FROM_EMAIL: process.env.SMTP_FROM_EMAIL,
    MAIL_JOB_MAX_ATTEMPTS: process.env.MAIL_JOB_MAX_ATTEMPTS, MAIL_JOB_RETRY_DELAYS_MS: process.env.MAIL_JOB_RETRY_DELAYS_MS,
  };
  process.env.SMTP_HOST = 'smtp.example.test';
  process.env.SMTP_FROM_EMAIL = 'noreply@example.test';
  process.env.MAIL_JOB_MAX_ATTEMPTS = '3';
  process.env.MAIL_JOB_RETRY_DELAYS_MS = '60000,300000,1800000';

  try {
    let now = new Date('2026-01-01T10:00:00.000Z');
    const pool = createMemoryPool(() => now);
    const outcomes = [new Error('first_failure'), new Error('second_failure'), new Error('third_failure'), 'success'];
    let sendCount = 0;
    const terminalEvents = [];
    const service = createService(pool, {
      getNow: () => now,
      sendMail: async () => {
        const outcome = outcomes[sendCount++];
        if (outcome instanceof Error) throw outcome;
      },
      terminalEvents,
    });

    await service.queueOutboundMailJob(pool, mailInput({
      idempotencyKey: 'retry-failure',
      jobKind: 'document_delivery',
      metadata: { generatedDocumentId: 'generated-1', followUpCampaignId: 'campaign-1' },
    }));
    await service.processOutboundMailQueue();
    assert.deepEqual({ status: pool.jobs[0].status, attempts: pool.jobs[0].attempt_count }, { status: 'queued', attempts: 1 });
    assert.equal(pool.jobs[0].next_attempt_at.toISOString(), '2026-01-01T10:01:00.000Z');
    assert.deepEqual(terminalEvents, []);

    now = pool.jobs[0].next_attempt_at;
    await service.processOutboundMailQueue();
    assert.deepEqual({ status: pool.jobs[0].status, attempts: pool.jobs[0].attempt_count }, { status: 'queued', attempts: 2 });
    assert.equal(pool.jobs[0].next_attempt_at.toISOString(), '2026-01-01T10:06:00.000Z');
    assert.deepEqual(terminalEvents, []);

    now = pool.jobs[0].next_attempt_at;
    await service.processOutboundMailQueue();
    assert.deepEqual({ status: pool.jobs[0].status, attempts: pool.jobs[0].attempt_count, next: pool.jobs[0].next_attempt_at }, { status: 'failed', attempts: 3, next: null });
    assert.deepEqual(terminalEvents, ['document:failed', 'generated:failed', 'followup:failed']);

    await service.queueOutboundMailJob(pool, mailInput({ idempotencyKey: 'retry-success' }));
    await service.processOutboundMailQueue();
    const sent = pool.jobs[1];
    assert.deepEqual({ status: sent.status, attempts: sent.attempt_count, next: sent.next_attempt_at }, { status: 'sent', attempts: 1, next: null });
    await service.processOutboundMailQueue();
    assert.equal(sendCount, 4);
  } finally {
    for (const [key, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});

test('a transient SMTP failure followed by success never emits a terminal failed state', async () => {
  const previousHost = process.env.SMTP_HOST;
  const previousFrom = process.env.SMTP_FROM_EMAIL;
  process.env.SMTP_HOST = 'smtp.example.test';
  process.env.SMTP_FROM_EMAIL = 'noreply@example.test';

  try {
    let now = new Date('2026-01-01T10:00:00.000Z');
    const pool = createMemoryPool(() => now);
    const terminalEvents = [];
    let sent = false;
    const service = createService(pool, {
      getNow: () => now,
      terminalEvents,
      sendMail: async () => {
        if (!sent) {
          sent = true;
          throw new Error('temporary_failure');
        }
      },
    });

    await service.queueOutboundMailJob(pool, mailInput({
      jobKind: 'document_delivery',
      idempotencyKey: 'retry-then-success',
      metadata: { generatedDocumentId: 'generated-2', followUpCampaignId: 'campaign-2' },
    }));
    await service.processOutboundMailQueue();
    assert.equal(pool.jobs[0].status, 'queued');
    assert.deepEqual(terminalEvents, []);

    now = pool.jobs[0].next_attempt_at;
    await service.processOutboundMailQueue();
    assert.equal(pool.jobs[0].status, 'sent');
    assert.deepEqual(terminalEvents, ['document:sent', 'generated:sent', 'followup:sent']);
  } finally {
    if (previousHost === undefined) delete process.env.SMTP_HOST; else process.env.SMTP_HOST = previousHost;
    if (previousFrom === undefined) delete process.env.SMTP_FROM_EMAIL; else process.env.SMTP_FROM_EMAIL = previousFrom;
  }
});

test('two independent workers atomically claim a queued job only once', async () => {
  const previousHost = process.env.SMTP_HOST;
  const previousFrom = process.env.SMTP_FROM_EMAIL;
  process.env.SMTP_HOST = 'smtp.example.test';
  process.env.SMTP_FROM_EMAIL = 'noreply@example.test';

  try {
    const pool = createMemoryPool(() => new Date('2026-01-01T10:00:00.000Z'));
    let sentCount = 0;
    const firstWorker = createService(pool, { getNow: () => new Date('2026-01-01T10:00:00.000Z'), sendMail: async () => { sentCount += 1; } });
    const secondWorker = createService(pool, { getNow: () => new Date('2026-01-01T10:00:00.000Z'), sendMail: async () => { sentCount += 1; } });
    await firstWorker.queueOutboundMailJob(pool, mailInput({ idempotencyKey: 'single-claim' }));

    await Promise.all([firstWorker.processOutboundMailQueue(), secondWorker.processOutboundMailQueue()]);

    assert.equal(sentCount, 1);
    assert.equal(pool.jobs[0].status, 'sent');
    assert.equal(pool.jobs[0].processing_started_at, null);
  } finally {
    if (previousHost === undefined) delete process.env.SMTP_HOST; else process.env.SMTP_HOST = previousHost;
    if (previousFrom === undefined) delete process.env.SMTP_FROM_EMAIL; else process.env.SMTP_FROM_EMAIL = previousFrom;
  }
});

test('disabled worker never touches the queue, including direct invocation', async () => {
  const previous = process.env.MAIL_WORKER_ENABLED;
  process.env.MAIL_WORKER_ENABLED = 'false';
  try {
    const pool = { query() { throw new Error('disabled worker touched database'); } };
    const service = createService(pool, { sendMail() { throw new Error('disabled worker sent mail'); } });
    assert.equal(service.startOutboundMailProcessingScheduler(), null);
    service.triggerOutboundMailProcessing();
    await service.processOutboundMailQueue();
  } finally {
    if (previous === undefined) delete process.env.MAIL_WORKER_ENABLED;
    else process.env.MAIL_WORKER_ENABLED = previous;
  }
});
