import { isParticipantAssignment } from './trainerDocumentService.js';
export function createFollowUpCampaignService(deps) {
  const {
    pool,
    crypto,
    asTrimmedString,
    normalizeLogin,
    fetchProgramWithSessions,
    loadGlobalAdminTemplates,
    queueOutboundMailJob,
    appendActivityLog,
    getPublicBaseUrl,
    buildPublicFollowUpQuestionnaireUrl,
    formatLongDateLabel,
    getCurrentDateInTimeZone,
  } = deps;

  function addDaysToDateString(value, days) {
    const rawDate = asTrimmedString(value);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
      return getCurrentDateInTimeZone();
    }

    const date = new Date(`${rawDate}T12:00:00Z`);
    if (Number.isNaN(date.getTime())) {
      return getCurrentDateInTimeZone();
    }

    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  }

  function buildFollowUpMailExpiry(sessionDate, validityDays = 450) {
    const rawDate = asTrimmedString(sessionDate);
    if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
      const baseDate = new Date(`${rawDate}T12:00:00Z`);
      if (!Number.isNaN(baseDate.getTime())) {
        baseDate.setUTCDate(baseDate.getUTCDate() + validityDays);
        return baseDate.toISOString();
      }
    }

    const fallback = new Date();
    fallback.setUTCDate(fallback.getUTCDate() + 365);
    return fallback.toISOString();
  }

  function getActiveFollowUpQuestionnaireConfig(program, templates) {
    const override =
      program?.questionnaireOverrides && typeof program.questionnaireOverrides === 'object'
        ? program.questionnaireOverrides.follow_up
        : null;

    if (override?.isActive === false) {
      return null;
    }

    const sourceMode =
      override?.sourceMode === 'url'
        ? 'url'
        : override?.sourceMode === 'ai_generated'
          ? 'ai_generated'
          : 'json_import';
    if (sourceMode === 'url') {
      return {
        sourceMode,
        definition: null,
        override,
      };
    }

    const templateDefinition = templates?.candidateQuestionnaires?.follow_up;
    if (!templateDefinition || templateDefinition.enabled === false) {
      return null;
    }

    const definition = sourceMode === 'url' ? null : override?.definition ?? templateDefinition;

    if (sourceMode !== 'url' && (!definition || definition.enabled === false)) {
      return null;
    }

    return {
      sourceMode,
      definition,
      override,
    };
  }

  function getFollowUpQuestionnaireDocument(program, templates) {
    if (!program || !getActiveFollowUpQuestionnaireConfig(program, templates)) {
      return null;
    }

    const followUpDocumentId =
      Array.isArray(program.documentAssignments)
        ? program.documentAssignments.find((assignment) => {
            if (!isParticipantAssignment(assignment)) return false;
            const document = templates.documents.find((candidate) => candidate.id === assignment.documentId);
            return document?.questionnaireStage === 'follow_up';
          })?.documentId ?? ''
        : '';

    if (!followUpDocumentId) {
      return null;
    }

    return templates.documents.find((candidate) => candidate.id === followUpDocumentId) ?? null;
  }

  function collectFollowUpRecipients(registration) {
    const recipients = [];
    const seenEmails = new Set();

    const pushRecipient = (email, name) => {
      const normalizedEmail = normalizeLogin(email);
      if (!normalizedEmail || seenEmails.has(normalizedEmail)) {
        return;
      }

      seenEmails.add(normalizedEmail);
      recipients.push({
        email: normalizedEmail,
        name: asTrimmedString(name) || normalizedEmail,
      });
    };

    if (Array.isArray(registration?.participants)) {
      registration.participants.forEach((participant) => {
        if (participant?.cancellationStatus === 'approved') {
          return;
        }
        pushRecipient(
          participant?.email,
          `${asTrimmedString(participant?.firstName)} ${asTrimmedString(participant?.lastName)}`.trim()
        );
      });
    }

    if (recipients.length === 0) {
      pushRecipient(registration?.requester_email ?? registration?.requesterEmail, registration?.requester_name ?? registration?.requesterName);
    }

    return recipients;
  }

  function buildFollowUpCampaignMail({
    program,
    session,
    registrationId,
    respondentEmail,
    respondentName,
    phase = 'initial',
    followUpDocument,
    publicBaseUrl = getPublicBaseUrl(),
    expiresAt,
  }) {
    const questionnaireLink = buildPublicFollowUpQuestionnaireUrl(
      {
        programId: program.id,
        sessionId: session.id,
        registrationId: registrationId || undefined,
        respondentEmail,
        respondentName,
        expiresAt: expiresAt || buildFollowUpMailExpiry(session.date),
      },
      publicBaseUrl
    );
    const lines = [];

    if (respondentName) {
      lines.push(`Bonjour ${respondentName},`);
      lines.push('');
    }

    if (phase === 'reminder') {
      lines.push(
        `Nous revenons vers vous au sujet de la session « ${program.title} »${session ? ` du ${formatLongDateLabel(session.date)}` : ''}.`
      );
      lines.push(
        'Si vous ne l’avez pas encore fait, pouvez-vous prendre quelques instants pour répondre au questionnaire à distance ? Votre retour nous aide à mesurer ce qui a réellement été transféré dans la pratique.'
      );
    } else {
      lines.push(
        `Vous avez été en formation avec SIMGHEF sur la session « ${program.title} »${session ? ` du ${formatLongDateLabel(session.date)}` : ''}.`
      );
      lines.push(
        'Pour évaluer, à distance, les bénéfices de votre passage chez nous et ce qui a réellement été transféré dans votre pratique, pouvez-vous répondre à quelques questions ?'
      );
    }

    lines.push('');
    lines.push(`Questionnaire : ${questionnaireLink}`);

    const additionalText =
      asTrimmedString(followUpDocument?.content) || asTrimmedString(followUpDocument?.description);
    if (additionalText) {
      lines.push('');
      lines.push(additionalText);
    }

    const supportUrl = asTrimmedString(followUpDocument?.externalUrl) || asTrimmedString(followUpDocument?.sourceFile?.url);
    if (supportUrl) {
      lines.push('');
      lines.push(`Support complémentaire : ${supportUrl}`);
    }

    lines.push('');
    lines.push(phase === 'reminder' ? 'Merci par avance pour votre retour.' : 'Je vous remercie par avance pour votre retour.');

    return {
      subject:
        phase === 'reminder'
          ? `[SIMGHEF] Relance questionnaire à distance - ${program.title}`
          : `[SIMGHEF] Questionnaire à distance - ${program.title}`,
      bodyText: lines.join('\n'),
      publicUrl: questionnaireLink,
      expiresAt: expiresAt || buildFollowUpMailExpiry(session.date),
    };
  }

  function normalizeFollowUpCampaignStatus(candidate) {
    const today = getCurrentDateInTimeZone();
    const now = new Date();
    const expiresAt = asTrimmedString(candidate.expiresAt);

    if (candidate.disabledAt) {
      return 'disabled';
    }

    if (candidate.respondedAt || candidate.responseCompletedAt) {
      return 'responded';
    }

    if (expiresAt) {
      const parsedExpiry = new Date(expiresAt);
      if (!Number.isNaN(parsedExpiry.getTime()) && parsedExpiry.getTime() <= now.getTime()) {
        return 'expired';
      }
    }

    if (candidate.lastMailJobStatus === 'failed' || candidate.lastErrorMessage) {
      return 'email_failed';
    }

    if (candidate.reminderSentAt) {
      return 'reminded';
    }

    if (candidate.initialSentAt && candidate.reminderTargetDate && candidate.reminderTargetDate <= today) {
      return 'reminder_due';
    }

    if (candidate.initialSentAt) {
      return 'sent';
    }

    if (candidate.initialTargetDate && candidate.initialTargetDate <= today) {
      return 'due_today';
    }

    return 'planned';
  }

  function normalizeFollowUpCampaignRow(row, publicBaseUrl = getPublicBaseUrl()) {
    const respondentName = asTrimmedString(row.respondent_name);
    const respondentEmail = normalizeLogin(row.respondent_email);
    const expiresAt = row.expires_at?.toISOString?.() ?? row.expires_at ?? undefined;
    const publicUrl = respondentEmail
      ? buildPublicFollowUpQuestionnaireUrl(
          {
            programId: asTrimmedString(row.program_id),
            sessionId: asTrimmedString(row.session_id),
            registrationId: asTrimmedString(row.registration_id) || undefined,
            respondentEmail,
            respondentName: respondentName || undefined,
            expiresAt,
          },
          publicBaseUrl
        )
      : '';

    const normalized = {
      id: asTrimmedString(row.id),
      programId: asTrimmedString(row.program_id),
      programTitle: asTrimmedString(row.program_title),
      sessionId: asTrimmedString(row.session_id),
      sessionDate: asTrimmedString(row.session_date),
      sessionSite: asTrimmedString(row.session_site),
      sessionRoom: asTrimmedString(row.session_room),
      registrationId: asTrimmedString(row.registration_id) || undefined,
      respondentName,
      respondentEmail,
      questionnaireStage: 'follow_up',
      initialTargetDate: asTrimmedString(row.initial_target_date),
      initialSentAt: row.initial_sent_at?.toISOString?.() ?? row.initial_sent_at ?? undefined,
      reminderTargetDate: asTrimmedString(row.reminder_target_date) || undefined,
      reminderSentAt: row.reminder_sent_at?.toISOString?.() ?? row.reminder_sent_at ?? undefined,
      respondedAt:
        row.responded_at?.toISOString?.() ??
        row.responded_at ??
        row.response_completed_at?.toISOString?.() ??
        row.response_completed_at ??
        undefined,
      responseId: asTrimmedString(row.response_id) || undefined,
      responseCompletedAt:
        row.response_completed_at?.toISOString?.() ?? row.response_completed_at ?? undefined,
      answeredCount:
        typeof row.response_answers?.answeredCount === 'number'
          ? row.response_answers.answeredCount
          : Number.parseInt(String(row.response_answers?.answeredCount ?? ''), 10) || 0,
      expiresAt,
      disabledAt: row.disabled_at?.toISOString?.() ?? row.disabled_at ?? undefined,
      disabledReason: asTrimmedString(row.disabled_reason) || undefined,
      lastMailJobId: asTrimmedString(row.last_mail_job_id) || undefined,
      lastMailJobStatus: asTrimmedString(row.last_mail_job_status) || undefined,
      lastMailJobUpdatedAt:
        row.last_mail_job_updated_at?.toISOString?.() ?? row.last_mail_job_updated_at ?? undefined,
      lastErrorMessage: asTrimmedString(row.last_error_message) || undefined,
      metadata: row.metadata && typeof row.metadata === 'object' ? row.metadata : {},
      publicUrl,
      createdAt: row.created_at?.toISOString?.() ?? row.created_at,
      updatedAt: row.updated_at?.toISOString?.() ?? row.updated_at,
    };

    return {
      ...normalized,
      status: normalizeFollowUpCampaignStatus(normalized),
    };
  }

  async function archiveQueuedFollowUpCampaignJobs(queryable, campaignId, phase = '') {
    const params = [campaignId];
    const phaseFilter = phase ? `and coalesce(metadata->>'followUpPhase', '') = $2` : '';
    if (phase) {
      params.push(phase);
    }

    await queryable.query(
      `
        update outbound_mail_jobs
        set status = 'archived'
        where coalesce(metadata->>'followUpCampaignId', '') = $1
          ${phaseFilter}
          and status in ('queued', 'previewed')
      `,
      params
    );
  }

  async function loadFollowUpCampaignContext(queryable, campaignId) {
    const result = await queryable.query(
      `
        select *
        from follow_up_questionnaire_campaigns
        where id = $1
        limit 1
      `,
      [campaignId]
    );

    if (result.rowCount === 0) {
      return null;
    }

    const campaign = result.rows[0];
    const [program, templates] = await Promise.all([
      fetchProgramWithSessions(queryable, campaign.program_id),
      loadGlobalAdminTemplates(queryable),
    ]);

    if (!program) {
      return null;
    }

    const session = Array.isArray(program.sessions)
      ? program.sessions.find((candidate) => candidate.id === campaign.session_id) ?? null
      : null;
    if (!session) {
      return null;
    }

    const followUpDocument = getFollowUpQuestionnaireDocument(program, templates);
    if (!followUpDocument) {
      return null;
    }

    return {
      campaign,
      program,
      session,
      templates,
      followUpDocument,
    };
  }

  async function scheduleFollowUpCampaignPhase(queryable, context, phase, targetDate) {
    const campaignId = asTrimmedString(context.campaign.id);
    const email = normalizeLogin(context.campaign.respondent_email);
    if (!campaignId || !email) {
      return null;
    }

    await archiveQueuedFollowUpCampaignJobs(queryable, campaignId, phase);
    const mail = buildFollowUpCampaignMail({
      program: context.program,
      session: context.session,
      registrationId: asTrimmedString(context.campaign.registration_id) || undefined,
      respondentEmail: email,
      respondentName: asTrimmedString(context.campaign.respondent_name),
      phase,
      followUpDocument: context.followUpDocument,
      expiresAt: context.campaign.expires_at?.toISOString?.() ?? context.campaign.expires_at ?? undefined,
    });

    const queuedJob = await queueOutboundMailJob(queryable, {
      jobKind: 'manual',
      recipientEmail: email,
      recipientName: asTrimmedString(context.campaign.respondent_name) || null,
      subject: mail.subject,
      bodyText: mail.bodyText,
      relatedProgramId: context.program.id,
      relatedSessionId: context.session.id,
      status: 'queued',
      metadata: {
        followUpCampaignId: campaignId,
        followUpPhase: phase,
        questionnaireStage: 'follow_up',
        publicUrl: mail.publicUrl,
        targetDate,
        sendAfterHour: 9,
      },
    });

    await queryable.query(
      `
        update follow_up_questionnaire_campaigns
        set
          last_mail_job_id = $2,
          last_error_message = null
        where id = $1
      `,
      [campaignId, queuedJob.id]
    );

    return queuedJob;
  }

  async function createOrRefreshFollowUpCampaignsForSession(queryable, sessionId, actor = { role: 'system', label: 'J+90' }) {
    const [templates, sessionResult] = await Promise.all([
      loadGlobalAdminTemplates(queryable),
      queryable.query(
        `
          select id, program_id, date
          from training_sessions
          where id = $1
          limit 1
        `,
        [sessionId]
      ),
    ]);

    if (sessionResult.rowCount === 0) {
      return { ok: false, campaigns: [], message: 'Session introuvable.' };
    }

    const program = await fetchProgramWithSessions(queryable, asTrimmedString(sessionResult.rows[0].program_id));
    if (!program) {
      return { ok: false, campaigns: [], message: 'Formation introuvable.' };
    }

    const session = Array.isArray(program.sessions)
      ? program.sessions.find((candidate) => candidate.id === sessionId) ?? null
      : null;
    if (!session) {
      return { ok: false, campaigns: [], message: 'Session introuvable.' };
    }

    const followUpQuestionnaireConfig = getActiveFollowUpQuestionnaireConfig(program, templates);
    if (!followUpQuestionnaireConfig) {
      return { ok: true, campaigns: [], message: 'Le questionnaire J+90 est actuellement inactif pour cette formation.' };
    }

    const followUpDocument = getFollowUpQuestionnaireDocument(program, templates);

    const registrationsResult = await queryable.query(
      `
        select *
        from registrations
        where session_id = $1
          and (cancellation_status is null or cancellation_status <> 'approved')
        order by submitted_at asc
      `,
      [sessionId]
    );

    const initialTargetDate = addDaysToDateString(session.date, 90);
    const reminderTargetDate = addDaysToDateString(initialTargetDate, 7);
    const expiresAt = buildFollowUpMailExpiry(session.date);
    const createdCampaignIds = [];

    for (const row of registrationsResult.rows) {
      const recipients = collectFollowUpRecipients(row);

      for (const recipient of recipients) {
        const upsertResult = await queryable.query(
          `
            insert into follow_up_questionnaire_campaigns (
              id,
              program_id,
              session_id,
              registration_id,
              respondent_email,
              respondent_name,
              questionnaire_stage,
              initial_target_date,
              reminder_target_date,
              expires_at,
              metadata
            )
            values ($1, $2, $3, $4, $5, $6, 'follow_up', $7, $8, $9, $10::jsonb)
            on conflict (session_id, respondent_email, questionnaire_stage) do update
            set
              program_id = excluded.program_id,
              registration_id = coalesce(excluded.registration_id, follow_up_questionnaire_campaigns.registration_id),
              respondent_name = excluded.respondent_name,
              initial_target_date = case
                when follow_up_questionnaire_campaigns.initial_sent_at is null then excluded.initial_target_date
                else follow_up_questionnaire_campaigns.initial_target_date
              end,
              reminder_target_date = case
                when follow_up_questionnaire_campaigns.reminder_sent_at is null then excluded.reminder_target_date
                else follow_up_questionnaire_campaigns.reminder_target_date
              end,
              expires_at = excluded.expires_at,
              metadata = coalesce(follow_up_questionnaire_campaigns.metadata, '{}'::jsonb) || excluded.metadata
            returning *
          `,
          [
            crypto.randomUUID(),
            program.id,
            sessionId,
            asTrimmedString(row.id) || null,
            recipient.email,
            recipient.name,
            initialTargetDate,
            reminderTargetDate,
            expiresAt,
            JSON.stringify({
              createdFrom: 'session_completion',
              sessionDate: session.date,
            }),
          ]
        );

        if (upsertResult.rowCount === 0) {
          continue;
        }

        const campaign = upsertResult.rows[0];
        createdCampaignIds.push(campaign.id);
        const context = {
          campaign,
          program,
          session,
          templates,
          followUpDocument,
        };

        if (!campaign.disabled_at && !campaign.responded_at && !campaign.initial_sent_at) {
          await scheduleFollowUpCampaignPhase(queryable, context, 'initial', initialTargetDate);
        }

        if (!campaign.disabled_at && !campaign.responded_at && !campaign.reminder_sent_at) {
          await scheduleFollowUpCampaignPhase(queryable, context, 'reminder', reminderTargetDate);
        }
      }
    }

    if (createdCampaignIds.length > 0) {
      void appendActivityLog(queryable, {
        actorRole: actor.role,
        actorLabel: actor.label,
        actionKey: 'follow_up_campaign_scheduled',
        targetType: 'training_session',
        targetId: sessionId,
        targetLabel: sessionId,
        details: {
          programId: program.id,
          campaignCount: createdCampaignIds.length,
          initialTargetDate,
          reminderTargetDate,
        },
      }).catch((activityError) => console.error('activity_log_error', activityError));
    }

    return {
      ok: true,
      campaigns: await loadFollowUpCampaigns(queryable, { sessionId }),
      message:
        createdCampaignIds.length > 0
          ? `${createdCampaignIds.length} campagne(s) J+90 planifiée(s).`
          : 'Aucune campagne J+90 à planifier pour cette session.',
    };
  }

  async function disablePendingFollowUpCampaignsForSession(queryable, sessionId, actor = { role: 'system', label: 'J+90' }) {
    const result = await queryable.query(
      `
        update follow_up_questionnaire_campaigns
        set
          disabled_at = coalesce(disabled_at, now()),
          disabled_reason = coalesce(disabled_reason, 'session_reopened')
        where session_id = $1
          and responded_at is null
          and initial_sent_at is null
        returning id
      `,
      [sessionId]
    );

    for (const row of result.rows) {
      await archiveQueuedFollowUpCampaignJobs(queryable, asTrimmedString(row.id));
    }

    if (result.rowCount > 0) {
      void appendActivityLog(queryable, {
        actorRole: actor.role,
        actorLabel: actor.label,
        actionKey: 'follow_up_campaign_disabled',
        targetType: 'training_session',
        targetId: sessionId,
        targetLabel: sessionId,
        details: {
          reason: 'session_reopened',
          campaignCount: result.rowCount,
        },
      }).catch((activityError) => console.error('activity_log_error', activityError));
    }

    return result.rowCount;
  }

  async function loadFollowUpCampaigns(queryable, options = {}) {
    const sessionId = asTrimmedString(options.sessionId);
    const result = await queryable.query(
      `
        select
          campaigns.*,
          programs.title as program_title,
          sessions.date as session_date,
          sessions.site as session_site,
          sessions.room as session_room,
          responses.id as response_id,
          responses.answers as response_answers,
          responses.completed_at as response_completed_at,
          jobs.status as last_mail_job_status,
          jobs.updated_at as last_mail_job_updated_at
        from follow_up_questionnaire_campaigns campaigns
        join training_programs programs on programs.id = campaigns.program_id
        join training_sessions sessions on sessions.id = campaigns.session_id
        left join follow_up_questionnaire_responses responses
          on responses.session_id = campaigns.session_id
         and responses.respondent_email = campaigns.respondent_email
         and responses.questionnaire_stage = 'follow_up'
        left join outbound_mail_jobs jobs on jobs.id = campaigns.last_mail_job_id
        ${sessionId ? 'where campaigns.session_id = $1' : ''}
        order by sessions.date desc, campaigns.initial_target_date asc, campaigns.created_at desc
      `,
      sessionId ? [sessionId] : []
    );

    return result.rows.map((row) => normalizeFollowUpCampaignRow(row));
  }

  async function loadFollowUpCampaignById(queryable, campaignId) {
    const result = await queryable.query(
      `
        select *
        from follow_up_questionnaire_campaigns
        where id = $1
        limit 1
      `,
      [campaignId]
    );

    if (result.rowCount === 0) {
      return null;
    }

    return result.rows[0];
  }

  async function queueFollowUpCampaignManualSend(queryable, campaignId, phase = 'initial', actor = { role: 'admin', label: 'Back-office' }) {
    const context = await loadFollowUpCampaignContext(queryable, campaignId);
    if (!context) {
      const error = new Error('follow_up_campaign_not_found');
      error.statusCode = 404;
      throw error;
    }

    if (context.campaign.disabled_at) {
      const error = new Error('follow_up_campaign_disabled');
      error.statusCode = 409;
      throw error;
    }
    if (context.campaign.responded_at) {
      const error = new Error('follow_up_campaign_already_answered');
      error.statusCode = 409;
      throw error;
    }
    if (context.campaign.expires_at) {
      const expiresAt = new Date(context.campaign.expires_at);
      if (!Number.isNaN(expiresAt.getTime()) && expiresAt.getTime() <= Date.now()) {
        const error = new Error('follow_up_campaign_expired');
        error.statusCode = 409;
        throw error;
      }
    }

    const normalizedPhase = phase === 'reminder' ? 'reminder' : 'initial';
    const targetDate = getCurrentDateInTimeZone();
    if (normalizedPhase === 'initial') {
      await queryable.query(
        `update follow_up_questionnaire_campaigns set initial_target_date = $2 where id = $1`,
        [campaignId, targetDate]
      );
    } else {
      await queryable.query(
        `update follow_up_questionnaire_campaigns set reminder_target_date = $2 where id = $1`,
        [campaignId, targetDate]
      );
    }

    const job = await scheduleFollowUpCampaignPhase(
      queryable,
      {
        ...context,
        campaign: {
          ...context.campaign,
          initial_target_date:
            normalizedPhase === 'initial' ? targetDate : context.campaign.initial_target_date,
          reminder_target_date:
            normalizedPhase === 'reminder' ? targetDate : context.campaign.reminder_target_date,
        },
      },
      normalizedPhase,
      targetDate
    );

    void appendActivityLog(queryable, {
      actorRole: actor.role,
      actorLabel: actor.label,
      actionKey: normalizedPhase === 'initial' ? 'follow_up_campaign_sent_now' : 'follow_up_campaign_reminded_now',
      targetType: 'follow_up_campaign',
      targetId: campaignId,
      targetLabel: context.program.title,
      details: {
        sessionId: context.session.id,
        phase: normalizedPhase,
      },
    }).catch((activityError) => console.error('activity_log_error', activityError));

    const campaigns = await loadFollowUpCampaigns(queryable, { sessionId: context.session.id });
    return {
      job,
      campaign: campaigns.find((candidate) => candidate.id === campaignId) ?? null,
    };
  }

  async function postponeFollowUpCampaign(queryable, campaignId, days = 7, actor = { role: 'admin', label: 'Back-office' }) {
    const context = await loadFollowUpCampaignContext(queryable, campaignId);
    if (!context) {
      const error = new Error('follow_up_campaign_not_found');
      error.statusCode = 404;
      throw error;
    }
    if (context.campaign.disabled_at || context.campaign.responded_at) {
      const error = new Error('follow_up_campaign_not_editable');
      error.statusCode = 409;
      throw error;
    }

    const activePhase = context.campaign.initial_sent_at ? 'reminder' : 'initial';
    const currentTargetDate =
      activePhase === 'initial'
        ? asTrimmedString(context.campaign.initial_target_date)
        : asTrimmedString(context.campaign.reminder_target_date) || getCurrentDateInTimeZone();
    const nextTargetDate = addDaysToDateString(currentTargetDate || getCurrentDateInTimeZone(), days);

    await queryable.query(
      `
        update follow_up_questionnaire_campaigns
        set ${activePhase === 'initial' ? 'initial_target_date' : 'reminder_target_date'} = $2,
            last_error_message = null
        where id = $1
      `,
      [campaignId, nextTargetDate]
    );

    await scheduleFollowUpCampaignPhase(
      queryable,
      {
        ...context,
        campaign: {
          ...context.campaign,
          initial_target_date:
            activePhase === 'initial' ? nextTargetDate : context.campaign.initial_target_date,
          reminder_target_date:
            activePhase === 'reminder' ? nextTargetDate : context.campaign.reminder_target_date,
        },
      },
      activePhase,
      nextTargetDate
    );

    void appendActivityLog(queryable, {
      actorRole: actor.role,
      actorLabel: actor.label,
      actionKey: 'follow_up_campaign_postponed',
      targetType: 'follow_up_campaign',
      targetId: campaignId,
      targetLabel: context.program.title,
      details: {
        sessionId: context.session.id,
        phase: activePhase,
        postponedByDays: days,
        nextTargetDate,
      },
    }).catch((activityError) => console.error('activity_log_error', activityError));

    const campaigns = await loadFollowUpCampaigns(queryable, { sessionId: context.session.id });
    return campaigns.find((candidate) => candidate.id === campaignId) ?? null;
  }

  async function setFollowUpCampaignDisabled(queryable, campaignId, disabled = true, actor = { role: 'admin', label: 'Back-office' }, reason = '') {
    const existing = await loadFollowUpCampaignById(queryable, campaignId);
    if (!existing) {
      const error = new Error('follow_up_campaign_not_found');
      error.statusCode = 404;
      throw error;
    }

    await queryable.query(
      `
        update follow_up_questionnaire_campaigns
        set
          disabled_at = ${disabled ? 'now()' : 'null'},
          disabled_reason = $2
        where id = $1
      `,
      [campaignId, disabled ? asTrimmedString(reason) || 'manual_disable' : null]
    );

    if (disabled) {
      await archiveQueuedFollowUpCampaignJobs(queryable, campaignId);
    } else {
      const context = await loadFollowUpCampaignContext(queryable, campaignId);
      if (context && !context.campaign.responded_at) {
        if (!context.campaign.initial_sent_at) {
          await scheduleFollowUpCampaignPhase(
            queryable,
            context,
            'initial',
            asTrimmedString(context.campaign.initial_target_date) || getCurrentDateInTimeZone()
          );
        } else if (!context.campaign.reminder_sent_at) {
          await scheduleFollowUpCampaignPhase(
            queryable,
            context,
            'reminder',
            asTrimmedString(context.campaign.reminder_target_date) || getCurrentDateInTimeZone()
          );
        }
      }
    }

    void appendActivityLog(queryable, {
      actorRole: actor.role,
      actorLabel: actor.label,
      actionKey: disabled ? 'follow_up_campaign_disabled' : 'follow_up_campaign_enabled',
      targetType: 'follow_up_campaign',
      targetId: campaignId,
      targetLabel: asTrimmedString(existing.respondent_name) || asTrimmedString(existing.respondent_email),
      details: {
        sessionId: asTrimmedString(existing.session_id),
        reason: disabled ? asTrimmedString(reason) || 'manual_disable' : 'manual_enable',
      },
    }).catch((activityError) => console.error('activity_log_error', activityError));

    const campaigns = await loadFollowUpCampaigns(queryable, { sessionId: asTrimmedString(existing.session_id) });
    return campaigns.find((candidate) => candidate.id === campaignId) ?? null;
  }

  async function markFollowUpCampaignResponded(
    queryable,
    { sessionId, respondentEmail, responseId, respondedAt, registrationId, actorLabel = '' }
  ) {
    const result = await queryable.query(
      `
        update follow_up_questionnaire_campaigns
        set
          registration_id = coalesce($4, registration_id),
          responded_at = coalesce($3::timestamptz, responded_at, now()),
          last_error_message = null,
          metadata = coalesce(metadata, '{}'::jsonb) || $5::jsonb
        where session_id = $1
          and respondent_email = $2
          and questionnaire_stage = 'follow_up'
        returning *
      `,
      [
        sessionId,
        normalizeLogin(respondentEmail),
        respondedAt || null,
        registrationId || null,
        JSON.stringify({
          responseId: asTrimmedString(responseId) || undefined,
        }),
      ]
    );

    if (result.rowCount === 0) {
      return null;
    }

    const campaign = result.rows[0];
    await archiveQueuedFollowUpCampaignJobs(queryable, asTrimmedString(campaign.id));
    void appendActivityLog(queryable, {
      actorRole: 'user',
      actorLabel: actorLabel || asTrimmedString(campaign.respondent_name) || asTrimmedString(campaign.respondent_email),
      actionKey: 'follow_up_questionnaire_answered',
      targetType: 'follow_up_campaign',
      targetId: asTrimmedString(campaign.id),
      targetLabel: asTrimmedString(campaign.respondent_email),
      details: {
        sessionId,
        registrationId: registrationId || asTrimmedString(campaign.registration_id) || undefined,
      },
    }).catch((activityError) => console.error('activity_log_error', activityError));

    const campaigns = await loadFollowUpCampaigns(queryable, { sessionId });
    return campaigns.find((candidate) => candidate.id === asTrimmedString(campaign.id)) ?? null;
  }

  async function prepareFollowUpCampaignMailJobForDelivery(queryable, job) {
    const campaignId = asTrimmedString(job?.metadata?.followUpCampaignId);
    if (!campaignId) {
      return { action: 'send' };
    }

    const campaign = await loadFollowUpCampaignById(queryable, campaignId);
    if (!campaign) {
      return { action: 'archive', note: 'Campagne J+90 introuvable.' };
    }

    const now = new Date();
    const expiresAt = campaign.expires_at ? new Date(campaign.expires_at) : null;
    if (campaign.disabled_at) {
      return { action: 'archive', note: 'Campagne J+90 désactivée.' };
    }
    if (campaign.responded_at) {
      return { action: 'archive', note: 'Questionnaire J+90 déjà répondu.' };
    }
    if (expiresAt && !Number.isNaN(expiresAt.getTime()) && expiresAt.getTime() <= now.getTime()) {
      return { action: 'archive', note: 'Lien J+90 expiré.' };
    }

    if (asTrimmedString(job?.metadata?.followUpPhase) === 'reminder' && !campaign.initial_sent_at) {
      return { action: 'skip' };
    }

    return { action: 'send', campaign };
  }

  async function syncFollowUpCampaignMailJobStatus(queryable, job, status, note = '') {
    const campaignId = asTrimmedString(job?.metadata?.followUpCampaignId);
    if (!campaignId) {
      return null;
    }

    const phase = asTrimmedString(job?.metadata?.followUpPhase) === 'reminder' ? 'reminder' : 'initial';

    if (status === 'failed' && phase === 'initial') {
      await archiveQueuedFollowUpCampaignJobs(queryable, campaignId, 'reminder');
    }

    const result = await queryable.query(
      `
        update follow_up_questionnaire_campaigns
        set
          initial_sent_at = case
            when $2 = 'sent' and $3 = 'initial' then coalesce(initial_sent_at, now())
            else initial_sent_at
          end,
          reminder_sent_at = case
            when $2 = 'sent' and $3 = 'reminder' then coalesce(reminder_sent_at, now())
            else reminder_sent_at
          end,
          last_mail_job_id = $4,
          last_error_message = case
            when $2 = 'failed' then $5
            else null
          end
        where id = $1
        returning *
      `,
      [campaignId, status, phase, job.id, asTrimmedString(note) || null]
    );

    if (result.rowCount === 0) {
      return null;
    }

    const sessionId = asTrimmedString(result.rows[0].session_id);
    const campaigns = await loadFollowUpCampaigns(queryable, { sessionId });
    return campaigns.find((candidate) => candidate.id === campaignId) ?? null;
  }

  return {
    buildFollowUpMailExpiry,
    buildFollowUpCampaignMail,
    createOrRefreshFollowUpCampaignsForSession,
    disablePendingFollowUpCampaignsForSession,
    loadFollowUpCampaigns,
    queueFollowUpCampaignManualSend,
    postponeFollowUpCampaign,
    setFollowUpCampaignDisabled,
    markFollowUpCampaignResponded,
    prepareFollowUpCampaignMailJobForDelivery,
    syncFollowUpCampaignMailJobStatus,
  };
}
