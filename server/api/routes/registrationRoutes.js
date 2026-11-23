import { prepareRegistration, canRequestCancellation } from '../registrationPolicy.js';

export default function registerRegistrationRoutes(app, deps) {
  const {
    asyncRoute,
    pool,
    normalizeRegistrationRow,
    validateRegistrationPayload,
    findDuplicateRegistration,
    adjustSessionSeats,
    getReservedSeatCount,
    insertRegistration,
    normalizeActivityActor,
    queueRegistrationStatusMailJob,
    getRequestPublicBaseUrl,
    queueRegistrationLifecycleMailJobs,
    appendActivityLog,
    queueOutboundMailJob,
    triggerOutboundMailProcessing,
    resolveAdministrativeNotificationRecipients,
    buildRegistrationCancellationRequestMail,
    buildRegistrationManagerApprovalMail,
    buildRegistrationAdministrativeNotificationMail,
    complaintRecipientEmail,
    buildPublicRegistrationApprovalUrl,
    readPublicRegistrationApprovalToken,
    requireAdminSessionContext,
    resolveUserSessionFromRequest,
    resolveAdminSessionFromRequest,
  } = deps;

  function normalizeParticipantCancellationStatus(value) {
    return value === 'requested' || value === 'approved' || value === 'refused' ? value : null;
  }

  function normalizeParticipantIndex(value) {
    return Number.isInteger(value) && value >= 0 ? value : null;
  }

  function normalizeParticipantIndexes(value) {
    if (!Array.isArray(value)) {
      return [];
    }

    return Array.from(
      new Set(
        value
          .map((item) => normalizeParticipantIndex(item))
          .filter((item) => item !== null)
      )
    ).sort((left, right) => left - right);
  }

  function getParticipantLabel(participant) {
    return `${participant?.firstName ?? ''} ${participant?.lastName ?? ''}`.trim() || participant?.email || 'participant';
  }

  function buildRegistrationCancellationAggregate(participants) {
    const normalizedParticipants = Array.isArray(participants) ? participants : [];
    const requestedParticipants = normalizedParticipants.filter(
      (participant) => normalizeParticipantCancellationStatus(participant?.cancellationStatus) === 'requested'
    );
    const refusedParticipants = normalizedParticipants.filter(
      (participant) => normalizeParticipantCancellationStatus(participant?.cancellationStatus) === 'refused'
    );
    const allApproved =
      normalizedParticipants.length > 0 &&
      normalizedParticipants.every(
        (participant) => normalizeParticipantCancellationStatus(participant?.cancellationStatus) === 'approved'
      );

    if (allApproved) {
      const latestRequestedAt = normalizedParticipants
        .map((participant) => participant?.cancellationRequestedAt)
        .filter((value) => typeof value === 'string' && value.trim())
        .sort()
        .at(-1);
      return {
        cancellationStatus: 'approved',
        cancellationRequestedAt: latestRequestedAt ?? null,
        cancellationReason: null,
      };
    }

    if (requestedParticipants.length > 0) {
      const latestRequestedAt = requestedParticipants
        .map((participant) => participant?.cancellationRequestedAt)
        .filter((value) => typeof value === 'string' && value.trim())
        .sort()
        .at(-1);
      const latestReason = requestedParticipants
        .map((participant) => participant?.cancellationReason)
        .filter((value) => typeof value === 'string' && value.trim())
        .at(-1);
      return {
        cancellationStatus: 'requested',
        cancellationRequestedAt: latestRequestedAt ?? null,
        cancellationReason: latestReason ?? null,
      };
    }

    if (refusedParticipants.length > 0) {
      const latestRequestedAt = refusedParticipants
        .map((participant) => participant?.cancellationRequestedAt)
        .filter((value) => typeof value === 'string' && value.trim())
        .sort()
        .at(-1);
      return {
        cancellationStatus: 'refused',
        cancellationRequestedAt: latestRequestedAt ?? null,
        cancellationReason: null,
      };
    }

    return {
      cancellationStatus: null,
      cancellationRequestedAt: null,
      cancellationReason: null,
    };
  }

  async function loadRegistrationMailContext(queryable, registration) {
    const result = await queryable.query(
      `
        select
          programs.title as program_title,
          sessions.date as session_date,
          sessions.site as session_site,
          sessions.room as session_room
        from training_programs programs
        left join training_sessions sessions on sessions.id = $2
        where programs.id = $1
        limit 1
      `,
      [registration.programId, registration.sessionId]
    );

    return {
      programTitle: result.rows[0]?.program_title ?? registration.programId,
      sessionDate: result.rows[0]?.session_date ?? '',
      sessionSite: result.rows[0]?.session_site ?? '',
      sessionRoom: result.rows[0]?.session_room ?? '',
    };
  }

  function normalizeEmailForComparison(value) {
    return typeof value === 'string' ? value.trim().toLowerCase() : '';
  }

  function createRouteError(statusCode, errorCode, userMessage) {
    return {
      statusCode,
      errorCode,
      message: errorCode,
      userMessage,
    };
  }

  function buildManagerApprovalExpiry(sessionDate) {
    const rawDate = typeof sessionDate === 'string' ? sessionDate.trim() : '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
      const baseDate = new Date(`${rawDate}T12:00:00Z`);
      if (!Number.isNaN(baseDate.getTime())) {
        baseDate.setUTCDate(baseDate.getUTCDate() + 30);
        return baseDate.toISOString();
      }
    }

    const fallback = new Date();
    fallback.setUTCDate(fallback.getUTCDate() + 180);
    return fallback.toISOString();
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  async function queueManagerApprovalMailJob(queryable, registration, publicBaseUrl) {
    if (registration.workflowStatus !== 'pending_manager_approval' || !registration.managerEmail) {
      return null;
    }

    const mailContext = await loadRegistrationMailContext(queryable, registration);
    const participantLabels = (Array.isArray(registration.participants) ? registration.participants : [])
      .filter((participant) => normalizeParticipantCancellationStatus(participant?.cancellationStatus) !== 'approved')
      .map((participant) => getParticipantLabel(participant));

    const approvalLink = buildPublicRegistrationApprovalUrl(
      {
        registrationId: registration.id,
        managerEmail: registration.managerEmail,
        managerName: registration.managerName,
        expiresAt: buildManagerApprovalExpiry(mailContext.sessionDate),
      },
      publicBaseUrl
    );

    const mail = buildRegistrationManagerApprovalMail({
      ...mailContext,
      requesterName: registration.requesterName,
      requesterEmail: registration.requesterEmail,
      requesterPhone: registration.requesterPhone,
      managerName: registration.managerName,
      participantLabels,
      approvalLink,
      adminLink: publicBaseUrl ? `${publicBaseUrl}/admin/inscriptions` : '/admin/inscriptions',
    });

    const queuedJob = await queueOutboundMailJob(queryable, {
      jobKind: 'manual',
      recipientEmail: registration.managerEmail,
      recipientName: registration.managerName || null,
      subject: mail.subject,
      bodyText: mail.bodyText,
      relatedProgramId: registration.programId,
      relatedSessionId: registration.sessionId,
      status: 'queued',
      idempotencyKey: `registration_manager_approval:${registration.id}:${registration.managerEmail}`,
      metadata: {
        kind: 'registration_manager_approval_request',
        registrationId: registration.id,
        workflowStatus: registration.workflowStatus,
        approvalLink,
        replyTo: registration.requesterEmail || null,
      },
    });

    await appendActivityLog(queryable, {
      actorRole: 'system',
      actorLabel: 'Serveur mail',
      actionKey: 'mail_job_queued',
      targetType: 'outbound_mail_job',
      targetId: queuedJob.id,
      targetLabel: registration.managerEmail,
      details: {
        jobKind: queuedJob.jobKind,
        status: queuedJob.status,
        kind: 'registration_manager_approval_request',
        registrationId: registration.id,
      },
    }).catch((activityError) => console.error('activity_log_error', activityError));

    if (queryable === pool) triggerOutboundMailProcessing();

    return queuedJob;
  }

  async function queueMedicalHeadsNotificationMailJobs(queryable, registration) {
    if (registration.profile?.organization !== 'ghef' || registration.profile?.discipline !== 'medical') {
      return [];
    }

    const recipients = Array.from(
      new Set([registration.serviceHeadEmail, registration.poleHeadEmail].map(normalizeEmailForComparison).filter(Boolean))
    );
    if (recipients.length === 0) {
      return [];
    }

    const mailContext = await loadRegistrationMailContext(queryable, registration);
    const participantLabels = (Array.isArray(registration.participants) ? registration.participants : [])
      .filter((participant) => normalizeParticipantCancellationStatus(participant?.cancellationStatus) !== 'approved')
      .map((participant) => getParticipantLabel(participant));
    const bodyText = [
      "Une demande d'inscription SIMGHEF a été déposée par un médecin GHEF.",
      '',
      `Formation : ${mailContext.programTitle}`,
      `Session : ${mailContext.sessionDate || 'Date à préciser'}${mailContext.sessionSite ? ` · ${mailContext.sessionSite}` : ''}${mailContext.sessionRoom ? ` · ${mailContext.sessionRoom}` : ''}`,
      `Demandeur : ${registration.requesterName || registration.requesterEmail}`,
      `E-mail du demandeur : ${registration.requesterEmail}`,
      `Participant concerné : ${participantLabels.join(', ') || registration.requesterName || 'Non renseigné'}`,
      '',
      'Ce message vous informe de la demande d’inscription enregistrée par le médecin.',
    ].join('\n');

    const jobs = await Promise.all(recipients.map((recipientEmail) => queueOutboundMailJob(queryable, {
      jobKind: 'manual',
      recipientEmail,
      subject: `[SIMGHEF] Demande d’inscription médicale - ${mailContext.programTitle}`,
      bodyText,
      relatedProgramId: registration.programId,
      relatedSessionId: registration.sessionId,
      status: 'queued',
      idempotencyKey: `registration_medical_heads:${registration.id}:${recipientEmail}`,
      metadata: { kind: 'registration_medical_head_notification', registrationId: registration.id },
    })));

    if (jobs.length > 0 && queryable === pool) triggerOutboundMailProcessing();
    return jobs;
  }

  async function queueAdministrativeRegistrationNotification(
    queryable,
    registration,
    publicBaseUrl,
    eventKind = 'submitted'
  ) {
    const recipients = await resolveAdministrativeNotificationRecipients(queryable, complaintRecipientEmail);
    if (recipients.length === 0) {
      return [];
    }

    const mailContext = await loadRegistrationMailContext(queryable, registration);
    const participantLabels = (Array.isArray(registration.participants) ? registration.participants : [])
      .filter((participant) => normalizeParticipantCancellationStatus(participant?.cancellationStatus) !== 'approved')
      .map((participant) => getParticipantLabel(participant));
    const workflowStatusLabel =
      registration.workflowStatus === 'confirmed'
        ? 'Confirmée'
        : registration.workflowStatus === 'pending_manager_approval'
          ? 'En attente du cadre'
          : registration.workflowStatus === 'pending_head_validation'
            ? 'À valider par le chef de service/pôle'
            : 'Enregistrée';

    const mail = buildRegistrationAdministrativeNotificationMail({
      eventKind,
      ...mailContext,
      requesterName: registration.requesterName,
      requesterEmail: registration.requesterEmail,
      requesterPhone: registration.requesterPhone,
      managerName: registration.managerName,
      managerEmail: registration.managerEmail,
      participantLabels,
      workflowStatusLabel,
      adminLink: publicBaseUrl ? `${publicBaseUrl}/admin/inscriptions` : '/admin/inscriptions',
    });

    const queuedJobs = await Promise.all(
      recipients.map((recipient) =>
        queueOutboundMailJob(queryable, {
          jobKind: 'manual',
          recipientEmail: recipient.email,
          recipientName: recipient.name,
          subject: mail.subject,
          bodyText: mail.bodyText,
          relatedProgramId: registration.programId,
          relatedSessionId: registration.sessionId,
          idempotencyKey: `registration_admin_notification:${registration.id}:${eventKind}:${recipient.email}`,
          metadata: {
            kind:
              eventKind === 'confirmed'
                ? 'registration_admin_notified_confirmation'
                : 'registration_admin_notified_submission',
            registrationId: registration.id,
            workflowStatus: registration.workflowStatus,
            replyTo: registration.requesterEmail || null,
          },
        })
      )
    );

    if (queuedJobs.length > 0) {
      await appendActivityLog(queryable, {
        actorRole: 'system',
        actorLabel: 'Serveur mail',
        actionKey: 'mail_job_queued',
        targetType: 'outbound_mail_job',
        targetId: queuedJobs[0].id,
        targetLabel: registration.requesterName || registration.requesterEmail || registration.id,
        details: {
          jobKind: 'manual',
          recipientCount: queuedJobs.length,
          kind:
            eventKind === 'confirmed'
              ? 'registration_admin_notified_confirmation'
              : 'registration_admin_notified_submission',
          registrationId: registration.id,
        },
      }).catch((activityError) => console.error('activity_log_error', activityError));
      if (queryable === pool) triggerOutboundMailProcessing();
    }

    return queuedJobs;
  }

  async function resolvePublicManagerApprovalContext(queryable, token) {
    const tokenPayload = readPublicRegistrationApprovalToken(token);
    if (!tokenPayload) {
      return null;
    }

    const registrationResult = await queryable.query(
      `
        select *
        from registrations
        where id = $1
        limit 1
      `,
      [tokenPayload.registrationId]
    );

    if (registrationResult.rowCount === 0) {
      return null;
    }

    const registration = normalizeRegistrationRow(registrationResult.rows[0]);
    if (normalizeEmailForComparison(registration.managerEmail) !== tokenPayload.managerEmail) {
      return null;
    }

    const mailContext = await loadRegistrationMailContext(queryable, registration);
    const participantLabels = (Array.isArray(registration.participants) ? registration.participants : [])
      .filter((participant) => normalizeParticipantCancellationStatus(participant?.cancellationStatus) !== 'approved')
      .map((participant) => getParticipantLabel(participant));

    return {
      tokenPayload,
      registration,
      mailContext,
      participantLabels,
    };
  }

  async function confirmRegistrationParticipants(client, registrationId, requestedParticipantIndexes = []) {
    const registrationResult = await client.query(
      `
        select *
        from registrations
        where id = $1
        for update
      `,
      [registrationId]
    );

    if (registrationResult.rowCount === 0) {
      throw createRouteError(404, 'registration_not_found', 'Demande introuvable.');
    }

    const registration = normalizeRegistrationRow(registrationResult.rows[0]);
    const participants = Array.isArray(registration.participants) ? [...registration.participants] : [];
    const activeParticipantIndexes = participants
      .map((participant, index) =>
        normalizeParticipantCancellationStatus(participant?.cancellationStatus) === 'approved' ? null : index
      )
      .filter((index) => index !== null);

    const participantIndexesToConfirm =
      requestedParticipantIndexes.length > 0
        ? requestedParticipantIndexes.filter((index) => activeParticipantIndexes.includes(index))
        : activeParticipantIndexes;

    if (participantIndexesToConfirm.length === 0) {
      throw createRouteError(
        400,
        'participant_selection_empty',
        "Aucun participant en attente n'a été sélectionné pour confirmation."
      );
    }

    const selectedParticipantLabels = participantIndexesToConfirm.map((index) => getParticipantLabel(participants[index]));

    if (
      registration.workflowStatus !== 'confirmed' &&
      participantIndexesToConfirm.length === activeParticipantIndexes.length
    ) {
      await adjustSessionSeats(client, registration.sessionId, registration.profile, -getReservedSeatCount(registration));
    }

    let confirmedRegistration;

    if (participantIndexesToConfirm.length === activeParticipantIndexes.length) {
      const updateResult = await client.query(
        `
          update registrations
          set workflow_status = 'confirmed'
          where id = $1
          returning *
        `,
        [registrationId]
      );

      confirmedRegistration = normalizeRegistrationRow(updateResult.rows[0]);
    } else {
      const selectedParticipants = participants.filter((_participant, index) =>
        participantIndexesToConfirm.includes(index)
      );
      const remainingParticipants = participants.filter(
        (_participant, index) => !participantIndexesToConfirm.includes(index)
      );

      if (registration.workflowStatus !== 'confirmed') {
        await adjustSessionSeats(client, registration.sessionId, registration.profile, -selectedParticipants.length);
      }

      const pendingAggregate = buildRegistrationCancellationAggregate(remainingParticipants);
      await client.query(
        `
          update registrations
          set
            participants = $2::jsonb,
            cancellation_status = $3,
            cancellation_requested_at = $4,
            cancellation_reason = $5
          where id = $1
        `,
        [
          registration.id,
          JSON.stringify(remainingParticipants),
          pendingAggregate.cancellationStatus,
          pendingAggregate.cancellationRequestedAt,
          pendingAggregate.cancellationReason,
        ]
      );

      confirmedRegistration = await insertRegistration(client, {
        ...registration,
        id: `registration-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
        participants: selectedParticipants,
        workflowStatus: 'confirmed',
        cancellationStatus: null,
        cancellationRequestedAt: null,
        cancellationReason: null,
      });
    }

    return {
      originalRegistration: registration,
      confirmedRegistration,
      activeParticipantIndexes,
      participantIndexesToConfirm,
      selectedParticipantLabels,
    };
  }

  function renderPublicManagerApprovalPage(res, input) {
    const statusBadgeClass =
      input.status === 'confirmed'
        ? 'background:#e8fff4;color:#0f7a43;border-color:#b8f3cf;'
        : input.status === 'invalid'
          ? 'background:#fff1f2;color:#be123c;border-color:#fecdd3;'
          : 'background:#eff6ff;color:#1d4ed8;border-color:#bfdbfe;';
    const confirmationButton = input.status === 'pending'
      ? `
        <button id="confirm-button" type="button" class="primary-button">
          Confirmer l'inscription
        </button>
      `
      : '';
    const participantItems = input.participantLabels
      .map((label) => `<li>${escapeHtml(label)}</li>`)
      .join('');
    const script = input.status === 'pending'
      ? `
        <script>
          const button = document.getElementById('confirm-button');
          const feedback = document.getElementById('feedback');
          const badge = document.getElementById('status-badge');
          if (button) {
            button.addEventListener('click', async () => {
              button.disabled = true;
              button.textContent = 'Confirmation en cours...';
              feedback.hidden = true;
              try {
                const response = await fetch(window.location.pathname, {
                  method: 'POST',
                  headers: { Accept: 'application/json' },
                });
                const payload = await response.json().catch(() => null);
                if (!response.ok || !payload || payload.ok !== true) {
                  throw new Error(payload && payload.message ? payload.message : 'La demande n a pas pu être confirmée.');
                }
                badge.textContent = payload.alreadyConfirmed ? 'Déjà confirmée' : 'Confirmée';
                badge.setAttribute('style', 'background:#e8fff4;color:#0f7a43;border-color:#b8f3cf;');
                feedback.hidden = false;
                feedback.className = 'feedback feedback-success';
                feedback.textContent = payload.message;
                button.remove();
              } catch (error) {
                feedback.hidden = false;
                feedback.className = 'feedback feedback-error';
                feedback.textContent = error instanceof Error ? error.message : 'La confirmation a échoué.';
                button.disabled = false;
                button.textContent = 'Confirmer l\\'inscription';
              }
            });
          }
        </script>
      `
      : '';

    res
      .status(input.httpStatusCode ?? 200)
      .type('html')
      .send(`<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(input.pageTitle)}</title>
    <style>
      :root { color-scheme: light dark; }
      body {
        margin: 0;
        font-family: Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        background:
          radial-gradient(circle at top right, rgba(59,130,246,0.12), transparent 28%),
          linear-gradient(180deg, #eef4ff 0%, #f8fafc 42%, #eef2ff 100%);
        color: #0f172a;
      }
      .shell {
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 24px;
      }
      .card {
        width: 100%;
        max-width: 760px;
        background: rgba(255,255,255,0.96);
        border: 1px solid rgba(148,163,184,0.28);
        border-radius: 28px;
        box-shadow: 0 28px 80px rgba(15,23,42,0.14);
        padding: 32px;
      }
      .eyebrow {
        font-size: 12px;
        letter-spacing: .22em;
        text-transform: uppercase;
        font-weight: 700;
        color: #2563eb;
      }
      h1 {
        margin: 16px 0 10px;
        font-size: clamp(28px, 4vw, 38px);
        line-height: 1.1;
      }
      .lead, .meta, li, .footer-link {
        color: #334155;
        line-height: 1.7;
      }
      .badge {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        margin-top: 8px;
        padding: 10px 16px;
        border-radius: 999px;
        border: 1px solid transparent;
        font-size: 14px;
        font-weight: 700;
      }
      .panel {
        margin-top: 24px;
        border-radius: 20px;
        border: 1px solid rgba(148,163,184,0.24);
        background: #f8fafc;
        padding: 22px;
      }
      .panel h2 {
        margin: 0 0 12px;
        font-size: 18px;
      }
      ul {
        margin: 12px 0 0 20px;
        padding: 0;
      }
      .actions {
        margin-top: 28px;
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
      }
      .primary-button, .secondary-link {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-height: 48px;
        padding: 0 18px;
        border-radius: 14px;
        font-weight: 700;
        font-size: 15px;
        text-decoration: none;
      }
      .primary-button {
        border: none;
        background: linear-gradient(135deg, #2563eb, #0f4cc4);
        color: white;
        cursor: pointer;
      }
      .primary-button:disabled {
        opacity: .65;
        cursor: wait;
      }
      .secondary-link {
        border: 1px solid rgba(59,130,246,0.25);
        color: #1d4ed8;
        background: white;
      }
      .feedback {
        margin-top: 16px;
        padding: 14px 16px;
        border-radius: 14px;
        font-size: 14px;
        font-weight: 600;
      }
      .feedback-success {
        background: #e8fff4;
        color: #0f7a43;
        border: 1px solid #b8f3cf;
      }
      .feedback-error {
        background: #fff1f2;
        color: #be123c;
        border: 1px solid #fecdd3;
      }
      @media (prefers-color-scheme: dark) {
        body {
          background:
            radial-gradient(circle at top right, rgba(59,130,246,0.18), transparent 28%),
            linear-gradient(180deg, #0b1220 0%, #111827 42%, #101828 100%);
          color: #e2e8f0;
        }
        .card {
          background: rgba(15,23,42,0.94);
          border-color: rgba(148,163,184,0.18);
          box-shadow: 0 28px 80px rgba(2,6,23,0.4);
        }
        .lead, .meta, li, .footer-link {
          color: #cbd5e1;
        }
        .panel {
          background: rgba(15,23,42,0.86);
          border-color: rgba(148,163,184,0.16);
        }
        .secondary-link {
          background: rgba(15,23,42,0.84);
          border-color: rgba(96,165,250,0.3);
          color: #93c5fd;
        }
      }
    </style>
  </head>
  <body>
    <main class="shell">
      <section class="card">
        <div class="eyebrow">SIMGHEF</div>
        <div id="status-badge" class="badge" style="${statusBadgeClass}">${escapeHtml(input.statusLabel)}</div>
        <h1>${escapeHtml(input.heading)}</h1>
        <p class="lead">${escapeHtml(input.lead)}</p>

        <section class="panel">
          <h2>Détails de la demande</h2>
          <p class="meta"><strong>Formation :</strong> ${escapeHtml(input.programTitle)}</p>
          <p class="meta"><strong>Session :</strong> ${escapeHtml(input.sessionSummary)}</p>
          <p class="meta"><strong>Demandeur :</strong> ${escapeHtml(input.requesterLabel)}</p>
          <p class="meta"><strong>Cadre destinataire :</strong> ${escapeHtml(input.managerLabel)}</p>
          <div class="meta">
            <strong>Participant concerné :</strong>
            <ul>${participantItems || '<li>Participant non renseigné</li>'}</ul>
          </div>
        </section>

        <div id="feedback" class="feedback ${input.feedbackTone === 'error' ? 'feedback-error' : 'feedback-success'}" ${input.feedbackMessage ? '' : 'hidden'}>
          ${escapeHtml(input.feedbackMessage || '')}
        </div>

        <div class="actions">
          ${confirmationButton}
          <a class="secondary-link footer-link" href="${escapeHtml(input.homeLink)}">Retour au site</a>
        </div>
      </section>
    </main>
    ${script}
  </body>
</html>`);
  }

  app.get(
    '/registrations',
    asyncRoute(async (req, res) => {
      if (!(await requireAdminSessionContext(req, res))) {
        return;
      }
      const rawCursor = req.query?.cursor;
      let cursor = null;
      if (rawCursor) {
        try {
          cursor = JSON.parse(Buffer.from(String(rawCursor), 'base64url').toString());
          if (!Array.isArray(cursor) || cursor.length !== 2 || !Number.isFinite(Date.parse(cursor[0])) || typeof cursor[1] !== 'string') throw new Error();
        } catch { res.status(400).json({ ok: false, error: 'invalid_cursor' }); return; }
      }
      const limit = Math.max(1, Math.min(200, Number.parseInt(req.query?.limit, 10) || 100));
      const result = await pool.query(`
        select *, to_char(submitted_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as cursor_submitted_at from registrations
        where ($1::timestamptz is null or (submitted_at, id) < ($1::timestamptz, $2::text))
        order by submitted_at desc, id desc limit $3
      `, [cursor?.[0] ?? null, cursor?.[1] ?? null, limit + 1]);
      const rows = result.rows.slice(0, limit);
      const last = rows.at(-1);
      const nextCursor = result.rows.length > limit
        ? Buffer.from(JSON.stringify([last.cursor_submitted_at, last.id])).toString('base64url') : null;
      res.json({ ok: true, registrations: rows.map(normalizeRegistrationRow), nextCursor });
    })
  );

  app.post(
    '/registrations',
    asyncRoute(async (req, res) => {
      const user = await resolveUserSessionFromRequest(req);
      const admin = await resolveAdminSessionFromRequest(req);
      if (admin && !(await requireAdminSessionContext(req, res))) return;
      const client = await pool.connect();

      try {
        await client.query('begin');
        // Serialize empty-roster creations without reversing the established
        // registration -> seats lock order used by confirmation/cancellation.
        await client.query('select pg_advisory_xact_lock(hashtext($1))', [String(req.body?.sessionId || '')]);
        const session = await client.query('select id, program_id from training_sessions where id = $1', [req.body?.sessionId]);
        if (!session.rows[0] || session.rows[0].program_id !== req.body?.programId) {
          throw createRouteError(400, 'session_program_mismatch', 'Session introuvable pour cette formation.');
        }
        const program = await client.query('select id, site_variant, is_active from training_programs where id = $1', [req.body.programId]);
        const input = prepareRegistration(req.body, { user, admin, program: program.rows[0] });
        const validationError = validateRegistrationPayload(input);
        if (validationError) throw createRouteError(400, validationError, 'Inscription incomplète.');
        const existingRegistrationsResult = await client.query(
          `
            select *
            from registrations
            where program_id = $1 and session_id = $2
            for update
          `,
          [input.programId, input.sessionId]
        );

        const retry = existingRegistrationsResult.rows.find((row) => row.id === input.id);
        if (retry && user?.session?.userId === retry.requester_user_id) {
          const previous = normalizeRegistrationRow(retry);
          const sameParticipants = previous.participants.length === input.participants.length && previous.participants.every((person, index) =>
            ['firstName','lastName','email','role','site','service'].every((key) => (person[key] || '') === (input.participants[index][key] || '')));
          if (sameParticipants) {
            await client.query('rollback');
            res.json({ ok: true, registration: previous });
            return;
          }
        }
        const duplicateError = findDuplicateRegistration(existingRegistrationsResult.rows, input);
        if (duplicateError) {
          throw duplicateError;
        }

        if (input.workflowStatus === 'confirmed') {
          await adjustSessionSeats(client, input.sessionId, input.profile, -getReservedSeatCount(input));
        }

        const registration = await insertRegistration(client, input);

        const actor = { role: admin ? 'admin' : 'user', label: admin?.session?.username || user?.session?.userId || 'Inscription invitée' };
        // The mail queue is the transactional outbox: no committed registration
        // can lose its notification between commit and enqueue.
        await queueRegistrationStatusMailJob(client, registration, registration.workflowStatus === 'confirmed' ? 'confirmed' : 'submitted', getRequestPublicBaseUrl(req));
        if (registration.workflowStatus === 'confirmed') {
          await queueRegistrationLifecycleMailJobs(client, registration, actor, getRequestPublicBaseUrl(req));
        }
        await queueMedicalHeadsNotificationMailJobs(client, registration);
        await queueManagerApprovalMailJob(client, registration, getRequestPublicBaseUrl(req));
        if (registration.workflowStatus === 'pending_manager_approval') {
          await queueAdministrativeRegistrationNotification(client, registration, getRequestPublicBaseUrl(req), 'submitted');
        }
        await client.query('commit');
        try { triggerOutboundMailProcessing(); } catch (error) { console.error('registration_mail_trigger_error', error); }
        void appendActivityLog(pool, {
          actorRole: actor.role,
          actorLabel: actor.label,
          actionKey: 'registration_created',
          targetType: 'registration',
          targetId: registration.id,
          targetLabel: registration.requesterName || registration.requesterEmail || registration.id,
          details: {
            workflowStatus: registration.workflowStatus,
            participantCount:
              Array.isArray(registration.participants) && registration.participants.length > 0
                ? registration.participants.length
                : 1,
          },
        }).catch((activityError) => console.error('activity_log_error', activityError));

        res.status(201).json({ ok: true, registration });
      } catch (error) {
        await client.query('rollback');

        if (error.code === '23505') {
          res.status(409).json({ ok: false, error: 'registration_already_exists' });
          return;
        }

        if (error.statusCode) {
          res.status(error.statusCode).json({
            ok: false,
            error: error.errorCode ?? error.message,
            message: error.userMessage,
          });
          return;
        }

        throw error;
      } finally {
        client.release();
      }
    })
  );

  app.get(
    '/public/registration-manager-approval/:token',
    asyncRoute(async (req, res) => {
      const token = typeof req.params.token === 'string' ? req.params.token.trim() : '';
      const context = await resolvePublicManagerApprovalContext(pool, token);

      if (!context) {
        renderPublicManagerApprovalPage(res, {
          httpStatusCode: 404,
          pageTitle: 'Lien de validation indisponible',
          status: 'invalid',
          statusLabel: 'Lien invalide',
          heading: 'Ce lien de validation n’est plus disponible',
          lead: "Le lien est invalide, expiré, ou la demande n'existe plus.",
          programTitle: 'Demande introuvable',
          sessionSummary: 'Aucune session disponible',
          requesterLabel: 'Non renseigné',
          managerLabel: 'Cadre',
          participantLabels: [],
          feedbackTone: 'error',
          feedbackMessage: "Merci de demander un nouveau lien si la validation est toujours nécessaire.",
          homeLink: getRequestPublicBaseUrl(req) || '/',
        });
        return;
      }

      const sessionSummary = [
        context.mailContext.sessionDate,
        context.mailContext.sessionSite,
        context.mailContext.sessionRoom,
      ]
        .filter(Boolean)
        .join(' · ');

      renderPublicManagerApprovalPage(res, {
        pageTitle: 'Validation cadre - SIMGHEF',
        status: context.registration.workflowStatus === 'confirmed' ? 'confirmed' : 'pending',
        statusLabel: context.registration.workflowStatus === 'confirmed' ? 'Déjà confirmée' : 'En attente du cadre',
        heading:
          context.registration.workflowStatus === 'confirmed'
            ? 'Cette demande a déjà été confirmée'
            : "Confirmer cette demande d'inscription",
        lead:
          context.registration.workflowStatus === 'confirmed'
            ? "Aucune autre action n'est requise de votre part."
            : "Vous pouvez confirmer cette inscription directement depuis cette page.",
        programTitle: context.mailContext.programTitle,
        sessionSummary: sessionSummary || 'Session non renseignée',
        requesterLabel: context.registration.requesterName || context.registration.requesterEmail || 'Non renseigné',
        managerLabel: context.registration.managerName || context.registration.managerEmail || 'Cadre',
        participantLabels: context.participantLabels,
        feedbackTone: 'success',
        feedbackMessage: '',
        homeLink: getRequestPublicBaseUrl(req) || '/',
      });
    })
  );

  app.post(
    '/public/registration-manager-approval/:token',
    asyncRoute(async (req, res) => {
      const token = typeof req.params.token === 'string' ? req.params.token.trim() : '';
      const context = await resolvePublicManagerApprovalContext(pool, token);

      if (!context) {
        res.status(404).json({
          ok: false,
          error: 'registration_manager_approval_not_found',
          message: "Le lien de validation n'est plus valide.",
        });
        return;
      }

      if (context.registration.workflowStatus === 'confirmed') {
        res.json({
          ok: true,
          alreadyConfirmed: true,
          message: 'Cette demande a déjà été confirmée.',
        });
        return;
      }

      const client = await pool.connect();

      try {
        await client.query('begin');
        const { originalRegistration, confirmedRegistration, selectedParticipantLabels } =
          await confirmRegistrationParticipants(client, context.registration.id);
        await client.query('commit');

        const actor = normalizeActivityActor(
          { role: 'user', label: context.registration.managerName || context.registration.managerEmail },
          'user',
          context.registration.managerName || context.registration.managerEmail || 'Cadre'
        );

        if (originalRegistration.workflowStatus !== 'confirmed') {
          void queueRegistrationStatusMailJob(
            pool,
            confirmedRegistration,
            'confirmed',
            getRequestPublicBaseUrl(req)
          ).catch((mailError) => console.error('registration_confirmation_mail_queue_error', mailError));
          void queueRegistrationLifecycleMailJobs(pool, confirmedRegistration, actor, getRequestPublicBaseUrl(req)).catch(
            (mailError) => console.error('registration_lifecycle_mail_queue_error', mailError)
          );
          void queueAdministrativeRegistrationNotification(
            pool,
            confirmedRegistration,
            getRequestPublicBaseUrl(req),
            'confirmed'
          ).catch((mailError) => console.error('registration_admin_notification_queue_error', mailError));
        }

        void appendActivityLog(pool, {
          actorRole: actor.role,
          actorLabel: actor.label,
          actionKey: 'registration_confirmed',
          targetType: 'registration',
          targetId: confirmedRegistration.id,
          targetLabel:
            confirmedRegistration.requesterName || confirmedRegistration.requesterEmail || confirmedRegistration.id,
          details: {
            workflowStatus: confirmedRegistration.workflowStatus,
            participants: selectedParticipantLabels,
            approvalMode: 'manager_public_link',
          },
        }).catch((activityError) => console.error('activity_log_error', activityError));

        res.json({
          ok: true,
          message: "L'inscription a été confirmée. Le demandeur recevra la mise à jour par e-mail.",
        });
      } catch (error) {
        await client.query('rollback');

        if (error.statusCode) {
          res.status(error.statusCode).json({
            ok: false,
            error: error.errorCode ?? error.message,
            message: error.userMessage ?? "La demande n'a pas pu être confirmée.",
          });
          return;
        }

        throw error;
      } finally {
        client.release();
      }
    })
  );

  app.patch(
    '/registrations/:id/confirm',
    asyncRoute(async (req, res) => {
      if (!(await requireAdminSessionContext(req, res))) {
        return;
      }
      const requestedParticipantIndexes = normalizeParticipantIndexes(req.body?.participantIndexes);
      const client = await pool.connect();

      try {
        await client.query('begin');
        const {
          originalRegistration,
          confirmedRegistration,
          activeParticipantIndexes,
          participantIndexesToConfirm,
          selectedParticipantLabels,
        } = await confirmRegistrationParticipants(client, req.params.id, requestedParticipantIndexes);

        await client.query('commit');
        const actor = normalizeActivityActor(req.body?.actor, 'admin', 'Back-office');
        if (originalRegistration.workflowStatus !== 'confirmed') {
          void queueRegistrationStatusMailJob(
            pool,
            confirmedRegistration,
            'confirmed',
            getRequestPublicBaseUrl(req)
          ).catch((mailError) => console.error('registration_confirmation_mail_queue_error', mailError));
          void queueRegistrationLifecycleMailJobs(pool, confirmedRegistration, actor, getRequestPublicBaseUrl(req)).catch(
            (mailError) => console.error('registration_lifecycle_mail_queue_error', mailError)
          );
          void queueAdministrativeRegistrationNotification(
            pool,
            confirmedRegistration,
            getRequestPublicBaseUrl(req),
            'confirmed'
          ).catch((mailError) => console.error('registration_admin_notification_queue_error', mailError));
        }
        void appendActivityLog(pool, {
          actorRole: actor.role,
          actorLabel: actor.label,
          actionKey: 'registration_confirmed',
          targetType: 'registration',
          targetId: confirmedRegistration.id,
          targetLabel:
            confirmedRegistration.requesterName || confirmedRegistration.requesterEmail || confirmedRegistration.id,
          details: {
            workflowStatus: confirmedRegistration.workflowStatus,
            participants: selectedParticipantLabels,
          },
        }).catch((activityError) => console.error('activity_log_error', activityError));

        res.json({
          ok: true,
          registration: confirmedRegistration,
          message:
            participantIndexesToConfirm.length === activeParticipantIndexes.length
              ? 'La demande en attente a été confirmée.'
              : `${selectedParticipantLabels.length} candidat(s) confirmé(s). ${
                  activeParticipantIndexes.length - participantIndexesToConfirm.length
                } reste(nt) en attente.`,
        });
      } catch (error) {
        await client.query('rollback');

        if (error.statusCode) {
          res.status(error.statusCode).json({
            ok: false,
            error: error.errorCode ?? error.message,
            message: error.userMessage,
          });
          return;
        }

        throw error;
      } finally {
        client.release();
      }
    })
  );

  app.patch(
    '/registrations/:id/cancellation-request',
    asyncRoute(async (req, res) => {
      const user = await resolveUserSessionFromRequest(req);
      const admin = await resolveAdminSessionFromRequest(req);
      if (!user && !admin) { res.status(401).json({ ok: false, error: 'authentication_required' }); return; }
      if (admin && !(await requireAdminSessionContext(req, res))) return;
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
      const participantIndex = normalizeParticipantIndex(req.body?.participantIndex);
      const client = await pool.connect();

      try {
        await client.query('begin');
        const registrationResult = await client.query(
          `
            select *
            from registrations
            where id = $1
            for update
          `,
          [req.params.id]
        );

        if (registrationResult.rowCount === 0) {
          await client.query('rollback');
          res.status(404).json({ ok: false, error: 'registration_not_found' });
          return;
        }

        const registration = normalizeRegistrationRow(registrationResult.rows[0]);
        if (!canRequestCancellation(registration, user, admin)) {
          await client.query('rollback');
          res.status(403).json({ ok: false, error: 'forbidden' });
          return;
        }
        const participants = Array.isArray(registration.participants) ? [...registration.participants] : [];
        const requestedAt = new Date().toISOString();
        const touchedParticipants = [];

        const nextParticipants = participants.map((participant, index) => {
          const isTarget = participantIndex === null ? participant?.cancellationStatus !== 'approved' : index === participantIndex;
          if (!isTarget) {
            return participant;
          }

          if (participant?.cancellationStatus === 'approved') {
            return participant;
          }

          touchedParticipants.push(getParticipantLabel(participant));
          return {
            ...participant,
            cancellationStatus: 'requested',
            cancellationRequestedAt: requestedAt,
            cancellationReason: reason || participant?.cancellationReason || '',
          };
        });

        if (participantIndex !== null && participantIndex >= nextParticipants.length) {
          await client.query('rollback');
          res.status(400).json({ ok: false, error: 'participant_not_found', message: 'Participant introuvable.' });
          return;
        }

        if (touchedParticipants.length === 0) {
          await client.query('rollback');
          res.status(409).json({
            ok: false,
            error: participantIndex === null ? 'registration_already_cancelled' : 'participant_already_cancelled',
            message:
              participantIndex === null
                ? "Cette inscription a déjà été entièrement annulée."
                : 'Ce participant a déjà été annulé.',
          });
          return;
        }

        const aggregate = buildRegistrationCancellationAggregate(nextParticipants);
        const result = await client.query(
          `
            update registrations
            set
              participants = $2::jsonb,
              cancellation_status = $3,
              cancellation_requested_at = $4,
              cancellation_reason = $5
            where id = $1
            returning *
          `,
          [
            req.params.id,
            JSON.stringify(nextParticipants),
            aggregate.cancellationStatus,
            aggregate.cancellationRequestedAt,
            aggregate.cancellationReason,
          ]
        );
        await client.query('commit');

        const updatedRegistration = normalizeRegistrationRow(result.rows[0]);
        const actor = { role: admin ? 'admin' : 'user', label: admin?.session?.username || user.session.userId };
        try {
          const mailRecipients = await resolveAdministrativeNotificationRecipients(pool, complaintRecipientEmail);
          if (mailRecipients.length > 0) {
            const mailContext = await loadRegistrationMailContext(pool, updatedRegistration);
            const mail = buildRegistrationCancellationRequestMail({
              ...mailContext,
              requesterName: updatedRegistration.requesterName,
              requesterEmail: updatedRegistration.requesterEmail,
              requesterPhone: updatedRegistration.requesterPhone,
              participantLabels: touchedParticipants,
              reason,
              accountLink: `${getRequestPublicBaseUrl(req)}/admin/inscriptions`,
            });
            await Promise.all(
              mailRecipients.map((recipient) =>
                queueOutboundMailJob(pool, {
                  jobKind: 'manual',
                  recipientEmail: recipient.email,
                  recipientName: recipient.name,
                  subject: mail.subject,
                  bodyText: mail.bodyText,
                  relatedProgramId: updatedRegistration.programId,
                  relatedSessionId: updatedRegistration.sessionId,
                  metadata: {
                    category: 'registration_cancellation_request',
                    registrationId: updatedRegistration.id,
                    participantLabels: touchedParticipants,
                    replyTo: updatedRegistration.requesterEmail || null,
                  },
                })
              )
            );
            void triggerOutboundMailProcessing().catch((mailError) =>
              console.error('registration_cancellation_mail_trigger_error', mailError)
            );
          }
        } catch (mailError) {
          console.error('registration_cancellation_mail_queue_error', mailError);
        }
        void appendActivityLog(pool, {
          actorRole: actor.role,
          actorLabel: actor.label,
          actionKey: 'registration_cancellation_requested',
          targetType: 'registration',
          targetId: updatedRegistration.id,
          targetLabel: updatedRegistration.requesterName || updatedRegistration.requesterEmail || updatedRegistration.id,
          details: {
            reason,
            participantIndex,
            participants: touchedParticipants,
          },
        }).catch((activityError) => console.error('activity_log_error', activityError));

        res.json({
          ok: true,
          registration: updatedRegistration,
          message:
            participantIndex === null
              ? "Demande d'annulation transmise pour l'inscription."
              : `Demande d'annulation transmise pour ${touchedParticipants[0]}.`,
        });
      } catch (error) {
        await client.query('rollback');
        throw error;
      } finally {
        client.release();
      }
    })
  );

  app.patch(
    '/registrations/:id/cancellation-decision',
    asyncRoute(async (req, res) => {
      if (!(await requireAdminSessionContext(req, res))) {
        return;
      }
      const decision =
        req.body?.decision === 'approved'
          ? 'approved'
          : req.body?.decision === 'refused'
            ? 'refused'
            : null;
      const participantIndex = normalizeParticipantIndex(req.body?.participantIndex);

      if (!decision) {
        res.status(400).json({ ok: false, error: 'invalid_decision', message: "Décision d'annulation invalide." });
        return;
      }

      const client = await pool.connect();

      try {
        await client.query('begin');
        const registrationResult = await client.query(
          `
            select *
            from registrations
            where id = $1
            for update
          `,
          [req.params.id]
        );

        if (registrationResult.rowCount === 0) {
          await client.query('rollback');
          res.status(404).json({ ok: false, error: 'registration_not_found' });
          return;
        }

        const registration = normalizeRegistrationRow(registrationResult.rows[0]);
        const participants = Array.isArray(registration.participants) ? [...registration.participants] : [];

        if (participantIndex === null || participantIndex >= participants.length) {
          await client.query('rollback');
          res.status(400).json({ ok: false, error: 'participant_not_found', message: 'Participant introuvable.' });
          return;
        }

        const participant = participants[participantIndex];
        if (participant?.cancellationStatus !== 'requested') {
          await client.query('rollback');
          res.status(409).json({
            ok: false,
            error: 'cancellation_request_missing',
            message: "Aucune demande d'annulation en attente pour ce participant.",
          });
          return;
        }

        const nextParticipants = participants.map((currentParticipant, index) =>
          index === participantIndex ? { ...currentParticipant, cancellationStatus: decision } : currentParticipant
        );
        const aggregate = buildRegistrationCancellationAggregate(nextParticipants);
        const result = await client.query(
          `
            update registrations
            set
              participants = $2::jsonb,
              cancellation_status = $3,
              cancellation_requested_at = $4,
              cancellation_reason = $5
            where id = $1
            returning *
          `,
          [
            req.params.id,
            JSON.stringify(nextParticipants),
            aggregate.cancellationStatus,
            aggregate.cancellationRequestedAt,
            aggregate.cancellationReason,
          ]
        );

        if (decision === 'approved' && registration.workflowStatus === 'confirmed') {
          await adjustSessionSeats(client, registration.sessionId, registration.profile, 1);
        }

        await client.query('commit');

        const updatedRegistration = normalizeRegistrationRow(result.rows[0]);
        const actor = normalizeActivityActor(req.body?.actor, 'admin', 'Back-office');
        void appendActivityLog(pool, {
          actorRole: actor.role,
          actorLabel: actor.label,
          actionKey:
            decision === 'approved'
              ? 'registration_cancellation_approved'
              : 'registration_cancellation_refused',
          targetType: 'registration',
          targetId: updatedRegistration.id,
          targetLabel: updatedRegistration.requesterName || updatedRegistration.requesterEmail || updatedRegistration.id,
          details: {
            participantIndex,
            participant: getParticipantLabel(participant),
          },
        }).catch((activityError) => console.error('activity_log_error', activityError));

        res.json({
          ok: true,
          registration: updatedRegistration,
          message:
            decision === 'approved'
              ? `Annulation approuvée pour ${getParticipantLabel(participant)}.`
              : `Annulation refusée pour ${getParticipantLabel(participant)}.`,
        });
      } catch (error) {
        await client.query('rollback');
        throw error;
      } finally {
        client.release();
      }
    })
  );

  app.delete(
    '/registrations/:id',
    asyncRoute(async (req, res) => {
      if (!(await requireAdminSessionContext(req, res))) {
        return;
      }
      const client = await pool.connect();

      try {
        await client.query('begin');

        const registrationResult = await client.query(
          `
            select *
            from registrations
            where id = $1
            for update
          `,
          [req.params.id]
        );

        if (registrationResult.rowCount === 0) {
          await client.query('rollback');
          res.status(404).json({ ok: false, error: 'registration_not_found' });
          return;
        }

        const registration = normalizeRegistrationRow(registrationResult.rows[0]);

        if (registration.workflowStatus === 'confirmed') {
          await adjustSessionSeats(
            client,
            registration.sessionId,
            registration.profile,
            getReservedSeatCount(registration)
          );
        }

        const queuedMailDeletionResult = await client.query(
          `
            delete from outbound_mail_jobs
            where job_kind = 'document_delivery'
              and coalesce(metadata->>'registrationId', '') = $1
              and status in ('queued', 'previewed')
          `,
          [registration.id]
        );

        await client.query('delete from registrations where id = $1', [req.params.id]);
        await client.query('commit');

        const actor = normalizeActivityActor(req.body?.actor, 'admin', 'Back-office');
        void appendActivityLog(pool, {
          actorRole: actor.role,
          actorLabel: actor.label,
          actionKey: 'registration_deleted',
          targetType: 'registration',
          targetId: registration.id,
          targetLabel: registration.requesterName || registration.requesterEmail || registration.id,
          details: {
            workflowStatus: registration.workflowStatus,
            removedQueuedMailJobs: queuedMailDeletionResult.rowCount,
          },
        }).catch((activityError) => console.error('activity_log_error', activityError));

        res.json({
          ok: true,
          message:
            queuedMailDeletionResult.rowCount > 0
              ? `Inscription supprimée. ${queuedMailDeletionResult.rowCount} mail(s) en file ont aussi été retirés.`
              : 'Inscription supprimée.',
        });
      } catch (error) {
        await client.query('rollback');

        if (error.statusCode) {
          res.status(error.statusCode).json({ ok: false, error: error.message });
          return;
        }

        throw error;
      } finally {
        client.release();
      }
    })
  );
}
