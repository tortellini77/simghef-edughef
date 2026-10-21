export default function registerOperationsRoutes(app, deps) {
  const {
    asyncRoute,
    pool,
    normalizeDocumentDeliveryLogRow,
    validateDocumentDeliveryLogPayload,
    upsertDocumentDeliveryLog,
    normalizeActivityActor,
    appendActivityLog,
    normalizeActivityLogRow,
    requireAdminSessionContext,
    loadSessionGeneratedDocuments,
    asTrimmedString,
    normalizeMailJobRow,
    normalizeLogin,
    queueOutboundMailJob,
    triggerOutboundMailProcessing,
    loadFollowUpCampaigns,
    queueFollowUpCampaignManualSend,
    postponeFollowUpCampaign,
    setFollowUpCampaignDisabled,
  } = deps;

  app.get(
    '/document-deliveries',
    asyncRoute(async (req, res) => {
      if (!(await requireAdminSessionContext(req, res))) {
        return;
      }
      const result = await pool.query(`
        select *
        from document_delivery_logs
        order by updated_at desc
      `);

      res.json({ ok: true, logs: result.rows.map(normalizeDocumentDeliveryLogRow) });
    })
  );

  app.post(
    '/document-deliveries',
    asyncRoute(async (req, res) => {
      if (!(await requireAdminSessionContext(req, res))) {
        return;
      }
      const validationError = validateDocumentDeliveryLogPayload(req.body);

      if (validationError) {
        res.status(400).json({ ok: false, error: validationError });
        return;
      }

      const log = await upsertDocumentDeliveryLog(pool, req.body);

      const actor = normalizeActivityActor(
        req.body?.actor,
        req.body.actorRole === 'user' ? 'user' : 'admin',
        'Journal documentaire'
      );
      void appendActivityLog(pool, {
        actorRole: actor.role,
        actorLabel: actor.label,
        actionKey: 'document_delivery_updated',
        targetType: 'document_delivery',
        targetId: log.id,
        targetLabel: req.body.documentId.trim(),
        details: {
          channel: req.body.channel.trim(),
          status: req.body.status.trim(),
          stage: req.body.stage.trim(),
        },
      }).catch((activityError) => console.error('activity_log_error', activityError));

      res.status(201).json({ ok: true, log });
    })
  );

  app.get(
    '/admin/activity-logs',
    asyncRoute(async (req, res) => {
      if (!(await requireAdminSessionContext(req, res))) {
        return;
      }
      const requestedLimit = Number.parseInt(String(req.query.limit ?? '80'), 10);
      const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 300) : 80;

      const result = await pool.query(
        `
          select *
          from activity_logs
          order by occurred_at desc
          limit $1
        `,
        [limit]
      );

      res.json({ ok: true, logs: result.rows.map(normalizeActivityLogRow) });
    })
  );

  app.get(
    '/admin/session-generated-documents',
    asyncRoute(async (req, res) => {
      const adminContext = await requireAdminSessionContext(req, res);
      if (!adminContext) {
        return;
      }

      const documents = await loadSessionGeneratedDocuments(pool, asTrimmedString(req.query.sessionId));
      res.json({ ok: true, documents });
    })
  );

  app.get(
    '/admin/mail-jobs',
    asyncRoute(async (req, res) => {
      if (!(await requireAdminSessionContext(req, res))) {
        return;
      }
      const requestedLimit = Number.parseInt(String(req.query.limit ?? '40'), 10);
      const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 200) : 40;

      await pool.query(
        `
          delete from outbound_mail_jobs jobs
          where jobs.job_kind = 'document_delivery'
            and jobs.status in ('queued', 'previewed')
            and coalesce(jobs.metadata->>'registrationId', '') <> ''
            and not exists (
              select 1
              from registrations registrations
              where registrations.id = jobs.metadata->>'registrationId'
            )
        `
      );

      const result = await pool.query(
        `
          select *
          from outbound_mail_jobs
          order by updated_at desc
          limit $1
        `,
        [limit]
      );

      res.json({ ok: true, jobs: result.rows.map(normalizeMailJobRow) });
    })
  );

  app.post(
    '/admin/mail-jobs',
    asyncRoute(async (req, res) => {
      if (!(await requireAdminSessionContext(req, res))) {
        return;
      }
      const jobKind =
        req.body?.jobKind === 'password_reset' || req.body?.jobKind === 'manual'
          ? req.body.jobKind
          : 'document_delivery';
      const recipients = Array.isArray(req.body?.recipients) ? req.body.recipients : [];
      const normalizedRecipients = recipients
        .map((recipient) => ({
          email: normalizeLogin(recipient?.email),
          name: asTrimmedString(recipient?.name) || null,
        }))
        .filter((recipient) => recipient.email);
      const subject = asTrimmedString(req.body?.subject);
      const bodyText = typeof req.body?.bodyText === 'string' ? req.body.bodyText.trim() : '';

      if (normalizedRecipients.length === 0 || !subject || !bodyText) {
        res.status(400).json({
          ok: false,
          error: 'invalid_mail_job_payload',
          message: 'Merci de renseigner au moins un destinataire, un objet et un contenu de mail.',
        });
        return;
      }

      const seenEmails = new Set();
      const deduplicatedRecipients = normalizedRecipients.filter((recipient) => {
        if (seenEmails.has(recipient.email)) {
          return false;
        }
        seenEmails.add(recipient.email);
        return true;
      });

      const queuedJobs = [];
      for (const recipient of deduplicatedRecipients) {
        const queuedJob = await queueOutboundMailJob(pool, {
          jobKind,
          recipientEmail: recipient.email,
          recipientName: recipient.name,
          subject,
          bodyText,
          relatedUserId: asTrimmedString(req.body?.relatedUserId) || null,
          relatedProgramId: asTrimmedString(req.body?.relatedProgramId) || null,
          relatedSessionId: asTrimmedString(req.body?.relatedSessionId) || null,
          status: 'queued',
          metadata: req.body?.metadata && typeof req.body.metadata === 'object' ? req.body.metadata : {},
        });

        queuedJobs.push(queuedJob);
      }

      const actor = normalizeActivityActor(req.body?.actor, 'admin', 'Back-office');
      void appendActivityLog(pool, {
        actorRole: actor.role,
        actorLabel: actor.label,
        actionKey: 'mail_job_queued',
        targetType: 'outbound_mail_job',
        targetId: queuedJobs[0]?.id || '',
        targetLabel: subject,
        details: {
          jobKind,
          recipientCount: queuedJobs.length,
          relatedProgramId: asTrimmedString(req.body?.relatedProgramId) || undefined,
          relatedSessionId: asTrimmedString(req.body?.relatedSessionId) || undefined,
        },
      }).catch((activityError) => console.error('activity_log_error', activityError));

      triggerOutboundMailProcessing();

      res.status(201).json({
        ok: true,
        jobs: queuedJobs,
        message: `${queuedJobs.length} mail(s) ajouté(s) à la file serveur.`,
      });
    })
  );

  app.get(
    '/admin/follow-up-campaigns',
    asyncRoute(async (req, res) => {
      const adminContext = await requireAdminSessionContext(req, res);
      if (!adminContext) {
        return;
      }

      const campaigns = await loadFollowUpCampaigns(pool, {
        sessionId: asTrimmedString(req.query.sessionId),
      });

      res.json({ ok: true, campaigns });
    })
  );

  app.post(
    '/admin/follow-up-campaigns/:campaignId/send-now',
    asyncRoute(async (req, res) => {
      const adminContext = await requireAdminSessionContext(req, res);
      if (!adminContext) {
        return;
      }

      const actor = normalizeActivityActor(
        req.body?.actor,
        adminContext.session.role,
        adminContext.session.username || 'Back-office'
      );
      const result = await queueFollowUpCampaignManualSend(pool, asTrimmedString(req.params.campaignId), 'initial', actor);
      triggerOutboundMailProcessing();

      res.json({
        ok: true,
        campaign: result.campaign,
        message: 'Questionnaire J+90 ajouté à la file d’envoi immédiate.',
      });
    })
  );

  app.post(
    '/admin/follow-up-campaigns/:campaignId/remind-now',
    asyncRoute(async (req, res) => {
      const adminContext = await requireAdminSessionContext(req, res);
      if (!adminContext) {
        return;
      }

      const actor = normalizeActivityActor(
        req.body?.actor,
        adminContext.session.role,
        adminContext.session.username || 'Back-office'
      );
      const result = await queueFollowUpCampaignManualSend(pool, asTrimmedString(req.params.campaignId), 'reminder', actor);
      triggerOutboundMailProcessing();

      res.json({
        ok: true,
        campaign: result.campaign,
        message: 'Relance J+90 ajoutée à la file d’envoi immédiate.',
      });
    })
  );

  app.post(
    '/admin/follow-up-campaigns/:campaignId/postpone',
    asyncRoute(async (req, res) => {
      const adminContext = await requireAdminSessionContext(req, res);
      if (!adminContext) {
        return;
      }

      const days = Number.parseInt(String(req.body?.days ?? '7'), 10);
      const actor = normalizeActivityActor(
        req.body?.actor,
        adminContext.session.role,
        adminContext.session.username || 'Back-office'
      );
      const campaign = await postponeFollowUpCampaign(
        pool,
        asTrimmedString(req.params.campaignId),
        Number.isFinite(days) ? Math.max(1, Math.min(days, 90)) : 7,
        actor
      );

      res.json({
        ok: true,
        campaign,
        message: 'Campagne J+90 reportée et reprogrammée.',
      });
    })
  );

  app.post(
    '/admin/follow-up-campaigns/:campaignId/disable',
    asyncRoute(async (req, res) => {
      const adminContext = await requireAdminSessionContext(req, res);
      if (!adminContext) {
        return;
      }

      const disabled = req.body?.disabled !== false;
      const actor = normalizeActivityActor(
        req.body?.actor,
        adminContext.session.role,
        adminContext.session.username || 'Back-office'
      );
      const campaign = await setFollowUpCampaignDisabled(
        pool,
        asTrimmedString(req.params.campaignId),
        disabled,
        actor,
        asTrimmedString(req.body?.reason)
      );

      res.json({
        ok: true,
        campaign,
        message: disabled ? 'Campagne J+90 désactivée.' : 'Campagne J+90 réactivée.',
      });
    })
  );
}
