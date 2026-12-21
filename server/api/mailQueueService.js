import { isMailWorkerEnabled } from './mailWorkerConfig.js';
import nodemailer from 'nodemailer';
import { hasTrainerOnlyAssetBinding } from './trainerDocumentService.js';

export function createMailQueueService(deps) {
  const {
    pool,
    crypto,
    asTrimmedString,
    parseBooleanEnv,
    parseIntegerEnv,
    normalizeLogin,
    defaultMailProcessIntervalMs,
    defaultMailProcessBatchSize,
    getCurrentDateInTimeZone,
    getCurrentHourInTimeZone,
    upsertDocumentDeliveryLog,
    appendActivityLog,
    normalizeMailJobRow,
    normalizeSessionGeneratedDocumentRow,
    prepareFollowUpCampaignMailJobForDelivery,
    syncFollowUpCampaignMailJobStatus,
    syncDocumentDeliveryLogFromMailJobOverride = null,
    syncSessionGeneratedDocumentFromMailJobOverride = null,
    smtpTransportFactory = nodemailer.createTransport,
    getNow = () => new Date(),
    prepareTrainerMissionOrders = async () => {},
    isTrainerAutomationEligible = async () => true,
    deliverTrainerMissionOrder,
    quarantineTrainerMissionDeliveries = async () => {},
  } = deps;

  let smtpTransporter = null;
  let smtpTransporterCacheKey = '';
  let outboundMailProcessingPromise = null;

  function getSmtpConfig() {
    const host = asTrimmedString(process.env.SMTP_HOST);
    const port = parseIntegerEnv(process.env.SMTP_PORT, 587);
    const user = asTrimmedString(process.env.SMTP_USER);
    const pass = typeof process.env.SMTP_PASS === 'string' ? process.env.SMTP_PASS : '';
    const fromEmail = normalizeLogin(process.env.SMTP_FROM_EMAIL);
    const fromName = asTrimmedString(process.env.SMTP_FROM_NAME) || 'SIMGHEF';
    const secure = parseBooleanEnv(process.env.SMTP_SECURE, port === 465);
    const requireTls = parseBooleanEnv(process.env.SMTP_REQUIRE_TLS, false);
    const tlsRejectUnauthorized = parseBooleanEnv(process.env.SMTP_TLS_REJECT_UNAUTHORIZED, true);
    const configured = Boolean(host && port > 0 && fromEmail);

    return {
      configured,
      host,
      port,
      secure,
      user,
      pass,
      fromEmail,
      fromName,
      requireTls,
      tlsRejectUnauthorized,
    };
  }

  function getMailProcessingSettings() {
    return {
      intervalMs: parseIntegerEnv(process.env.MAIL_JOB_PROCESS_INTERVAL_MS, defaultMailProcessIntervalMs),
      batchSize: parseIntegerEnv(process.env.MAIL_JOB_BATCH_SIZE, defaultMailProcessBatchSize),
      processingLeaseMs: Math.max(60_000, parseIntegerEnv(process.env.MAIL_JOB_PROCESSING_LEASE_MS, 15 * 60_000)),
    };
  }

  function getMailRetrySettings() {
    const maxAttempts = Math.max(1, parseIntegerEnv(process.env.MAIL_JOB_MAX_ATTEMPTS, 3));
    const defaultDelaysMs = [60_000, 300_000, 1_800_000];
    const configuredDelays = String(process.env.MAIL_JOB_RETRY_DELAYS_MS ?? '')
      .split(',')
      .map((value) => Number.parseInt(value.trim(), 10))
      .filter((value) => Number.isFinite(value) && value >= 0);

    return { maxAttempts, delaysMs: configuredDelays.length > 0 ? configuredDelays : defaultDelaysMs };
  }

  function isSmtpConfigured() {
    return getSmtpConfig().configured;
  }

  function buildMailFromHeader(config) {
    return config.fromName ? `"${config.fromName.replace(/"/g, '\\"')}" <${config.fromEmail}>` : config.fromEmail;
  }

  function getSmtpTransporter() {
    const config = getSmtpConfig();

    if (!config.configured) {
      return null;
    }

    const cacheKey = JSON.stringify({
      host: config.host,
      port: config.port,
      secure: config.secure,
      user: config.user,
      pass: config.pass,
      fromEmail: config.fromEmail,
      fromName: config.fromName,
      requireTls: config.requireTls,
      tlsRejectUnauthorized: config.tlsRejectUnauthorized,
    });

    if (smtpTransporter && smtpTransporterCacheKey === cacheKey) {
      return smtpTransporter;
    }

    smtpTransporter = smtpTransportFactory({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: config.user ? { user: config.user, pass: config.pass } : undefined,
      requireTLS: config.requireTls,
      tls: {
        rejectUnauthorized: config.tlsRejectUnauthorized,
      },
    });
    smtpTransporterCacheKey = cacheKey;

    return smtpTransporter;
  }

  async function queueOutboundMailJob(queryable, input) {
    const idempotencyKey = asTrimmedString(input.idempotencyKey) || null;
    const values = [
      crypto.randomUUID(), input.jobKind, input.recipientEmail, input.recipientName || null,
      input.subject, input.bodyText, input.relatedUserId || null, input.relatedProgramId || null,
      input.relatedSessionId || null, input.status || 'queued', input.errorMessage || null,
      JSON.stringify(input.metadata && typeof input.metadata === 'object' ? input.metadata : {}), idempotencyKey,
    ];
    const result = await queryable.query(
      idempotencyKey ? `
        insert into outbound_mail_jobs (
          id, job_kind, recipient_email, recipient_name, subject, body_text,
          related_user_id, related_program_id, related_session_id, status,
          error_message, metadata, idempotency_key
        ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13)
        on conflict (idempotency_key) where idempotency_key is not null do nothing
        returning *
      ` : `
        insert into outbound_mail_jobs (
          id,
          job_kind,
          recipient_email,
          recipient_name,
          subject,
          body_text,
          related_user_id,
          related_program_id,
          related_session_id,
          status,
          error_message,
          metadata, idempotency_key
        )
        values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13)
        returning *
      `,
      values
    );

    if (result.rowCount > 0) {
      return normalizeMailJobRow(result.rows[0]);
    }

    // A second statement also covers a concurrent conflict: PostgreSQL's INSERT
    // may wait for the other transaction after this statement snapshot was taken.
    const existing = await queryable.query(
      'select * from outbound_mail_jobs where idempotency_key = $1 limit 1',
      [idempotencyKey]
    );
    return existing.rowCount > 0 ? normalizeMailJobRow(existing.rows[0]) : null;
  }

  async function updateOutboundMailJobStatus(queryable, jobId, status, errorMessage = null) {
    const result = await queryable.query(
      `
        update outbound_mail_jobs
        set
          status = $2,
          error_message = $3
        where id = $1
        returning *
      `,
      [jobId, status, errorMessage]
    );

    return result.rowCount > 0 ? normalizeMailJobRow(result.rows[0]) : null;
  }

  async function recordMailJobAttempt(queryable, job, outcome) {
    const attemptedAt = getNow();
    const attemptCount = (Number.isInteger(job.attemptCount) ? job.attemptCount : 0) + 1;
    const { maxAttempts, delaysMs } = getMailRetrySettings();
    const isSent = outcome.status === 'sent';
    const exhausted = !isSent && attemptCount >= maxAttempts;
    const delayMs = delaysMs[Math.min(attemptCount - 1, delaysMs.length - 1)] ?? 0;
    const nextAttemptAt = !isSent && !exhausted ? new Date(attemptedAt.getTime() + delayMs) : null;
    const status = isSent ? 'sent' : exhausted ? 'failed' : 'queued';
    const result = await queryable.query(
      `
        update outbound_mail_jobs
        set status = $2, error_message = $3, attempt_count = $4,
            last_attempt_at = $5, next_attempt_at = $6, processing_started_at = null
        where id = $1
        returning *
      `,
      [job.id, status, outcome.errorMessage || null, attemptCount, attemptedAt, nextAttemptAt]
    );
    return result.rowCount > 0 ? normalizeMailJobRow(result.rows[0]) : null;
  }

  async function reclaimExpiredMailJobLeases(queryable, processingLeaseMs) {
    const leaseDeadline = new Date(getNow().getTime() - processingLeaseMs);
    await queryable.query(
      `
        update outbound_mail_jobs
        set status = 'queued', processing_started_at = null, next_attempt_at = now()
        where status = 'processing'
          and processing_started_at <= $1
      `,
      [leaseDeadline]
    );
  }

  async function claimReadyOutboundMailJobs(queryable, batchSize) {
    const claimStartedAt = getNow();
    const result = await queryable.query(
      `
        with claimable_jobs as (
          select id
          from outbound_mail_jobs
          where status = 'queued'
            and (next_attempt_at is null or next_attempt_at <= now())
            and (coalesce(metadata->>'targetDate','')='' or metadata->>'targetDate' <= to_char(now() at time zone 'Europe/Paris','YYYY-MM-DD'))
          order by created_at asc
          for update skip locked
          limit $1
        )
        update outbound_mail_jobs jobs
        set status = 'processing', processing_started_at = $2, next_attempt_at = null
        from claimable_jobs
        where jobs.id = claimable_jobs.id
        returning jobs.*
      `,
      [batchSize, claimStartedAt]
    );
    return result.rows;
  }

  function isMailJobReadyToSend(job) {
    const targetDate = asTrimmedString(job?.metadata?.targetDate);
    const today = getCurrentDateInTimeZone();
    if (targetDate && targetDate > today) {
      return false;
    }

    if (targetDate && targetDate === today) {
      const sendAfterHour = Number.parseInt(String(job?.metadata?.sendAfterHour ?? ''), 10);
      if (Number.isFinite(sendAfterHour) && getCurrentHourInTimeZone() < sendAfterHour) {
        return false;
      }
    }

    return true;
  }

  async function syncDocumentDeliveryLogFromMailJob(queryable, job, status, note) {
    if (job?.jobKind !== 'document_delivery') {
      return null;
    }

    const documentId = asTrimmedString(job.metadata?.documentId);
    const stage = asTrimmedString(job.metadata?.stage);
    const programId = asTrimmedString(job.relatedProgramId);
    const sessionId = asTrimmedString(job.relatedSessionId);

    if (!documentId || !stage || !programId || !sessionId) {
      return null;
    }

    const timing = asTrimmedString(job.metadata?.timing) || undefined;
    const countResult = await queryable.query(
      `
        select count(*)::int as total
        from outbound_mail_jobs
        where job_kind = 'document_delivery'
          and related_program_id = $1
          and related_session_id = $2
          and coalesce(metadata->>'documentId', '') = $3
          and coalesce(metadata->>'stage', '') = $4
          and coalesce(metadata->>'timing', '') = $5
          and status = $6
      `,
      [programId, sessionId, documentId, stage, timing ?? '', status]
    );

    return upsertDocumentDeliveryLog(queryable, {
      programId,
      sessionId,
      documentId,
      stage,
      timing,
      channel: 'email',
      status,
      actorRole: 'system',
      note,
      recipientCount: countResult.rows[0]?.total ?? 1,
    });
  }

  async function syncSessionGeneratedDocumentFromMailJob(queryable, job, status, note) {
    const generatedDocumentId = asTrimmedString(job?.metadata?.generatedDocumentId);
    if (!generatedDocumentId) {
      return null;
    }

    const result = await queryable.query(
      `
        update session_generated_documents
        set
          status = $2,
          error_message = $3,
          sent_at = case when $2 = 'sent' then now() else sent_at end,
          metadata = coalesce(metadata, '{}'::jsonb) || $4::jsonb
        where id = $1
        returning *
      `,
      [generatedDocumentId, status, status === 'failed' ? note : null, JSON.stringify({ lastMailNote: note })]
    );

    return result.rowCount > 0 ? normalizeSessionGeneratedDocumentRow(result.rows[0]) : null;
  }

  async function loadUploadedAssetAttachment(queryable, assetId, fallbackFileName, fallbackMimeType) {
    const result = await queryable.query(
      `
        select file_name, mime_type, binary_data
        from uploaded_assets
        where id = $1
        limit 1
      `,
      [assetId]
    );

    if (result.rowCount === 0) {
      return null;
    }

    const asset = result.rows[0];
    return {
      filename: fallbackFileName || asset.file_name || 'document',
      content: asset.binary_data,
      contentType: fallbackMimeType || asset.mime_type || undefined,
    };
  }

  function getAttachmentFileNameFromUrl(url, fallbackFileName) {
    if (fallbackFileName) {
      return fallbackFileName;
    }

    try {
      const parsed = new URL(url);
      const candidate = parsed.pathname.split('/').pop();
      return candidate || 'document';
    } catch {
      return 'document';
    }
  }

  function extractUploadedAssetIdFromUrl(url) {
    const match = String(url ?? '').match(/\/api\/uploads\/([^/?#]+)/);
    return match ? match[1] : '';
  }

  async function fetchRemoteAttachment(url, fallbackFileName, fallbackMimeType) {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`document_attachment_fetch_failed:${response.status}`);
    }

    return {
      filename: getAttachmentFileNameFromUrl(url, fallbackFileName),
      content: Buffer.from(await response.arrayBuffer()),
      contentType: fallbackMimeType || response.headers.get('content-type') || undefined,
    };
  }

  async function resolveDocumentDeliveryMailAttachments(queryable, job) {
    if (job?.jobKind !== 'document_delivery') {
      return undefined;
    }

    let sourceAssetId = asTrimmedString(job.metadata?.sourceAssetId);
    let sourceFileUrl = asTrimmedString(job.metadata?.sourceFileUrl);
    let sourceFileName = asTrimmedString(job.metadata?.sourceFileName);
    let sourceFileMimeType = asTrimmedString(job.metadata?.sourceFileMimeType) || undefined;

    const uploadedAssetId = sourceAssetId || extractUploadedAssetIdFromUrl(sourceFileUrl);
    if (uploadedAssetId) {
      if (await hasTrainerOnlyAssetBinding(queryable,uploadedAssetId)) {
        throw new Error('trainer_resource_not_for_participants');
      }
      const attachment = await loadUploadedAssetAttachment(queryable, uploadedAssetId, sourceFileName, sourceFileMimeType);
      if (!attachment) {
        throw new Error('document_attachment_not_found');
      }
      return [attachment];
    }

    if (/^https?:\/\//.test(sourceFileUrl)) {
      return [await fetchRemoteAttachment(sourceFileUrl, sourceFileName, sourceFileMimeType)];
    }

    if (sourceFileUrl || sourceFileName) {
      throw new Error('document_attachment_unresolved');
    }

    return undefined;
  }

  async function resolveMailAttachments(queryable, job) {
    const generatedAssetId = asTrimmedString(job?.metadata?.generatedAssetId);
    if (generatedAssetId) {
      const attachment = await loadUploadedAssetAttachment(
        queryable,
        generatedAssetId,
        asTrimmedString(job.metadata?.generatedFileName),
        asTrimmedString(job.metadata?.generatedMimeType) || 'application/pdf'
      );
      if (!attachment) {
        throw new Error('generated_attachment_not_found');
      }
      return [attachment];
    }

    return resolveDocumentDeliveryMailAttachments(queryable, job);
  }

  async function processOutboundMailQueue() {
    if (!isMailWorkerEnabled()) return;
    if (outboundMailProcessingPromise) {
      return outboundMailProcessingPromise;
    }

    outboundMailProcessingPromise = (async () => {
      await prepareTrainerMissionOrders();
      const { batchSize, processingLeaseMs } = getMailProcessingSettings();
      await quarantineTrainerMissionDeliveries(new Date(getNow().getTime() - processingLeaseMs));
      if (!isSmtpConfigured()) {
        return;
      }

      const transporter = getSmtpTransporter();
      if (!transporter) {
        return;
      }

      await reclaimExpiredMailJobLeases(pool, processingLeaseMs);
      const rows = await claimReadyOutboundMailJobs(pool, batchSize);

      const smtpConfig = getSmtpConfig();

      for (const row of rows) {
        const job = normalizeMailJobRow(row);

        if (!isMailJobReadyToSend(job)) {
          await pool.query("update outbound_mail_jobs set status='queued',processing_started_at=null,next_attempt_at=now()+interval '15 minutes' where id=$1 and status='processing'", [job.id]);
          continue;
        }

        if (!(await isTrainerAutomationEligible(job))) {
          await updateOutboundMailJobStatus(pool, job.id, 'archived', null);
          continue;
        }

        const followUpPreparation = await prepareFollowUpCampaignMailJobForDelivery(pool, job);
        if (followUpPreparation?.action === 'skip') {
          continue;
        }
        if (followUpPreparation?.action === 'archive') {
          const archivedJob = await updateOutboundMailJobStatus(pool, job.id, 'archived', null);
          if (archivedJob) {
            void syncFollowUpCampaignMailJobStatus(pool, archivedJob, 'archived', followUpPreparation.note || '').catch(
              (syncError) => console.error('follow_up_campaign_mail_sync_error', syncError)
            );
          }
          continue;
        }

        try {
          if (job.metadata?.trainerMissionOrderId) {
            if (!deliverTrainerMissionOrder) throw new Error('trainer_mission_delivery_unavailable');
            await deliverTrainerMissionOrder(job, async (client) => {
              let attachments;
              try { attachments = await resolveMailAttachments(client, job); }
              catch (error) {
                throw Object.assign(new Error('Pièce jointe indisponible.', {cause:error}), {smtpDefinitelyNotSent:true});
              }
              return transporter.sendMail({
                messageId: '<trainer-mission-' + job.id + '@simghef.tortellini.ovh>',
                from: buildMailFromHeader(smtpConfig),
                to: { name: job.recipientName || undefined, address: job.recipientEmail },
                subject: job.subject,
                text: job.bodyText,
                attachments,
              });
            }, recordMailJobAttempt);
            continue;
          }
          const attachments = await resolveMailAttachments(pool, job);
          const replyTo = normalizeLogin(job.metadata?.replyTo);
          await transporter.sendMail({
            from: buildMailFromHeader(smtpConfig),
            to: {
              name: job.recipientName || undefined,
              address: job.recipientEmail,
            },
            replyTo: replyTo || undefined,
            subject: job.subject,
            text: job.bodyText,
            attachments,
          });

          const sentJob = await recordMailJobAttempt(pool, job, { status: 'sent' });
          if (!sentJob) {
            continue;
          }

          void (syncDocumentDeliveryLogFromMailJobOverride || syncDocumentDeliveryLogFromMailJob)(pool, sentJob, 'sent', 'Mail SMTP envoye automatiquement.').catch((syncError) =>
            console.error('document_delivery_mail_sync_error', syncError)
          );
          void (syncSessionGeneratedDocumentFromMailJobOverride || syncSessionGeneratedDocumentFromMailJob)(pool, sentJob, 'sent', 'Mail SMTP envoye automatiquement.').catch(
            (syncError) => console.error('generated_document_mail_sync_error', syncError)
          );
          void syncFollowUpCampaignMailJobStatus(pool, sentJob, 'sent', 'Mail SMTP envoye automatiquement.').catch(
            (syncError) => console.error('follow_up_campaign_mail_sync_error', syncError)
          );
          void appendActivityLog(pool, {
            actorRole: 'system',
            actorLabel: 'SMTP',
            actionKey: 'mail_job_sent',
            targetType: 'outbound_mail_job',
            targetId: sentJob.id,
            targetLabel: sentJob.subject,
            details: {
              jobKind: sentJob.jobKind,
              recipientEmail: sentJob.recipientEmail,
            },
          }).catch((activityError) => console.error('activity_log_error', activityError));
        } catch (error) {
          if (job.metadata?.trainerMissionOrderId) {
            console.error('trainer_mission_delivery_pending_verification', error);
            continue;
          }
          const errorMessage =
            typeof error?.message === 'string' && error.message.trim().length > 0
              ? error.message.trim()
              : 'smtp_send_failed';
          const failedJob = await recordMailJobAttempt(pool, job, { status: 'failed', errorMessage });
          if (!failedJob) {
            continue;
          }

          if (failedJob.status === 'failed') {
            void (syncDocumentDeliveryLogFromMailJobOverride || syncDocumentDeliveryLogFromMailJob)(pool, failedJob, 'failed', `Echec SMTP : ${errorMessage}`).catch(
              (syncError) => console.error('document_delivery_mail_sync_error', syncError)
            );
            void (syncSessionGeneratedDocumentFromMailJobOverride || syncSessionGeneratedDocumentFromMailJob)(pool, failedJob, 'failed', `Echec SMTP : ${errorMessage}`).catch(
              (syncError) => console.error('generated_document_mail_sync_error', syncError)
            );
            void syncFollowUpCampaignMailJobStatus(pool, failedJob, 'failed', `Echec SMTP : ${errorMessage}`).catch(
              (syncError) => console.error('follow_up_campaign_mail_sync_error', syncError)
            );
          }
          void appendActivityLog(pool, {
            actorRole: 'system',
            actorLabel: 'SMTP',
            actionKey: failedJob.status === 'failed' ? 'mail_job_failed' : 'mail_job_retry_scheduled',
            targetType: 'outbound_mail_job',
            targetId: failedJob.id,
            targetLabel: failedJob.subject,
            details: {
              jobKind: failedJob.jobKind,
              recipientEmail: failedJob.recipientEmail,
              errorMessage,
            },
          }).catch((activityError) => console.error('activity_log_error', activityError));
        }
      }
    })()
      .catch((mailError) => {
        console.error('outbound_mail_processing_error', mailError);
      })
      .finally(() => {
        outboundMailProcessingPromise = null;
      });

    return outboundMailProcessingPromise;
  }

  function triggerOutboundMailProcessing() {
    if (!isMailWorkerEnabled()) {
      return Promise.resolve();
    }

    return processOutboundMailQueue();
  }

  function startOutboundMailProcessingScheduler() {
    if (!isMailWorkerEnabled()) {
      return null;
    }

    const { intervalMs } = getMailProcessingSettings();
    triggerOutboundMailProcessing();
    const timer = setInterval(() => {
      triggerOutboundMailProcessing();
    }, intervalMs);
    timer.unref?.();
    return intervalMs;
  }

  return {
    getSmtpConfig,
    getMailProcessingSettings,
    getMailRetrySettings,
    isSmtpConfigured,
    buildMailFromHeader,
    getSmtpTransporter,
    queueOutboundMailJob,
    processOutboundMailQueue,
    triggerOutboundMailProcessing,
    startOutboundMailProcessingScheduler,
  };
}
