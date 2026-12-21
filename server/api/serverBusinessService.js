import { isParticipantAssignment, validateTrainerResources } from './trainerDocumentService.js';
import { toStorableMimeType } from './uploadSecurity.js';
import {
  hasNonEmptyCheckInAnswer,
  hasRequiredCheckInAnswers,
  isFiapEndComplete,
  isFiapStartComplete,
  normalizeFiapEndAnswers,
  normalizeFiapStartAnswers,
} from './fiapUtils.js';

export function createServerBusinessHelpers(deps) {
  const {
    pool,
    crypto,
    EMPTY_ADMIN_TEMPLATES,
    serverTimeZone,
    DOCUMENT_CATEGORIES,
    DOCUMENT_FAMILIES,
    DOCUMENT_SUBCATEGORIES,
    QUESTIONNAIRE_STAGES,
    DOCUMENT_SYSTEM_KINDS,
    DOCUMENT_SOURCE_KINDS,
    DOCUMENT_LIFECYCLE_STAGES,
    DOCUMENT_OUTPUT_ACTIONS,
    QUALIOPI_CRITERION_IDS,
    QUALIOPI_INDICATOR_IDS,
    QUALIOPI_EVIDENCE_STATUSES,
    QUALIOPI_AUDIT_WORKFLOW_STATUSES,
    QUALIOPI_EVIDENCE_SOURCE_KINDS,
    asTrimmedString,
    normalizeStringList,
    normalizeLogin,
    verifyPassword,
    hashPassword,
    normalizeProfessionalProfile,
    normalizeUserSessionRow,
    normalizeUserAccountRow,
    normalizeProgramRow,
    normalizeRegistrationRow,
    getVisitorCategory,
    queueOutboundMailJob,
    triggerOutboundMailProcessing,
    appendActivityLog,
    getPublicBaseUrl,
    buildPublicFollowUpQuestionnaireUrl,
    formatDisplayDate,
    formatLongDateLabel,
    getCurrentDateInTimeZone,
  } = deps;

  function normalizeSiteTextHighlights(value, legacyHighlight = '') {
    if (Array.isArray(value)) {
      return value
        .map((item) => {
          if (!item || typeof item !== 'object') {
            return null;
          }

          const text = asTrimmedString(item.text);
          const tone = item.tone;

          if (!text) {
            return null;
          }

          if (tone !== 'blue' && tone !== 'fire' && tone !== 'emerald' && tone !== 'rose') {
            return { text, tone: 'blue' };
          }

          return { text, tone };
        })
        .filter(Boolean);
    }

    const normalizedLegacyHighlight = asTrimmedString(legacyHighlight);
    return normalizedLegacyHighlight ? [{ text: normalizedLegacyHighlight, tone: 'blue' }] : [];
  }

  function mergeSiteTextHighlights(...groups) {
    const seen = new Set();
    const merged = [];

    groups.forEach((group) => {
      (group ?? []).forEach((item) => {
        const text = asTrimmedString(item?.text);
        if (!text || seen.has(text)) {
          return;
        }

        seen.add(text);
        merged.push({
          text,
          tone: item.tone,
        });
      });
    });

    return merged;
  }

  function clampPercentage(value, fallback = 50) {
    const numericValue = typeof value === 'number' ? value : Number.parseFloat(String(value ?? ''));
    if (!Number.isFinite(numericValue)) {
      return fallback;
    }

    return Math.max(0, Math.min(100, Math.round(numericValue)));
  }

  function normalizeCheckInNonTechnicalCompetencies(value) {
    if (!Array.isArray(value)) {
      return EMPTY_ADMIN_TEMPLATES.checkInNonTechnicalCompetencies;
    }

    return value
      .map((item, index) => {
        if (!item || typeof item !== 'object') {
          return null;
        }

        const id = asTrimmedString(item.id) || EMPTY_ADMIN_TEMPLATES.checkInNonTechnicalCompetencies[index]?.id || '';
        const label =
          asTrimmedString(item.label) || EMPTY_ADMIN_TEMPLATES.checkInNonTechnicalCompetencies[index]?.label || '';

        if (!id || !label) {
          return null;
        }

        return { id, label };
      })
      .filter(Boolean);
  }

  async function loadGlobalAdminTemplates(queryable) {
    const result = await queryable.query(
      `
        select payload
        from admin_templates_state
        where state_key = 'global'
        limit 1
      `
    );

    return result.rowCount === 0 ? EMPTY_ADMIN_TEMPLATES : normalizeAdminTemplatesPayload(result.rows[0].payload);
  }

  function collectRegistrationMailRecipients(registration) {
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
        name: asTrimmedString(name) || null,
      });
    };

    pushRecipient(registration.requesterEmail, registration.requesterName);

    if (Array.isArray(registration.participants)) {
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

    return recipients;
  }

  function buildFollowUpMailExpiry(sessionDate) {
    const rawDate = asTrimmedString(sessionDate);
    if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
      const baseDate = new Date(`${rawDate}T12:00:00Z`);
      if (!Number.isNaN(baseDate.getTime())) {
        baseDate.setUTCDate(baseDate.getUTCDate() + 450);
        return baseDate.toISOString();
      }
    }

    const fallback = new Date();
    fallback.setUTCDate(fallback.getUTCDate() + 365);
    return fallback.toISOString();
  }

  function buildRegistrationDocumentMail(document, program, session, registration, recipient, publicBaseUrl = getPublicBaseUrl()) {
    const subject = `[SIMGHEF] ${document.title} - ${program.title}`;
    const respondentName = asTrimmedString(recipient?.name) || registration.requesterName || '';
    const lines = [];

    if (document.questionnaireStage === 'follow_up') {
      const questionnaireLink = buildPublicFollowUpQuestionnaireUrl(
        {
          programId: registration.programId,
          sessionId: registration.sessionId,
          registrationId: registration.id,
          respondentEmail: recipient?.email,
          respondentName,
          expiresAt: buildFollowUpMailExpiry(session?.date),
        },
        publicBaseUrl
      );

      if (respondentName) {
        lines.push(`Bonjour ${respondentName},`);
        lines.push('');
      }

      lines.push(
        `Vous avez été en formation avec SIMGHEF sur la session « ${program.title} »${session ? ` du ${formatLongDateLabel(session.date)}` : ''}.`
      );
      lines.push(
        'Pour évaluer, à distance, les bénéfices de votre passage chez nous et ce qui a réellement été transféré dans votre pratique, pouvez-vous répondre à quelques questions ?'
      );
      lines.push('');
      lines.push(`Questionnaire : ${questionnaireLink}`);

      if (document.content && document.content.trim()) {
        lines.push('');
        lines.push(document.content.trim());
      } else if (document.description && document.description.trim()) {
        lines.push('');
        lines.push(document.description.trim());
      }

      if (document.externalUrl) {
        lines.push('');
        lines.push(`Support complémentaire : ${document.externalUrl}`);
      }

      lines.push('');
      lines.push('Je vous remercie par avance pour votre retour.');

      return {
        subject: `[SIMGHEF] Questionnaire à distance - ${program.title}`,
        bodyText: lines.join('\n'),
      };
    }

    if (document.content && document.content.trim()) {
      lines.push(document.content.trim());
    } else if (document.description && document.description.trim()) {
      lines.push(document.description.trim());
    } else {
      lines.push(`Votre document "${document.title}" est prêt pour la formation ${program.title}.`);
    }

    lines.push('');
    lines.push(`Formation : ${program.title}`);

    if (session) {
      lines.push(`Session : ${formatDisplayDate(session.date)} · ${session.site}${session.room ? ` · ${session.room}` : ''}`);
    }

    if (registration.requesterName) {
      lines.push(`Demandeur : ${registration.requesterName}`);
    }

    if (document.sourceFile?.fileName) {
      lines.push(`Piece jointe : ${document.sourceFile.fileName}`);
    }

    if (document.externalUrl) {
      lines.push('');
      lines.push(`Lien : ${document.externalUrl}`);
    }

    return {
      subject,
      bodyText: lines.join('\n'),
    };
  }

  function getDeliveryDateForTiming(timing, sessionDate) {
    const match = String(sessionDate ?? '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match || !timing || timing === 'on_registration') {
      return null;
    }

    const baseDate = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0));
    if (Number.isNaN(baseDate.getTime())) {
      return null;
    }

    const targetDate = new Date(baseDate);

    switch (timing) {
      case 'one_month_before':
        targetDate.setUTCMonth(targetDate.getUTCMonth() - 1);
        break;
      case 'j_minus_15':
        targetDate.setUTCDate(targetDate.getUTCDate() - 15);
        break;
      case 'j_minus_7':
        targetDate.setUTCDate(targetDate.getUTCDate() - 7);
        break;
      case 'j_minus_3':
        targetDate.setUTCDate(targetDate.getUTCDate() - 3);
        break;
      case 'j_plus_30':
        targetDate.setUTCDate(targetDate.getUTCDate() + 30);
        break;
      case 'j_plus_90':
        targetDate.setUTCDate(targetDate.getUTCDate() + 90);
        break;
      default:
        return null;
    }

    return targetDate.toISOString().slice(0, 10);
  }

  function buildUserAccountConfirmationMail(account, publicBaseUrl = getPublicBaseUrl()) {
    const accountLink = publicBaseUrl ? `${publicBaseUrl}/compte` : '';

    return {
      subject: 'Confirmation de creation de votre compte SIMGHEF',
      bodyText: [
        `Bonjour ${account.fullName || account.login},`,
        '',
        'Votre compte SIMGHEF a bien ete cree.',
        `Login : ${account.login}`,
        `E-mail : ${account.email}`,
        ...(accountLink ? ['', `Acces a votre compte : ${accountLink}`] : []),
        '',
        'Vous pouvez maintenant vous connecter pour suivre vos inscriptions et vos documents.',
        'Si vous n etes pas a l origine de cette creation, merci de contacter l administration.',
      ].join('\n'),
    };
  }

  function buildUserComplaintMail(account, complaint) {
    const lines = [
      'Une nouvelle réclamation utilisateur a été transmise depuis l’espace compte SIMGHEF.',
      '',
      `Date d envoi : ${new Date().toLocaleString('fr-FR', { timeZone: serverTimeZone })}`,
      `Nom : ${account.fullName || 'Non renseigné'}`,
      `Login : ${account.login}`,
      `E-mail : ${account.email}`,
    ];

    if (account.phone) {
      lines.push(`Téléphone : ${account.phone}`);
    }

    if (account.site || account.service) {
      lines.push(`Structure : ${account.site || ''}${account.site && account.service ? ' · ' : ''}${account.service || ''}`);
    }

    if (complaint.relatedRegistrationLabel) {
      lines.push(`Formation concernée : ${complaint.relatedRegistrationLabel}`);
    }

    lines.push(`Catégorie : ${complaint.category}`);
    lines.push(`Objet : ${complaint.subject}`);
    lines.push('');
    lines.push('Description des faits :');
    lines.push(complaint.description);

    if (complaint.expectedResolution) {
      lines.push('');
      lines.push('Attente ou demande formulée :');
      lines.push(complaint.expectedResolution);
    }

    lines.push('');
    lines.push('Cette réclamation a été envoyée depuis le formulaire compte utilisateur.');

    return {
      subject: `[SIMGHEF] Réclamation utilisateur - ${complaint.subject}`,
      bodyText: lines.join('\n'),
    };
  }

  async function resolveAdministrativeNotificationRecipients(queryable = pool, fallbackEmail = '') {
    const fallback = normalizeLogin(fallbackEmail);
    const result = await queryable.query(
      `
        select username, role, label, email
        from admin_accounts
        where role in ('admin', 'secretary')
          and coalesce(email, '') <> ''
        order by case when role = 'secretary' then 0 else 1 end, username
      `
    );

    const recipients = [];
    const seenEmails = new Set();
    const pushRecipient = (email, name, role) => {
      const normalizedEmail = normalizeLogin(email);
      if (!normalizedEmail || seenEmails.has(normalizedEmail)) {
        return;
      }

      seenEmails.add(normalizedEmail);
      recipients.push({
        email: normalizedEmail,
        name: asTrimmedString(name) || normalizedEmail,
        role: role === 'secretary' ? 'secretary' : 'admin',
      });
    };

    result.rows.forEach((row) => {
      pushRecipient(row.email, row.label || row.username, row.role);
    });

    if (fallback) {
      pushRecipient(fallback, 'Référent SIMGHEF', 'admin');
    }

    return recipients;
  }

  function buildRegistrationCancellationRequestMail({
    programTitle,
    sessionDate,
    sessionSite,
    sessionRoom,
    requesterName,
    requesterEmail,
    requesterPhone,
    participantLabels,
    reason,
    accountLink,
  }) {
    const lines = [
      'Une demande d annulation a été déposée depuis l espace utilisateur SIMGHEF.',
      '',
      `Date d envoi : ${new Date().toLocaleString('fr-FR', { timeZone: serverTimeZone })}`,
      `Demandeur : ${requesterName || requesterEmail || 'Non renseigné'}`,
      `E-mail demandeur : ${requesterEmail || 'Non renseigné'}`,
    ];

    if (requesterPhone) {
      lines.push(`Téléphone demandeur : ${requesterPhone}`);
    }

    lines.push(`Formation : ${programTitle || 'Formation non renseignée'}`);

    if (sessionDate || sessionSite || sessionRoom) {
      lines.push(
        `Session : ${sessionDate || 'Date inconnue'}${sessionSite ? ` · ${sessionSite}` : ''}${sessionRoom ? ` · ${sessionRoom}` : ''}`
      );
    }

    if (participantLabels.length > 0) {
      lines.push(`Participant(s) concerné(s) : ${participantLabels.join(', ')}`);
    }

    if (reason) {
      lines.push('');
      lines.push("Motif d'annulation :");
      lines.push(reason);
    }

    if (accountLink) {
      lines.push('');
      lines.push(`Accès au back-office : ${accountLink}`);
    }

    return {
      subject: `[SIMGHEF] Demande d annulation - ${programTitle || 'Formation'}`,
      bodyText: lines.join('\n'),
    };
  }

  function buildRegistrationManagerApprovalMail({
    programTitle,
    sessionDate,
    sessionSite,
    sessionRoom,
    requesterName,
    requesterEmail,
    requesterPhone,
    managerName,
    participantLabels,
    approvalLink,
    adminLink,
  }) {
    const lines = [];

    if (managerName) {
      lines.push(`Bonjour ${managerName},`);
      lines.push('');
    }

    lines.push("Une demande d'inscription SIMGHEF est en attente de votre validation.");
    lines.push('');
    lines.push(`Formation : ${programTitle || 'Formation non renseignée'}`);

    if (sessionDate || sessionSite || sessionRoom) {
      lines.push(
        `Session : ${sessionDate || 'Date inconnue'}${sessionSite ? ` · ${sessionSite}` : ''}${sessionRoom ? ` · ${sessionRoom}` : ''}`
      );
    }

    if (participantLabels.length > 0) {
      lines.push(`Agent concerné : ${participantLabels.join(', ')}`);
    }

    lines.push(`Demandeur : ${requesterName || requesterEmail || 'Non renseigné'}`);
    lines.push(`E-mail demandeur : ${requesterEmail || 'Non renseigné'}`);

    if (requesterPhone) {
      lines.push(`Téléphone demandeur : ${requesterPhone}`);
    }

    if (approvalLink) {
      lines.push('');
      lines.push(`Valider la demande : ${approvalLink}`);
    }

    if (adminLink) {
      lines.push('');
      lines.push(`Validation possible aussi depuis le back-office : ${adminLink}`);
    }

    lines.push('');
    lines.push("Si vous ne souhaitez pas confirmer cette inscription, ne cliquez pas sur le lien.");

    return {
      subject: `[SIMGHEF] Validation cadre requise - ${programTitle || 'Formation'}`,
      bodyText: lines.join('\n'),
    };
  }

  function buildRegistrationAdministrativeNotificationMail({
    eventKind,
    programTitle,
    sessionDate,
    sessionSite,
    sessionRoom,
    requesterName,
    requesterEmail,
    requesterPhone,
    managerName,
    managerEmail,
    participantLabels,
    workflowStatusLabel,
    adminLink,
  }) {
    const isConfirmation = eventKind === 'confirmed';
    const lines = [
      isConfirmation
        ? "Une demande d'inscription SIMGHEF vient d'être validée."
        : "Une nouvelle demande d'inscription SIMGHEF a été enregistrée.",
      '',
      `Date d'envoi : ${new Date().toLocaleString('fr-FR', { timeZone: serverTimeZone })}`,
      `Formation : ${programTitle || 'Formation non renseignée'}`,
    ];

    if (sessionDate || sessionSite || sessionRoom) {
      lines.push(
        `Session : ${sessionDate || 'Date inconnue'}${sessionSite ? ` · ${sessionSite}` : ''}${sessionRoom ? ` · ${sessionRoom}` : ''}`
      );
    }

    lines.push(`Statut : ${workflowStatusLabel || 'Enregistrée'}`);
    lines.push(`Demandeur : ${requesterName || requesterEmail || 'Non renseigné'}`);
    lines.push(`E-mail demandeur : ${requesterEmail || 'Non renseigné'}`);

    if (requesterPhone) {
      lines.push(`Téléphone demandeur : ${requesterPhone}`);
    }

    if (managerName || managerEmail) {
      lines.push(`Cadre référent : ${managerName || managerEmail}${managerEmail ? ` (${managerEmail})` : ''}`);
    }

    if (participantLabels.length > 0) {
      lines.push(`Participant(s) concerné(s) : ${participantLabels.join(', ')}`);
    }

    if (adminLink) {
      lines.push('');
      lines.push(`Accès au back-office : ${adminLink}`);
    }

    return {
      subject: isConfirmation
        ? `[SIMGHEF] Inscription validée - ${programTitle || 'Formation'}`
        : `[SIMGHEF] Nouvelle demande d'inscription - ${programTitle || 'Formation'}`,
      bodyText: lines.join('\n'),
    };
  }

  async function updateUserAccountById(req, res, accountId) {
    const existingResult = await pool.query(
      `
        select *
        from user_accounts
        where id = $1
        limit 1
      `,
      [accountId]
    );

    if (existingResult.rowCount === 0) {
      res.status(404).json({ ok: false, error: 'user_not_found', message: 'Compte introuvable.' });
      return;
    }

    const existing = existingResult.rows[0];
    const login = normalizeLogin(req.body?.login ?? existing.login);
    const email = normalizeLogin(req.body?.email ?? existing.email);
    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : existing.full_name;
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : existing.phone ?? '';
    const site = typeof req.body?.site === 'string' ? req.body.site.trim() : existing.site ?? '';
    const service = typeof req.body?.service === 'string' ? req.body.service.trim() : existing.service ?? '';
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const hasProfessionalProfileField = Object.prototype.hasOwnProperty.call(req.body ?? {}, 'professionalProfile');
    const professionalProfile = hasProfessionalProfileField
      ? getNormalizedProfessionalProfileFromBody(req.body)
      : normalizeProfessionalProfile(existing.professional_profile);

    if (!login || !email || !fullName) {
      res.status(400).json({
        ok: false,
        error: 'invalid_user_payload',
        message: 'Merci de renseigner un login, un e-mail et un nom.',
      });
      return;
    }

    if (password && password.length < 8) {
      res.status(400).json({
        ok: false,
        error: 'invalid_password',
        message: 'Le mot de passe doit contenir au moins 8 caracteres.',
      });
      return;
    }

    if (password) {
      if (!currentPassword) {
        res.status(400).json({
          ok: false,
          error: 'missing_current_password',
          message: 'Merci de renseigner votre mot de passe actuel pour le modifier.',
        });
        return;
      }

      if (!verifyPassword(currentPassword, existing.password_hash)) {
        res.status(403).json({
          ok: false,
          error: 'invalid_current_password',
          message: 'Le mot de passe actuel est incorrect.',
        });
        return;
      }
    }

    try {
      const result = await pool.query(
        `
          update user_accounts
          set
            login = $2,
            email = $3,
            full_name = $4,
            phone = $5,
            site = $6,
            service = $7,
            professional_profile = $8::jsonb,
            password_hash = case when $9 = '' then password_hash else $10 end,
            reset_token = case when $9 = '' then reset_token else null end,
            reset_token_expires_at = case when $9 = '' then reset_token_expires_at else null end
          where id = $1
          returning id, login, email, full_name, phone, site, service, professional_profile, account_role, created_at
        `,
        [
          accountId,
          login,
          email,
          fullName,
          phone,
          site,
          service,
          professionalProfile ? JSON.stringify(professionalProfile) : null,
          password,
          password ? hashPassword(password) : '',
        ]
      );

      res.json({
        ok: true,
        session: normalizeUserSessionRow(result.rows[0]),
        account: normalizeUserAccountRow(result.rows[0]),
      });

      void appendActivityLog(pool, {
        actorRole: 'user',
        actorLabel: result.rows[0].login,
        actionKey: 'user_account_updated',
        targetType: 'user_account',
        targetId: result.rows[0].id,
        targetLabel: result.rows[0].full_name || result.rows[0].email,
        details: {
          passwordUpdated: password.length > 0,
        },
      }).catch((activityError) => console.error('activity_log_error', activityError));
    } catch (error) {
      if (error.code === '23505') {
        res.status(409).json({
          ok: false,
          error: 'user_already_exists',
          message: 'Un compte existe deja avec ce login ou cet e-mail.',
        });
        return;
      }

      throw error;
    }
  }

  function getRegistrationWorkflowMailLabel(workflowStatus) {
    switch (workflowStatus) {
      case 'confirmed':
        return 'Confirmee';
      case 'pending_manager_approval':
        return 'En attente du cadre';
      case 'pending_head_validation':
        return 'A valider par le chef de service/pole';
      default:
        return 'Enregistree';
    }
  }

  function buildRegistrationStatusMail(program, session, registration, eventKind, publicBaseUrl = getPublicBaseUrl()) {
    const formationLink = publicBaseUrl && program?.slug ? `${publicBaseUrl}/formation/${encodeURIComponent(program.slug)}` : '';
    const participantCount =
      Array.isArray(registration.participants)
        ? Math.max(
            registration.participants.filter((participant) => participant?.cancellationStatus !== 'approved').length,
            1
          )
        : 1;
    const requesterLabel = registration.requesterName || registration.requesterEmail;
    const sessionLabel = session
      ? `${formatDisplayDate(session.date)}${session.startTime ? ` · ${session.startTime}` : ''}${session.endTime ? ` - ${session.endTime}` : ''}`
      : '';
    const statusLabel = getRegistrationWorkflowMailLabel(registration.workflowStatus);

    const introLines =
      eventKind === 'confirmed'
        ? [
            'Votre inscription est maintenant confirmee.',
            'Vous etes attendu(e) sur cette session selon les informations ci-dessous.',
          ]
        : registration.workflowStatus === 'confirmed'
          ? [
              'Votre inscription a bien ete enregistree et elle est deja confirmee.',
              'Vous trouverez ci-dessous le recapitulatif de votre inscription.',
            ]
          : registration.workflowStatus === 'pending_manager_approval'
            ? [
                'Votre demande d inscription a bien ete enregistree.',
                'Elle est maintenant en attente de validation par le cadre.',
              ]
            : [
                'Votre demande d inscription a bien ete enregistree.',
                'Elle doit encore etre validee par le chef de service/pole.',
              ];

    const lines = [];

    if (requesterLabel) {
      lines.push(`Bonjour ${requesterLabel},`);
      lines.push('');
    }

    lines.push(...introLines);
    lines.push('');
    lines.push(`Formation : ${program?.title || registration.programId}`);

    if (sessionLabel) {
      lines.push(`Session : ${sessionLabel}`);
    }

    if (session?.site || session?.room) {
      lines.push(`Lieu : ${session?.site || ''}${session?.room ? ` · ${session.room}` : ''}`);
    }

    lines.push(`Statut actuel : ${statusLabel}`);
    lines.push(`Participants concernes : ${participantCount}`);
    if (registration.profile?.isManager && Array.isArray(registration.participants)) {
      const participantLabels = registration.participants
        .filter((participant) => participant?.cancellationStatus !== 'approved')
        .map((participant) => `${participant?.firstName || ''} ${participant?.lastName || ''}`.trim())
        .filter(Boolean);
      if (participantLabels.length > 0) {
        lines.push(`Personnes inscrites : ${participantLabels.join(', ')}`);
      }
    }

    if (formationLink) {
      lines.push('');
      lines.push(`Programme : ${formationLink}`);
    }

    if (program?.contactEmail || program?.contactPhone) {
      lines.push('');
      lines.push(
        `Contact : ${program.contactEmail || ''}${program.contactEmail && program.contactPhone ? ' · ' : ''}${program.contactPhone || ''}`
      );
    }

    lines.push('');
    lines.push('Merci pour votre inscription.');

    return {
      subject:
        eventKind === 'confirmed' || registration.workflowStatus === 'confirmed'
          ? `Confirmation de votre inscription SIMGHEF - ${program?.title || 'Formation'}`
          : `Votre demande d inscription SIMGHEF a bien ete enregistree - ${program?.title || 'Formation'}`,
      bodyText: lines.join('\n'),
    };
  }

  async function queueRegistrationStatusMailJob(queryable, registration, eventKind, publicBaseUrl = getPublicBaseUrl()) {
    const recipientEmail = normalizeLogin(registration.requesterEmail);
    if (!recipientEmail) {
      return null;
    }

    const program = await fetchProgramWithSessions(queryable, registration.programId);
    if (!program) {
      return null;
    }

    const session = Array.isArray(program.sessions)
      ? program.sessions.find((candidate) => candidate.id === registration.sessionId) ?? null
      : null;

    const mail = buildRegistrationStatusMail(program, session, registration, eventKind, publicBaseUrl);
    const queuedJob = await queueOutboundMailJob(queryable, {
      jobKind: 'manual',
      recipientEmail,
      recipientName: registration.requesterName || null,
      subject: mail.subject,
      bodyText: mail.bodyText,
      relatedUserId: registration.requesterUserId || null,
      relatedProgramId: registration.programId,
      relatedSessionId: registration.sessionId,
      status: 'queued',
      idempotencyKey: `registration_status:${registration.id}:${eventKind}:${recipientEmail}`,
      metadata: {
        kind: eventKind === 'confirmed' ? 'registration_confirmed' : 'registration_submitted',
        registrationId: registration.id,
        workflowStatus: registration.workflowStatus,
      },
    });

    await appendActivityLog(queryable, {
      actorRole: 'system',
      actorLabel: 'Serveur mail',
      actionKey: 'mail_job_queued',
      targetType: 'outbound_mail_job',
      targetId: queuedJob.id,
      targetLabel: recipientEmail,
      details: {
        jobKind: queuedJob.jobKind,
        status: queuedJob.status,
        kind: eventKind === 'confirmed' ? 'registration_confirmed' : 'registration_submitted',
        registrationId: registration.id,
      },
    }).catch((activityError) => console.error('activity_log_error', activityError));

    if (queryable === pool) triggerOutboundMailProcessing();

    return queuedJob;
  }

  async function queueRegistrationLifecycleMailJobs(
    queryable,
    registration,
    actor,
    publicBaseUrl = getPublicBaseUrl()
  ) {
    if (registration.workflowStatus !== 'confirmed') {
      return [];
    }

    const [program, templates] = await Promise.all([
      fetchProgramWithSessions(queryable, registration.programId),
      loadGlobalAdminTemplates(queryable),
    ]);

    if (!program) {
      return [];
    }

    const session = Array.isArray(program.sessions)
      ? program.sessions.find((candidate) => candidate.id === registration.sessionId) ?? null
      : null;

    const recipients = collectRegistrationMailRecipients(registration);
    if (recipients.length === 0) {
      return [];
    }

    const documentsById = new Map(
      (Array.isArray(templates.documents) ? templates.documents : []).map((document) => [document.id, document])
    );

    const queuedJobs = [];
    for (const assignment of Array.isArray(program.documentAssignments) ? program.documentAssignments : []) {
      if (!isParticipantAssignment(assignment) || assignment?.sendByEmail !== true) {
        continue;
      }

      const document = documentsById.get(assignment.documentId);
      if (!document) {
        continue;
      }

      const milestoneTimings =
        Array.isArray(assignment.deliveryTimings) && assignment.deliveryTimings.length > 0
          ? assignment.deliveryTimings
          : [null];

      for (const timing of milestoneTimings) {
        const targetDate =
          assignment.stage === 'day_of_training'
            ? session?.date || null
            : getDeliveryDateForTiming(timing, session?.date || '');

        for (const recipient of recipients) {
          const mail = buildRegistrationDocumentMail(document, program, session, registration, recipient, publicBaseUrl);
          const queuedJob = await queueOutboundMailJob(queryable, {
            jobKind: 'document_delivery',
            recipientEmail: recipient.email,
            recipientName: recipient.name,
            subject: mail.subject,
            bodyText: mail.bodyText,
            relatedUserId: registration.requesterUserId || null,
            relatedProgramId: registration.programId,
            relatedSessionId: registration.sessionId,
            status: 'queued',
            idempotencyKey: `document_delivery:${registration.id}:${document.id}:${assignment.stage}:${timing || 'immediate'}:${recipient.email}`,
            metadata: {
              registrationId: registration.id,
              documentId: document.id,
              documentTitle: document.title,
              sourceAssetId: document.sourceFile?.assetId,
              sourceFileUrl: document.sourceFile?.url,
              sourceFileName: document.sourceFile?.fileName,
              sourceFileMimeType: document.sourceFile?.mimeType,
              stage: assignment.stage,
              timing: timing || undefined,
              targetDate,
              actorRole: actor.role,
              actorLabel: actor.label,
            },
          });

          queuedJobs.push(queuedJob);
        }
      }
    }

    if (queuedJobs.length > 0) {
      await appendActivityLog(queryable, {
        actorRole: 'system',
        actorLabel: 'Serveur mail',
        actionKey: 'mail_job_queued',
        targetType: 'outbound_mail_job',
        targetId: queuedJobs[0].id,
        targetLabel: registration.requesterName || registration.requesterEmail || registration.id,
        details: {
          jobKind: 'document_delivery',
          recipientCount: queuedJobs.length,
          relatedProgramId: registration.programId,
          relatedSessionId: registration.sessionId,
          registrationId: registration.id,
        },
      }).catch((activityError) => console.error('activity_log_error', activityError));

      if (queryable === pool) triggerOutboundMailProcessing();
    }

    return queuedJobs;
  }

  function inferDocumentClassification(document) {
    if (document && DOCUMENT_FAMILIES.has(document.family) && DOCUMENT_SUBCATEGORIES.has(document.subcategory)) {
      return {
        family: document.family,
        subcategory: document.subcategory,
      };
    }

    if (
      document?.systemKind === 'attendance_certificate' ||
      document?.systemKind === 'attendance_sheet' ||
      document?.category === 'image_rights'
    ) {
      return { family: 'administrative', subcategory: 'certificates' };
    }

    if (document?.category === 'participant_information') {
      return { family: 'administrative', subcategory: 'participant_convocation' };
    }

    if (document?.questionnaireStage === 'pre_test') {
      return { family: 'pedagogical', subcategory: 'pre_test' };
    }

    if (document?.questionnaireStage === 'post_test' || document?.questionnaireStage === 'satisfaction') {
      return { family: 'pedagogical', subcategory: 'post_test' };
    }

    if (document?.category === 'remote_evaluation' || document?.questionnaireStage === 'follow_up') {
      return { family: 'pedagogical', subcategory: 'remote_evaluation' };
    }

    return { family: 'pedagogical', subcategory: 'teaching_booklet' };
  }

  function inferDocumentCategory(document, classification) {
    if (DOCUMENT_CATEGORIES.has(document?.category)) {
      return document.category;
    }

    if (classification.subcategory === 'pre_test' || classification.subcategory === 'post_test') {
      return 'questionnaire_link';
    }

    if (classification.subcategory === 'remote_evaluation') {
      return document?.externalUrl ? 'questionnaire_link' : 'remote_evaluation';
    }

    if (
      classification.subcategory === 'participant_convocation' ||
      classification.subcategory === 'day_of_candidate_forms' ||
      classification.subcategory === 'additional_administrative_support'
    ) {
      return 'participant_information';
    }

    if (classification.subcategory === 'certificates') {
      return document?.systemKind || document?.category === 'image_rights'
        ? document?.category === 'image_rights'
          ? 'image_rights'
          : 'participant_information'
        : 'participant_information';
    }

    return 'pedagogical_support';
  }

  function normalizeDocumentSourceFile(value) {
    if (!value || typeof value !== 'object') {
      return undefined;
    }

    const kind = DOCUMENT_SOURCE_KINDS.has(value.kind) ? value.kind : 'static_pdf';
    const url = asTrimmedString(value.url);
    const fileName = asTrimmedString(value.fileName);

    if (!url || !fileName) {
      return undefined;
    }

    const size = typeof value.size === 'number' && Number.isFinite(value.size) ? value.size : undefined;

    return {
      assetId: asTrimmedString(value.assetId) || undefined,
      kind,
      url,
      fileName,
      mimeType: asTrimmedString(value.mimeType) || undefined,
      size,
      mergeFields: normalizeStringList(value.mergeFields),
      candidateInputFields: normalizeStringList(value.candidateInputFields),
      candidateInputNote: asTrimmedString(value.candidateInputNote) || undefined,
    };
  }

  function normalizeDocumentTemplatePayload(value) {
    if (!value || typeof value !== 'object') {
      return null;
    }

    const id = asTrimmedString(value.id);
    const title = asTrimmedString(value.title);

    if (!id || !title) {
      return null;
    }

    const classification = inferDocumentClassification(value);
    const category = inferDocumentCategory(value, classification);
    const questionnaireStage = QUESTIONNAIRE_STAGES.has(value.questionnaireStage)
      ? value.questionnaireStage
      : undefined;
    const systemKind = DOCUMENT_SYSTEM_KINDS.has(value.systemKind) ? value.systemKind : undefined;
    const sourceFile = normalizeDocumentSourceFile(value.sourceFile);

    return {
      id,
      title,
      category,
      family: classification.family,
      subcategory: classification.subcategory,
      description: asTrimmedString(value.description),
      content: typeof value.content === 'string' ? value.content : '',
      externalUrl: asTrimmedString(value.externalUrl) || undefined,
      questionnaireStage,
      systemKind,
      sourceFile,
      usageStages: Array.isArray(value.usageStages)
        ? value.usageStages.filter((item) => DOCUMENT_LIFECYCLE_STAGES.has(item))
        : undefined,
      outputActions: Array.isArray(value.outputActions)
        ? value.outputActions.filter((item) => DOCUMENT_OUTPUT_ACTIONS.has(item))
        : undefined,
    };
  }

  function normalizeGeneratedDocumentAppearanceSettings(value) {
    const settingsPayload = value && typeof value === 'object' ? value : {};

    return Object.fromEntries(
      Object.entries(EMPTY_ADMIN_TEMPLATES.generatedDocumentSettings).map(([documentKind, defaults]) => {
        const candidate =
          settingsPayload[documentKind] && typeof settingsPayload[documentKind] === 'object'
            ? settingsPayload[documentKind]
            : {};

        return [
          documentKind,
          {
            includeDocumentTitle:
              typeof candidate.includeDocumentTitle === 'boolean'
                ? candidate.includeDocumentTitle
                : defaults.includeDocumentTitle,
            includeCenterHeader:
              typeof candidate.includeCenterHeader === 'boolean'
                ? candidate.includeCenterHeader
                : defaults.includeCenterHeader,
            includeCenterLogo:
              typeof candidate.includeCenterLogo === 'boolean'
                ? candidate.includeCenterLogo
                : defaults.includeCenterLogo,
            includeSignatory:
              typeof candidate.includeSignatory === 'boolean'
                ? candidate.includeSignatory
                : defaults.includeSignatory,
            includeSignatorySignature:
              typeof candidate.includeSignatorySignature === 'boolean'
                ? candidate.includeSignatorySignature
                : defaults.includeSignatorySignature,
            includeCenterStamp:
              typeof candidate.includeCenterStamp === 'boolean'
                ? candidate.includeCenterStamp
                : defaults.includeCenterStamp,
          },
        ];
      })
    );
  }

  function normalizeCandidateQuestionnaireOptions(value, fallbackOptions) {
    if (!Array.isArray(value)) {
      return fallbackOptions;
    }

    const normalizedOptions = value
      .map((item, index) => {
        if (!item || typeof item !== 'object') {
          return null;
        }

        const fallback = fallbackOptions[index];
        const id = asTrimmedString(item.id) || fallback?.id || `option-${index + 1}`;
        const label = asTrimmedString(item.label) || fallback?.label || '';
        const optionValue = asTrimmedString(item.value) || fallback?.value || id;
        const score =
          typeof item.score === 'number' && Number.isFinite(item.score)
            ? item.score
            : fallback?.score ?? 0;

        if (!label) {
          return null;
        }

        return {
          id,
          label,
          value: optionValue,
          score,
        };
      })
      .filter((item) => item !== null);

    return normalizedOptions.length > 0 ? normalizedOptions : fallbackOptions;
  }

  const legacyGenericSatisfactionQuestionIds = new Set([
    'topics_quality',
    'topics_relevance',
    'duration_quality',
    'breaks_quality',
    'trainers_expertise',
    'animation_quality',
    'learning_pace',
    'transferability',
    'overall',
    'most_appreciated',
    'improvements',
  ]);

  function isLegacyGenericSatisfactionQuestionnaire(value) {
    if (!value || typeof value !== 'object') {
      return false;
    }

    const questions = Array.isArray(value.questions) ? value.questions : [];
    if (questions.length !== legacyGenericSatisfactionQuestionIds.size) {
      return false;
    }

    const ids = questions
      .map((question) =>
        question && typeof question === 'object' && asTrimmedString(question.id) ? asTrimmedString(question.id) : ''
      )
      .filter(Boolean);

    return (
      ids.length === legacyGenericSatisfactionQuestionIds.size &&
      ids.every((id) => legacyGenericSatisfactionQuestionIds.has(id))
    );
  }

  function normalizeCandidateQuestionnaireDefinition(stage, value) {
    const fallback = EMPTY_ADMIN_TEMPLATES.candidateQuestionnaires[stage];
    const payload = value && typeof value === 'object' ? value : {};
    const useUpdatedGenericSatisfaction =
      stage === 'satisfaction' && isLegacyGenericSatisfactionQuestionnaire(payload);
    const questions = useUpdatedGenericSatisfaction
      ? fallback.questions
      : Array.isArray(payload.questions)
        ? payload.questions
        : [];
    const scaleStyle =
      payload.scaleStyle === 'numbers' ||
      payload.scaleStyle === 'hearts' ||
      payload.scaleStyle === 'stars' ||
      payload.scaleStyle === 'dots'
        ? payload.scaleStyle
        : fallback.scaleStyle;

    return {
      stage: fallback.stage,
      enabled: payload.enabled !== false,
      title: !useUpdatedGenericSatisfaction && asTrimmedString(payload.title) ? asTrimmedString(payload.title) : fallback.title,
      description:
        !useUpdatedGenericSatisfaction && asTrimmedString(payload.description)
          ? asTrimmedString(payload.description)
          : fallback.description,
      scaleStyle,
      scoringMode: payload.scoringMode === 'sum' ? 'sum' : fallback.scoringMode,
      questions: questions
        .map((question, index) => {
          if (!question || typeof question !== 'object') {
            return null;
          }

          const fallbackQuestion = fallback.questions[index];
          const id =
            asTrimmedString(question.id) || fallbackQuestion?.id || `${stage}-question-${index + 1}`;
          const prompt = asTrimmedString(question.prompt) || fallbackQuestion?.prompt || '';
          const kind =
            question.kind === 'text'
              ? 'text'
              : question.kind === 'multiple_choice'
                ? 'multiple_choice'
                : 'single_choice';
          const evaluationMode =
            kind !== 'text' && question.evaluationMode === 'knowledge_check'
              ? 'knowledge_check'
              : fallbackQuestion?.evaluationMode === 'knowledge_check' && kind !== 'text'
                ? 'knowledge_check'
                : 'self_assessment';
          const audience =
            kind !== 'text' && evaluationMode === 'knowledge_check'
              ? question.audience === 'medical' || question.audience === 'paramedical'
                ? question.audience
                : fallbackQuestion?.audience === 'medical' || fallbackQuestion?.audience === 'paramedical'
                  ? fallbackQuestion.audience
                  : 'all'
              : 'all';
          const options =
            kind !== 'text'
              ? normalizeCandidateQuestionnaireOptions(question.options, fallbackQuestion?.options || [])
              : [];
          const normalizedCorrectOptionValue =
            evaluationMode === 'knowledge_check' && kind === 'single_choice'
              ? asTrimmedString(question.correctOptionValue) ||
                fallbackQuestion?.correctOptionValue ||
                options[0]?.value ||
                ''
              : '';
          const correctOptionValue =
            evaluationMode === 'knowledge_check' &&
            kind === 'single_choice' &&
            options.some((option) => option.value === normalizedCorrectOptionValue)
              ? normalizedCorrectOptionValue
              : evaluationMode === 'knowledge_check' && kind === 'single_choice'
                ? options[0]?.value || ''
                : '';
          const correctOptionValues =
            evaluationMode === 'knowledge_check' && kind === 'multiple_choice'
              ? Array.from(
                  new Set(
                    (
                      Array.isArray(question.correctOptionValues)
                        ? question.correctOptionValues
                        : asTrimmedString(question.correctOptionValue)
                          ? [question.correctOptionValue]
                      : Array.isArray(fallbackQuestion?.correctOptionValues)
                          ? fallbackQuestion.correctOptionValues
                          : asTrimmedString(fallbackQuestion?.correctOptionValue)
                            ? [fallbackQuestion.correctOptionValue]
                          : []
                    )
                      .map((value) => asTrimmedString(value))
                      .filter((value) => value && options.some((option) => option.value === value))
                  )
                )
              : [];

          if (!prompt) {
            return null;
          }

          return {
            id,
            prompt,
            description: asTrimmedString(question.description) || fallbackQuestion?.description || '',
            kind,
            evaluationMode,
            audience,
            required: question.required !== false,
            placeholder: asTrimmedString(question.placeholder) || fallbackQuestion?.placeholder || '',
            options,
            correctOptionValue,
            correctOptionValues,
            correctionExplanation:
              evaluationMode === 'knowledge_check'
                ? asTrimmedString(question.correctionExplanation) ||
                  fallbackQuestion?.correctionExplanation ||
                  ''
                : '',
          };
        })
        .filter((item) => item !== null),
    };
  }

  function normalizeAdminTemplatesPayload(value) {
    const payload = value && typeof value === 'object' ? value : {};
    const siteHome = payload.siteHome && typeof payload.siteHome === 'object' ? payload.siteHome : {};
    const siteMedia = payload.siteMedia && typeof payload.siteMedia === 'object' ? payload.siteMedia : {};
    const landingCarouselImages = Array.isArray(siteMedia.landingCarouselImages)
      ? EMPTY_ADMIN_TEMPLATES.siteMedia.landingCarouselImages.map((fallback, index) => {
          const candidate =
            siteMedia.landingCarouselImages[index] && typeof siteMedia.landingCarouselImages[index] === 'object'
              ? siteMedia.landingCarouselImages[index]
              : {};

          return {
            url: asTrimmedString(candidate.url) || fallback.url,
            alt: asTrimmedString(candidate.alt) || fallback.alt,
            eyebrow: asTrimmedString(candidate.eyebrow) || fallback.eyebrow || '',
            caption: asTrimmedString(candidate.caption) || fallback.caption || '',
          };
        })
      : EMPTY_ADMIN_TEMPLATES.siteMedia.landingCarouselImages;
    const siteEvent = payload.siteEvent && typeof payload.siteEvent === 'object' ? payload.siteEvent : {};
    const eventHeroImage = siteEvent.heroImage && typeof siteEvent.heroImage === 'object' ? siteEvent.heroImage : {};
    const eventSupportingImages = Array.isArray(siteEvent.supportingImages)
      ? EMPTY_ADMIN_TEMPLATES.siteEvent.supportingImages.map((fallback, index) => {
          const candidate =
            siteEvent.supportingImages[index] && typeof siteEvent.supportingImages[index] === 'object'
              ? siteEvent.supportingImages[index]
              : {};

          return {
            url: asTrimmedString(candidate.url) || fallback.url,
            alt: asTrimmedString(candidate.alt) || fallback.alt,
            eyebrow: asTrimmedString(candidate.eyebrow) || fallback.eyebrow || '',
            caption: asTrimmedString(candidate.caption) || fallback.caption || '',
          };
        })
      : EMPTY_ADMIN_TEMPLATES.siteEvent.supportingImages;
    const eventHistoryItems = Array.isArray(siteEvent.historyItems)
      ? EMPTY_ADMIN_TEMPLATES.siteEvent.historyItems.map((fallback, index) => {
          const candidate =
            siteEvent.historyItems[index] && typeof siteEvent.historyItems[index] === 'object'
              ? siteEvent.historyItems[index]
              : {};
          const imageCandidate = candidate.image && typeof candidate.image === 'object' ? candidate.image : {};

          return {
            title: asTrimmedString(candidate.title) || fallback.title,
            dateLabel: asTrimmedString(candidate.dateLabel) || fallback.dateLabel,
            contextLabel: asTrimmedString(candidate.contextLabel) || fallback.contextLabel,
            description: asTrimmedString(candidate.description) || fallback.description,
            linkLabel: asTrimmedString(candidate.linkLabel) || fallback.linkLabel,
            linkUrl: asTrimmedString(candidate.linkUrl),
            image: {
              url: asTrimmedString(imageCandidate.url) || fallback.image.url,
              alt: asTrimmedString(imageCandidate.alt) || fallback.image.alt,
            },
          };
        })
      : EMPTY_ADMIN_TEMPLATES.siteEvent.historyItems;
    const siteResults = payload.siteResults && typeof payload.siteResults === 'object' ? payload.siteResults : {};
    const satisfactionMetric =
      siteResults.satisfactionMetric && typeof siteResults.satisfactionMetric === 'object'
        ? siteResults.satisfactionMetric
        : {};
    const trainedPeopleMetric =
      siteResults.trainedPeopleMetric && typeof siteResults.trainedPeopleMetric === 'object'
        ? siteResults.trainedPeopleMetric
        : {};
    const qualityHighlights = Array.isArray(siteResults.qualityHighlights)
      ? EMPTY_ADMIN_TEMPLATES.siteResults.qualityHighlights.map(
          (fallback, index) => asTrimmedString(siteResults.qualityHighlights[index]) || fallback
        )
      : EMPTY_ADMIN_TEMPLATES.siteResults.qualityHighlights;
    const testimonials = Array.isArray(siteResults.testimonials)
      ? EMPTY_ADMIN_TEMPLATES.siteResults.testimonials.map((fallback, index) => {
          const candidate =
            siteResults.testimonials[index] && typeof siteResults.testimonials[index] === 'object'
              ? siteResults.testimonials[index]
              : {};

          return {
            quote: asTrimmedString(candidate.quote) || fallback.quote,
            author: asTrimmedString(candidate.author) || fallback.author,
            role: asTrimmedString(candidate.role) || fallback.role,
          };
        })
      : EMPTY_ADMIN_TEMPLATES.siteResults.testimonials;
    const candidateQuestionnairesPayload =
      payload.candidateQuestionnaires && typeof payload.candidateQuestionnaires === 'object'
        ? payload.candidateQuestionnaires
        : {};
    const checkInNonTechnicalCompetencies = normalizeCheckInNonTechnicalCompetencies(
      payload.checkInNonTechnicalCompetencies
    );
    const documents = Array.isArray(payload.documents)
      ? payload.documents
          .map(normalizeDocumentTemplatePayload)
          .filter((item) => item !== null)
          .sort((left, right) => left.title.localeCompare(right.title))
      : [];

    return {
      attendanceCertificate: typeof payload.attendanceCertificate === 'string' ? payload.attendanceCertificate : '',
      attendanceSheetTemplate: typeof payload.attendanceSheetTemplate === 'string' ? payload.attendanceSheetTemplate : '',
      certificateReference: asTrimmedString(payload.certificateReference),
      signatoryName: asTrimmedString(payload.signatoryName),
      signatoryTitle: asTrimmedString(payload.signatoryTitle),
      centerSignatureDataUrl:
        typeof payload.centerSignatureDataUrl === 'string' ? payload.centerSignatureDataUrl : '',
      signatorySignatureDataUrl:
        typeof payload.signatorySignatureDataUrl === 'string' ? payload.signatorySignatureDataUrl : '',
      centerStampDataUrl: typeof payload.centerStampDataUrl === 'string' ? payload.centerStampDataUrl : '',
      generatedDocumentSettings: normalizeGeneratedDocumentAppearanceSettings(payload.generatedDocumentSettings),
      siteHome: {
        heroBadge: asTrimmedString(siteHome.heroBadge) || EMPTY_ADMIN_TEMPLATES.siteHome.heroBadge,
        heroTitle:
          asTrimmedString(siteHome.heroTitle) ||
          [
            asTrimmedString(siteHome.heroTitleLine1) || EMPTY_ADMIN_TEMPLATES.siteHome.heroTitleLine1,
            asTrimmedString(siteHome.heroTitleLine2) || EMPTY_ADMIN_TEMPLATES.siteHome.heroTitleLine2,
          ]
            .filter(Boolean)
            .join('\n'),
        heroTitleHighlights: (() => {
          const directHighlights = normalizeSiteTextHighlights(siteHome.heroTitleHighlights);
          if (directHighlights.length > 0) {
            return directHighlights;
          }

          return mergeSiteTextHighlights(
            normalizeSiteTextHighlights(
              siteHome.heroTitleLine1Highlights,
              typeof siteHome.heroTitleLine1Highlight === 'string'
                ? siteHome.heroTitleLine1Highlight
                : EMPTY_ADMIN_TEMPLATES.siteHome.heroTitleLine1Highlight
            ),
            normalizeSiteTextHighlights(
              siteHome.heroTitleLine2Highlights,
              typeof siteHome.heroTitleLine2Highlight === 'string'
                ? siteHome.heroTitleLine2Highlight
                : EMPTY_ADMIN_TEMPLATES.siteHome.heroTitleLine2Highlight
            )
          );
        })(),
        heroTitleLine1: asTrimmedString(siteHome.heroTitleLine1) || EMPTY_ADMIN_TEMPLATES.siteHome.heroTitleLine1,
        heroTitleLine1Highlight:
          typeof siteHome.heroTitleLine1Highlight === 'string'
            ? siteHome.heroTitleLine1Highlight
            : EMPTY_ADMIN_TEMPLATES.siteHome.heroTitleLine1Highlight,
        heroTitleLine1Highlights: normalizeSiteTextHighlights(
          siteHome.heroTitleLine1Highlights,
          typeof siteHome.heroTitleLine1Highlight === 'string'
            ? siteHome.heroTitleLine1Highlight
            : EMPTY_ADMIN_TEMPLATES.siteHome.heroTitleLine1Highlight
        ),
        heroTitleLine2: asTrimmedString(siteHome.heroTitleLine2) || EMPTY_ADMIN_TEMPLATES.siteHome.heroTitleLine2,
        heroTitleLine2Highlight:
          typeof siteHome.heroTitleLine2Highlight === 'string'
            ? siteHome.heroTitleLine2Highlight
            : EMPTY_ADMIN_TEMPLATES.siteHome.heroTitleLine2Highlight,
        heroTitleLine2Highlights: normalizeSiteTextHighlights(
          siteHome.heroTitleLine2Highlights,
          typeof siteHome.heroTitleLine2Highlight === 'string'
            ? siteHome.heroTitleLine2Highlight
            : EMPTY_ADMIN_TEMPLATES.siteHome.heroTitleLine2Highlight
        ),
        heroSubtitle: asTrimmedString(siteHome.heroSubtitle) || EMPTY_ADMIN_TEMPLATES.siteHome.heroSubtitle,
        domainsEyebrow: asTrimmedString(siteHome.domainsEyebrow) || EMPTY_ADMIN_TEMPLATES.siteHome.domainsEyebrow,
        domainsTitle: asTrimmedString(siteHome.domainsTitle) || EMPTY_ADMIN_TEMPLATES.siteHome.domainsTitle,
        whyEyebrow: asTrimmedString(siteHome.whyEyebrow) || EMPTY_ADMIN_TEMPLATES.siteHome.whyEyebrow,
        whyTitle: asTrimmedString(siteHome.whyTitle) || EMPTY_ADMIN_TEMPLATES.siteHome.whyTitle,
        whyDescription: asTrimmedString(siteHome.whyDescription) || EMPTY_ADMIN_TEMPLATES.siteHome.whyDescription,
        experienceEyebrow:
          asTrimmedString(siteHome.experienceEyebrow) || EMPTY_ADMIN_TEMPLATES.siteHome.experienceEyebrow,
        experienceTitle: asTrimmedString(siteHome.experienceTitle) || EMPTY_ADMIN_TEMPLATES.siteHome.experienceTitle,
        experienceDescription:
          asTrimmedString(siteHome.experienceDescription) || EMPTY_ADMIN_TEMPLATES.siteHome.experienceDescription,
        experienceDescriptionSecondary:
          asTrimmedString(siteHome.experienceDescriptionSecondary) ||
          EMPTY_ADMIN_TEMPLATES.siteHome.experienceDescriptionSecondary,
        experienceBadgeEyebrow:
          asTrimmedString(siteHome.experienceBadgeEyebrow) || EMPTY_ADMIN_TEMPLATES.siteHome.experienceBadgeEyebrow,
        experienceBadgeText:
          asTrimmedString(siteHome.experienceBadgeText) || EMPTY_ADMIN_TEMPLATES.siteHome.experienceBadgeText,
        contactEyebrow: asTrimmedString(siteHome.contactEyebrow) || EMPTY_ADMIN_TEMPLATES.siteHome.contactEyebrow,
        contactTitle: asTrimmedString(siteHome.contactTitle) || EMPTY_ADMIN_TEMPLATES.siteHome.contactTitle,
        contactTitleHighlights: normalizeSiteTextHighlights(siteHome.contactTitleHighlights),
        contactDescription:
          asTrimmedString(siteHome.contactDescription) || EMPTY_ADMIN_TEMPLATES.siteHome.contactDescription,
        contactEmail: asTrimmedString(siteHome.contactEmail) || EMPTY_ADMIN_TEMPLATES.siteHome.contactEmail,
        contactPhone: asTrimmedString(siteHome.contactPhone) || EMPTY_ADMIN_TEMPLATES.siteHome.contactPhone,
        legalEntityName:
          asTrimmedString(siteHome.legalEntityName) || EMPTY_ADMIN_TEMPLATES.siteHome.legalEntityName,
        legalEntityAddress:
          asTrimmedString(siteHome.legalEntityAddress) || EMPTY_ADMIN_TEMPLATES.siteHome.legalEntityAddress,
        legalPublicationDirector:
          typeof siteHome.legalPublicationDirector === 'string'
            ? siteHome.legalPublicationDirector.trim()
            : EMPTY_ADMIN_TEMPLATES.siteHome.legalPublicationDirector,
        legalHostingProvider:
          asTrimmedString(siteHome.legalHostingProvider) || EMPTY_ADMIN_TEMPLATES.siteHome.legalHostingProvider,
        legalHostingAddress:
          typeof siteHome.legalHostingAddress === 'string'
            ? siteHome.legalHostingAddress.trim()
            : EMPTY_ADMIN_TEMPLATES.siteHome.legalHostingAddress,
        legalHostingPhone:
          typeof siteHome.legalHostingPhone === 'string'
            ? siteHome.legalHostingPhone.trim()
            : EMPTY_ADMIN_TEMPLATES.siteHome.legalHostingPhone,
        legalPrivacyEmail:
          asTrimmedString(siteHome.legalPrivacyEmail) || EMPTY_ADMIN_TEMPLATES.siteHome.legalPrivacyEmail,
      },
      siteMedia: {
        headerLogoUrl: asTrimmedString(siteMedia.headerLogoUrl),
        headerLogoAlt: asTrimmedString(siteMedia.headerLogoAlt) || EMPTY_ADMIN_TEMPLATES.siteMedia.headerLogoAlt,
        headerBackgroundImageUrl:
          asTrimmedString(siteMedia.headerBackgroundImageUrl) || EMPTY_ADMIN_TEMPLATES.siteMedia.headerBackgroundImageUrl,
        headerBackgroundOpacity: clampPercentage(
          siteMedia.headerBackgroundOpacity,
          EMPTY_ADMIN_TEMPLATES.siteMedia.headerBackgroundOpacity
        ),
        headerOverlayOpacity: clampPercentage(
          siteMedia.headerOverlayOpacity,
          EMPTY_ADMIN_TEMPLATES.siteMedia.headerOverlayOpacity
        ),
        checkInWelcomeLogoUrl:
          asTrimmedString(siteMedia.checkInWelcomeLogoUrl) || EMPTY_ADMIN_TEMPLATES.siteMedia.checkInWelcomeLogoUrl,
        checkInWelcomeLogoAlt:
          asTrimmedString(siteMedia.checkInWelcomeLogoAlt) || EMPTY_ADMIN_TEMPLATES.siteMedia.checkInWelcomeLogoAlt,
        landingCarouselImages,
        experiencePrimaryImage: {
          url:
            asTrimmedString(siteMedia.experiencePrimaryImage?.url) ||
            EMPTY_ADMIN_TEMPLATES.siteMedia.experiencePrimaryImage.url,
          alt:
            asTrimmedString(siteMedia.experiencePrimaryImage?.alt) ||
            EMPTY_ADMIN_TEMPLATES.siteMedia.experiencePrimaryImage.alt,
        },
        experienceSecondaryImage: {
          url:
            asTrimmedString(siteMedia.experienceSecondaryImage?.url) ||
            EMPTY_ADMIN_TEMPLATES.siteMedia.experienceSecondaryImage.url,
          alt:
            asTrimmedString(siteMedia.experienceSecondaryImage?.alt) ||
            EMPTY_ADMIN_TEMPLATES.siteMedia.experienceSecondaryImage.alt,
        },
      },
      siteEvent: {
        isVisible: siteEvent.isVisible !== false,
        eyebrow: asTrimmedString(siteEvent.eyebrow) || EMPTY_ADMIN_TEMPLATES.siteEvent.eyebrow,
        title: asTrimmedString(siteEvent.title) || EMPTY_ADMIN_TEMPLATES.siteEvent.title,
        titleHighlights: normalizeSiteTextHighlights(siteEvent.titleHighlights),
        dateLabel: asTrimmedString(siteEvent.dateLabel) || EMPTY_ADMIN_TEMPLATES.siteEvent.dateLabel,
        contextLabel: asTrimmedString(siteEvent.contextLabel) || EMPTY_ADMIN_TEMPLATES.siteEvent.contextLabel,
        description: asTrimmedString(siteEvent.description) || EMPTY_ADMIN_TEMPLATES.siteEvent.description,
        featuredText: asTrimmedString(siteEvent.featuredText) || EMPTY_ADMIN_TEMPLATES.siteEvent.featuredText,
        linkLabel: asTrimmedString(siteEvent.linkLabel) || EMPTY_ADMIN_TEMPLATES.siteEvent.linkLabel,
        linkUrl: asTrimmedString(siteEvent.linkUrl),
        heroImage: {
          url: asTrimmedString(eventHeroImage.url) || EMPTY_ADMIN_TEMPLATES.siteEvent.heroImage.url,
          alt: asTrimmedString(eventHeroImage.alt) || EMPTY_ADMIN_TEMPLATES.siteEvent.heroImage.alt,
        },
        supportingImages: eventSupportingImages,
        historyItems: eventHistoryItems,
      },
      siteResults: {
        eyebrow: asTrimmedString(siteResults.eyebrow) || EMPTY_ADMIN_TEMPLATES.siteResults.eyebrow,
        title: asTrimmedString(siteResults.title) || EMPTY_ADMIN_TEMPLATES.siteResults.title,
        titleHighlights: normalizeSiteTextHighlights(siteResults.titleHighlights),
        description: asTrimmedString(siteResults.description) || EMPTY_ADMIN_TEMPLATES.siteResults.description,
        updateLabel: asTrimmedString(siteResults.updateLabel) || EMPTY_ADMIN_TEMPLATES.siteResults.updateLabel,
        satisfactionMetric: {
          value:
            asTrimmedString(satisfactionMetric.value) || EMPTY_ADMIN_TEMPLATES.siteResults.satisfactionMetric.value,
          valueHighlights: normalizeSiteTextHighlights(satisfactionMetric.valueHighlights),
          label:
            asTrimmedString(satisfactionMetric.label) || EMPTY_ADMIN_TEMPLATES.siteResults.satisfactionMetric.label,
          helper:
            asTrimmedString(satisfactionMetric.helper) || EMPTY_ADMIN_TEMPLATES.siteResults.satisfactionMetric.helper,
        },
        trainedPeopleMetric: {
          value:
            asTrimmedString(trainedPeopleMetric.value) || EMPTY_ADMIN_TEMPLATES.siteResults.trainedPeopleMetric.value,
          valueHighlights: normalizeSiteTextHighlights(trainedPeopleMetric.valueHighlights),
          label:
            asTrimmedString(trainedPeopleMetric.label) || EMPTY_ADMIN_TEMPLATES.siteResults.trainedPeopleMetric.label,
          helper:
            asTrimmedString(trainedPeopleMetric.helper) || EMPTY_ADMIN_TEMPLATES.siteResults.trainedPeopleMetric.helper,
        },
        qualityStatement:
          asTrimmedString(siteResults.qualityStatement) || EMPTY_ADMIN_TEMPLATES.siteResults.qualityStatement,
        qualityHighlights,
        testimonials,
      },
      checkInNonTechnicalCompetencies,
      candidateQuestionnaires: {
        pre_test: normalizeCandidateQuestionnaireDefinition(
          'pre_test',
          candidateQuestionnairesPayload.pre_test
        ),
        post_test: normalizeCandidateQuestionnaireDefinition(
          'post_test',
          candidateQuestionnairesPayload.post_test
        ),
        satisfaction: normalizeCandidateQuestionnaireDefinition(
          'satisfaction',
          candidateQuestionnairesPayload.satisfaction
        ),
        follow_up: normalizeCandidateQuestionnaireDefinition(
          'follow_up',
          candidateQuestionnairesPayload.follow_up
        ),
      },
      documents,
    };
  }

  function extractUploadedAssetIdFromUrl(url) {
    const match = String(url ?? '').match(/\/api\/uploads\/([^/?#]+)/);
    return match ? match[1] : '';
  }

  function parseDataUrl(dataUrl) {
    const match = String(dataUrl ?? '').match(/^data:([^;,]+)?;base64,(.+)$/);
    if (!match) {
      return null;
    }

    try {
      return {
        mimeType: match[1] || 'application/octet-stream',
        buffer: Buffer.from(match[2], 'base64'),
      };
    } catch {
      return null;
    }
  }

  function getFileExtensionFromMimeType(mimeType) {
    switch (mimeType) {
      case 'image/png':
        return 'png';
      case 'image/jpeg':
        return 'jpg';
      case 'image/webp':
        return 'webp';
      case 'application/pdf':
        return 'pdf';
      default:
        return 'bin';
    }
  }

  async function persistAssetUrl(queryable, input) {
    const sourceUrl = asTrimmedString(input?.url);
    if (!sourceUrl) {
      return '';
    }

    if (!sourceUrl.startsWith('data:')) {
      return sourceUrl;
    }

    const parsed = parseDataUrl(sourceUrl);
    if (!parsed) {
      const error = new Error('uploaded_asset_invalid_data_url');
      error.statusCode = 400;
      throw error;
    }

    const assetId = crypto.randomUUID();
    const mimeType = toStorableMimeType(asTrimmedString(input?.mimeType) || parsed.mimeType);
    const fileNameBase = asTrimmedString(input?.fileNameBase) || 'asset';
    const fileName = `${fileNameBase}.${getFileExtensionFromMimeType(mimeType)}`;

    await queryable.query(
      `
        insert into uploaded_assets (
          id,
          storage_kind,
          file_name,
          mime_type,
          size_bytes,
          binary_data
        )
        values ($1, $2, $3, $4, $5, $6)
      `,
      [assetId, asTrimmedString(input?.storageKind) || 'generic_asset', fileName, mimeType, parsed.buffer.length, parsed.buffer]
    );

    return `/api/uploads/${assetId}`;
  }

  async function persistUploadedAsset(queryable, sourceFile) {
    if (!sourceFile?.url) {
      return sourceFile;
    }

    if (!sourceFile.url.startsWith('data:')) {
      const existingAssetId = sourceFile.assetId || extractUploadedAssetIdFromUrl(sourceFile.url);
      return existingAssetId
        ? {
            ...sourceFile,
            assetId: existingAssetId,
          }
        : sourceFile;
    }

    const parsed = parseDataUrl(sourceFile.url);
    if (!parsed) {
      const error = new Error('uploaded_asset_invalid_data_url');
      error.statusCode = 400;
      throw error;
    }

    const assetId = crypto.randomUUID();
    const mimeType = toStorableMimeType(sourceFile.mimeType || parsed.mimeType);

    await queryable.query(
      `
        insert into uploaded_assets (
          id,
          storage_kind,
          document_visibility,
          file_name,
          mime_type,
          size_bytes,
          binary_data
        )
        values ($1, 'document_source', 'admin_private', $2, $3, $4, $5)
      `,
      [assetId, sourceFile.fileName, mimeType, parsed.buffer.length, parsed.buffer]
    );

    return {
      ...sourceFile,
      assetId,
      url: `/api/uploads/${assetId}`,
      mimeType,
      size: parsed.buffer.length,
    };
  }

  async function persistTemplateSourceFiles(queryable, templates) {
    const documents = await Promise.all(
      templates.documents.map(async (document) => ({
        ...document,
        sourceFile: await persistUploadedAsset(queryable, document.sourceFile),
      }))
    );

    const landingCarouselImages = await Promise.all(
      templates.siteMedia.landingCarouselImages.map(async (image, index) => ({
        alt: asTrimmedString(image.alt) || EMPTY_ADMIN_TEMPLATES.siteMedia.landingCarouselImages[index]?.alt || `Visuel ${index + 1}`,
        eyebrow:
          asTrimmedString(image.eyebrow) ||
          EMPTY_ADMIN_TEMPLATES.siteMedia.landingCarouselImages[index]?.eyebrow ||
          '',
        caption:
          asTrimmedString(image.caption) ||
          EMPTY_ADMIN_TEMPLATES.siteMedia.landingCarouselImages[index]?.caption ||
          '',
        url: await persistAssetUrl(queryable, {
          url: image.url,
          storageKind: `site_media_carousel_${index + 1}`,
          fileNameBase: `site-media-carousel-${index + 1}`,
          mimeType: 'image/jpeg',
        }),
      }))
    );
    const eventSupportingImages = await Promise.all(
      templates.siteEvent.supportingImages.map(async (image, index) => ({
        alt:
          asTrimmedString(image.alt) ||
          EMPTY_ADMIN_TEMPLATES.siteEvent.supportingImages[index]?.alt ||
          `Visuel évènement ${index + 1}`,
        eyebrow:
          asTrimmedString(image.eyebrow) ||
          EMPTY_ADMIN_TEMPLATES.siteEvent.supportingImages[index]?.eyebrow ||
          `Vue complémentaire ${index + 1}`,
        caption:
          asTrimmedString(image.caption) ||
          EMPTY_ADMIN_TEMPLATES.siteEvent.supportingImages[index]?.caption ||
          '',
        url: await persistAssetUrl(queryable, {
          url: image.url,
          storageKind: `site_event_supporting_${index + 1}`,
          fileNameBase: `site-event-supporting-${index + 1}`,
          mimeType: 'image/jpeg',
        }),
      }))
    );
    const eventHistoryItems = await Promise.all(
      templates.siteEvent.historyItems.map(async (item, index) => ({
        title:
          asTrimmedString(item.title) || EMPTY_ADMIN_TEMPLATES.siteEvent.historyItems[index]?.title || `Evènement ${index + 1}`,
        dateLabel:
          asTrimmedString(item.dateLabel) || EMPTY_ADMIN_TEMPLATES.siteEvent.historyItems[index]?.dateLabel || '',
        contextLabel:
          asTrimmedString(item.contextLabel) || EMPTY_ADMIN_TEMPLATES.siteEvent.historyItems[index]?.contextLabel || '',
        description:
          asTrimmedString(item.description) || EMPTY_ADMIN_TEMPLATES.siteEvent.historyItems[index]?.description || '',
        linkLabel:
          asTrimmedString(item.linkLabel) || EMPTY_ADMIN_TEMPLATES.siteEvent.historyItems[index]?.linkLabel || '',
        linkUrl: asTrimmedString(item.linkUrl),
        image: {
          alt:
            asTrimmedString(item.image?.alt) || EMPTY_ADMIN_TEMPLATES.siteEvent.historyItems[index]?.image?.alt || '',
          url: await persistAssetUrl(queryable, {
            url: item.image?.url,
            storageKind: `site_event_history_${index + 1}`,
            fileNameBase: `site-event-history-${index + 1}`,
            mimeType: 'image/jpeg',
          }),
        },
      }))
    );

    return {
      ...templates,
      centerSignatureDataUrl: await persistAssetUrl(queryable, {
        url: templates.centerSignatureDataUrl,
        storageKind: 'center_signature',
        fileNameBase: 'center-signature',
        mimeType: 'image/png',
      }),
      signatorySignatureDataUrl: await persistAssetUrl(queryable, {
        url: templates.signatorySignatureDataUrl,
        storageKind: 'signatory_signature',
        fileNameBase: 'signatory-signature',
        mimeType: 'image/png',
      }),
      centerStampDataUrl: await persistAssetUrl(queryable, {
        url: templates.centerStampDataUrl,
        storageKind: 'center_stamp',
        fileNameBase: 'center-stamp',
        mimeType: 'image/png',
      }),
      siteMedia: {
        ...templates.siteMedia,
        headerLogoUrl: await persistAssetUrl(queryable, {
          url: templates.siteMedia.headerLogoUrl,
          storageKind: 'site_media_header_logo',
          fileNameBase: 'site-media-header-logo',
          mimeType: 'image/png',
        }),
        headerBackgroundImageUrl: await persistAssetUrl(queryable, {
          url: templates.siteMedia.headerBackgroundImageUrl,
          storageKind: 'site_media_header_background',
          fileNameBase: 'site-media-header-background',
          mimeType: 'image/jpeg',
        }),
        checkInWelcomeLogoUrl: await persistAssetUrl(queryable, {
          url: templates.siteMedia.checkInWelcomeLogoUrl,
          storageKind: 'checkin_welcome_logo',
          fileNameBase: 'checkin-welcome-logo',
          mimeType: 'image/png',
        }),
        landingCarouselImages,
        experiencePrimaryImage: {
          ...templates.siteMedia.experiencePrimaryImage,
          url: await persistAssetUrl(queryable, {
            url: templates.siteMedia.experiencePrimaryImage.url,
            storageKind: 'site_media_experience_primary',
            fileNameBase: 'site-media-experience-primary',
            mimeType: 'image/jpeg',
          }),
        },
        experienceSecondaryImage: {
          ...templates.siteMedia.experienceSecondaryImage,
          url: await persistAssetUrl(queryable, {
            url: templates.siteMedia.experienceSecondaryImage.url,
            storageKind: 'site_media_experience_secondary',
            fileNameBase: 'site-media-experience-secondary',
            mimeType: 'image/jpeg',
          }),
        },
      },
      siteEvent: {
        ...templates.siteEvent,
        heroImage: {
          ...templates.siteEvent.heroImage,
          url: await persistAssetUrl(queryable, {
            url: templates.siteEvent.heroImage.url,
            storageKind: 'site_event_hero',
            fileNameBase: 'site-event-hero',
            mimeType: 'image/jpeg',
          }),
        },
        supportingImages: eventSupportingImages,
        historyItems: eventHistoryItems,
      },
      documents,
    };
  }

  function sanitizeFileSegment(value, fallback = 'document') {
    const normalized = String(value ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

    return normalized || fallback;
  }

  function getNonTechnicalCompetencyKeys(templates = EMPTY_ADMIN_TEMPLATES) {
    return normalizeCheckInNonTechnicalCompetencies(templates?.checkInNonTechnicalCompetencies).map((item) => item.id);
  }

  function formatCheckInMissingItemLabel(value) {
    const labels = {
      signature: 'signature du participant',
      fiap_start: 'objectifs de début de session',
      fiap_end: 'bilan des objectifs',
      non_technical_competencies: 'compétences non techniques',
      image_consent: "autorisation de droit à l'image",
    };

    return labels[value] || value;
  }

  function listCheckInClosureMissingItems(record, templates = EMPTY_ADMIN_TEMPLATES) {
    const missing = [];

    if (!hasNonEmptyCheckInAnswer(record?.signatureDataUrl)) {
      missing.push('signature');
    }

    if (!isFiapStartComplete(record?.fiapStartAnswers ?? {})) {
      missing.push('fiap_start');
    }

    if (!isFiapEndComplete(record?.fiapStartAnswers ?? {}, record?.fiapEndAnswers ?? {})) {
      missing.push('fiap_end');
    }

    if (
      !hasRequiredCheckInAnswers(
        record?.nonTechnicalCompetencyAnswers ?? {},
        getNonTechnicalCompetencyKeys(templates)
      )
    ) {
      missing.push('non_technical_competencies');
    }

    if (!['accepted', 'refused'].includes(record?.imageConsent)) {
      missing.push('image_consent');
    }

    return missing;
  }

  function getCheckInClosureState(record, templates = EMPTY_ADMIN_TEMPLATES) {
    const missingItems = listCheckInClosureMissingItems(record, templates);
    return {
      complete: missingItems.length === 0,
      missingItems,
    };
  }

  function buildGeneratedDocumentReplacements(program, session, record, templates) {
    const fullName = record ? `${record.firstName} ${record.lastName}`.trim() : '';
    const sessionDateLabel = formatLongDateLabel(session.date);
    return {
      formation_title: program.title,
      session_date: sessionDateLabel,
      session_site: session.site,
      session_room: session.room,
      session_start: session.startTime,
      session_end: session.endTime,
      today_date: formatLongDateLabel(getCurrentDateInTimeZone()),
      signature_date: sessionDateLabel,
      signature_place: session.site,
      certificate_date: formatLongDateLabel(getCurrentDateInTimeZone()),
      certificate_reference: templates?.certificateReference || '',
      signatory_name: templates?.signatoryName || '',
      signatory_title: templates?.signatoryTitle || '',
      candidate_first_name: record?.firstName || '',
      candidate_last_name: record?.lastName || '',
      candidate_full_name: fullName,
      candidate_email: record?.email || '',
      candidate_role: record?.role || '',
      candidate_site: record?.site || '',
      candidate_service: record?.service || '',
    };
  }

  function applyGeneratedTemplateTokens(template, replacements) {
    return String(template ?? '').replace(/\{\{([^}]+)\}\}/g, (_, rawKey) => {
      const key = String(rawKey ?? '').trim();
      return replacements[key] ?? `{{${key}}}`;
    });
  }

  function formatAnswerKeyLabel(key) {
    const labels = {
      completed: 'Validation',
      comments: 'Commentaires',
      communication: 'Communication',
      leadership: 'Leadership',
      coordination: 'Coordination',
      situation_awareness: 'Conscience de la situation',
      decision_making: 'Prise de decision',
      resource_use: 'Utilisation des ressources',
      stress_management: 'Gestion du stress',
      anticipation_planning: 'Anticipation et planification',
      overall: 'Evaluation globale',
    };

    if (labels[key]) {
      return labels[key];
    }

    return key
      .split('_')
      .filter(Boolean)
      .map((chunk) => `${chunk.charAt(0).toUpperCase()}${chunk.slice(1)}`)
      .join(' ');
  }

  function formatAnswerValue(value) {
    const normalizedValue = String(value ?? '').trim();
    const labels = {
      acquired: 'Acquis',
      to_reinforce: 'À renforcer',
      not_observed: 'Non observé',
      achieved: 'Atteint',
      partially_achieved: 'Partiellement atteint',
      not_achieved: 'Non atteint',
      accepted: 'Autorisation accordée',
      refused: 'Autorisation refusée',
    };

    return labels[normalizedValue] || normalizedValue;
  }

  function buildAnswerEntries(answers, ignoreKeys = []) {
    return Object.entries(answers ?? {})
      .filter(([key, value]) => !ignoreKeys.includes(key) && hasNonEmptyCheckInAnswer(value))
      .map(([key, value]) => ({
        label: formatAnswerKeyLabel(key),
        value: formatAnswerValue(value),
      }));
  }

  function resolveProgramDocument(program, templates, matcher) {
    const assignment = Array.isArray(program?.documentAssignments)
      ? program.documentAssignments.find((candidate) => isParticipantAssignment(candidate) && matcher(candidate))
      : null;
    if (!assignment) {
      return null;
    }

    return Array.isArray(templates?.documents)
      ? templates.documents.find((document) => document.id === assignment.documentId) ?? null
      : null;
  }

  async function persistBinaryUploadedAsset(queryable, input) {
    const assetId = crypto.randomUUID();
    const mimeType = toStorableMimeType(asTrimmedString(input.mimeType));
    const fileName = asTrimmedString(input.fileName) || `document.${getFileExtensionFromMimeType(mimeType)}`;
    await queryable.query(
      `
        insert into uploaded_assets (
          id,
          storage_kind,
          file_name,
          mime_type,
          size_bytes,
          binary_data
        )
        values ($1, $2, $3, $4, $5, $6)
      `,
      [assetId, asTrimmedString(input.storageKind) || 'generated_document', fileName, mimeType, input.buffer.length, input.buffer]
    );

    return {
      assetId,
      url: `/api/uploads/${assetId}`,
    };
  }

  async function loadBinaryAssetFromSource(queryable, sourceUrl) {
    const source = asTrimmedString(sourceUrl);
    if (!source) {
      return null;
    }

    if (source.startsWith('data:')) {
      return parseDataUrl(source);
    }

    const assetId = extractUploadedAssetIdFromUrl(source);
    if (assetId) {
      const result = await queryable.query(
        `
          select mime_type, binary_data
          from uploaded_assets
          where id = $1
          limit 1
        `,
        [assetId]
      );

      if (result.rowCount === 0) {
        return null;
      }

      return {
        mimeType: result.rows[0].mime_type || 'application/octet-stream',
        buffer: result.rows[0].binary_data,
      };
    }

    if (/^https?:\/\//.test(source)) {
      const response = await fetch(source);
      if (!response.ok) {
        return null;
      }

      return {
        mimeType: response.headers.get('content-type') || 'application/octet-stream',
        buffer: Buffer.from(await response.arrayBuffer()),
      };
    }

    return null;
  }

  async function embedOptionalPdfImage(pdfDoc, queryable, sourceUrl) {
    const asset = await loadBinaryAssetFromSource(queryable, sourceUrl);
    if (!asset?.buffer?.length) {
      return null;
    }

    const mimeType = String(asset.mimeType || '').toLowerCase();
    if (mimeType.includes('png')) {
      return pdfDoc.embedPng(asset.buffer);
    }

    if (mimeType.includes('jpeg') || mimeType.includes('jpg')) {
      return pdfDoc.embedJpg(asset.buffer);
    }

    return null;
  }

  const LEGACY_QUALIOPI_INDICATOR_BY_ITEM_ID = Object.freeze({
    'q1-fiches-publiques': 'indicator_1',
    'q2-analyse-besoin': 'indicator_4',
    'q3-suivi-beneficiaires': 'indicator_11',
    'q4-moyens-simulation': 'indicator_17',
    'q5-competences-formateurs': 'indicator_21',
    'q6-veille-reseau': 'indicator_23',
    'q7-reclamations-amelioration': 'indicator_32',
  });

  const DEFAULT_QUALIOPI_INDICATOR_BY_CRITERION = Object.freeze({
    criterion_1: 'indicator_1',
    criterion_2: 'indicator_4',
    criterion_3: 'indicator_9',
    criterion_4: 'indicator_17',
    criterion_5: 'indicator_21',
    criterion_6: 'indicator_23',
    criterion_7: 'indicator_30',
  });

  function resolveQualiopiIndicatorId(candidate, criterionId) {
    const explicitIndicatorId = asTrimmedString(candidate.indicatorId);
    if (QUALIOPI_INDICATOR_IDS.has(explicitIndicatorId)) {
      return explicitIndicatorId;
    }

    const legacyIndicatorId = LEGACY_QUALIOPI_INDICATOR_BY_ITEM_ID[asTrimmedString(candidate.id)];
    if (QUALIOPI_INDICATOR_IDS.has(legacyIndicatorId)) {
      return legacyIndicatorId;
    }

    const fallbackIndicatorId = DEFAULT_QUALIOPI_INDICATOR_BY_CRITERION[criterionId];
    return QUALIOPI_INDICATOR_IDS.has(fallbackIndicatorId) ? fallbackIndicatorId : '';
  }

  function normalizeQualiopiEvidenceItemPayload(value) {
    const candidate = value && typeof value === 'object' ? value : {};
    const id = asTrimmedString(candidate.id);
    const criterionId = asTrimmedString(candidate.criterionId);
    const indicatorId = resolveQualiopiIndicatorId(candidate, criterionId);
    const title = asTrimmedString(candidate.title);

    if (!id || !title || !QUALIOPI_CRITERION_IDS.has(criterionId) || !QUALIOPI_INDICATOR_IDS.has(indicatorId)) {
      return null;
    }

    const now = new Date().toISOString();
    const normalizedStatus = QUALIOPI_EVIDENCE_STATUSES.has(candidate.status) ? candidate.status : 'missing';
    const normalizedAuditWorkflowStatus = QUALIOPI_AUDIT_WORKFLOW_STATUSES.has(candidate.auditWorkflowStatus)
      ? candidate.auditWorkflowStatus
      : normalizedStatus === 'ready' || normalizedStatus === 'to_review'
        ? 'to_verify'
        : 'draft';
    const attachmentItems = Array.isArray(candidate.attachmentItems)
      ? candidate.attachmentItems
          .map((attachment) => {
            const attachmentCandidate = attachment && typeof attachment === 'object' ? attachment : {};
            const url = asTrimmedString(attachmentCandidate.url);

            if (!url) {
              return null;
            }

            return {
              assetId: asTrimmedString(attachmentCandidate.assetId),
              url,
              fileName: asTrimmedString(attachmentCandidate.fileName) || 'piece-jointe',
              mimeType: asTrimmedString(attachmentCandidate.mimeType),
              sizeBytes:
                typeof attachmentCandidate.sizeBytes === 'number' && Number.isFinite(attachmentCandidate.sizeBytes)
                  ? Math.max(0, Math.round(attachmentCandidate.sizeBytes))
                  : 0,
            };
          })
          .filter(Boolean)
      : [];

    return {
      id,
      criterionId,
      indicatorId,
      title,
      expectedEvidence: asTrimmedString(candidate.expectedEvidence),
      owner: asTrimmedString(candidate.owner),
      ownerEmail: asTrimmedString(candidate.ownerEmail),
      dueDate: asTrimmedString(candidate.dueDate),
      status: normalizedStatus,
      auditWorkflowStatus: normalizedAuditWorkflowStatus,
      auditCampaign: asTrimmedString(candidate.auditCampaign),
      relatedProgramId: asTrimmedString(candidate.relatedProgramId),
      ...(asTrimmedString(candidate.relatedTrainerUserId) ? {relatedTrainerUserId:asTrimmedString(candidate.relatedTrainerUserId)} : {}),
      relatedDocumentTitle: asTrimmedString(candidate.relatedDocumentTitle),
      reminderNote: asTrimmedString(candidate.reminderNote),
      expectedRenewalMonths:
        typeof candidate.expectedRenewalMonths === 'number' && Number.isFinite(candidate.expectedRenewalMonths)
          ? Math.max(1, Math.round(candidate.expectedRenewalMonths))
          : undefined,
      internalNote: asTrimmedString(candidate.internalNote),
      sourceKind: QUALIOPI_EVIDENCE_SOURCE_KINDS.has(candidate.sourceKind) ? candidate.sourceKind : 'manual',
      proposalKey: asTrimmedString(candidate.proposalKey),
      attachmentAssetId: asTrimmedString(candidate.attachmentAssetId),
      attachmentUrl: asTrimmedString(candidate.attachmentUrl),
      attachmentFileName: asTrimmedString(candidate.attachmentFileName),
      attachmentMimeType: asTrimmedString(candidate.attachmentMimeType),
      attachmentSizeBytes:
        typeof candidate.attachmentSizeBytes === 'number' && Number.isFinite(candidate.attachmentSizeBytes)
          ? Math.max(0, Math.round(candidate.attachmentSizeBytes))
          : 0,
      attachmentItems,
      externalLinkUrl: asTrimmedString(candidate.externalLinkUrl),
      validatedForAuditAt: asTrimmedString(candidate.validatedForAuditAt),
      validatedForAuditBy: asTrimmedString(candidate.validatedForAuditBy),
      createdAt: asTrimmedString(candidate.createdAt) || now,
      updatedAt: asTrimmedString(candidate.updatedAt) || now,
    };
  }

  function normalizeQualiopiEvidenceItemsPayload(value) {
    return Array.isArray(value)
      ? value
          .map(normalizeQualiopiEvidenceItemPayload)
          .filter((item) => Boolean(item))
      : [];
  }

  async function fetchProgramWithSessions(client, identifier, identifierField = 'id') {
    const programResult = await client.query(
      `
        select *
        from training_programs
        where ${identifierField} = $1
        limit 1
      `,
      [identifier]
    );

    if (programResult.rowCount === 0) {
      return null;
    }

    const sessionsResult = await client.query(
      `
        select
          sessions.id, sessions.program_id,
          to_char(sessions.date, 'YYYY-MM-DD') as date_as_text,
          to_char(sessions.end_date, 'YYYY-MM-DD') as end_date_as_text,
          to_char(sessions.start_time, 'HH24:MI') as start_time_as_text,
          to_char(sessions.end_time, 'HH24:MI') as end_time_as_text,
          sessions.site, sessions.room, sessions.meal_included, sessions.seats,
          coalesce(array_agg(assignments.user_id) filter (where assignments.user_id is not null), '{}') as trainer_ids,
          coalesce(jsonb_agg(jsonb_build_object('id', accounts.id, 'fullName', accounts.full_name, 'email', accounts.email)) filter (where accounts.id is not null), '[]'::jsonb) as trainers
        from training_sessions sessions
        left join training_session_trainers assignments on assignments.session_id = sessions.id
        left join user_accounts accounts on accounts.id = assignments.user_id
        where sessions.program_id = $1
        group by sessions.id
        order by sessions.date asc, sessions.start_time asc
      `,
      [programResult.rows[0].id]
    );

    return normalizeProgramRow(programResult.rows[0], sessionsResult.rows);
  }

  async function upsertProgramWithSessions(client, payload, options = {}) {
    if (options.transactionStarted !== true) {
      throw new Error('upsertProgramWithSessions must be called inside an explicit transaction.');
    }

    const existingProgram = await client.query('select document_assignments from training_programs where id=$1 for update', [payload.id]);
    const existingAssignments = existingProgram.rows[0]?.document_assignments || [];
    payload = {
      ...payload,
      documentAssignments: (payload.documentAssignments || []).map((assignment) => ({
        ...assignment,
        audience: assignment.audience ?? existingAssignments.find((previous) => previous.documentId === assignment.documentId)?.audience,
      })),
    };
    await validateTrainerResources(client, payload);
    const heroImageUrl = await persistAssetUrl(client, {
      url: payload.heroImageUrl,
      storageKind: 'program_hero',
      fileNameBase: `program-hero-${payload.slug || payload.id || 'draft'}`,
    });

    await client.query(
      `
        insert into training_programs (
          id,
          slug,
          site_variant,
          title,
          is_active,
          short_description,
          hero_image_url,
          reference,
          public_target,
          objectives,
          content,
          methods_and_tools,
          evaluation_methods,
          prerequisites,
          duration,
          pricing_note,
          price,
          in_situ_pricing,
          location,
          contact_phone,
          contact_email,
          participant_min,
          participant_max,
          registration_deadline,
          registration_instructions,
          trainers,
          pedagogical_managers,
          accessibility,
          handicap_contact,
          qualiopi_scope,
          category,
          subcategories,
          document_assignments,
          check_in_journey_config,
          scenario_sources,
          questionnaire_overrides,
          questionnaire_mail_settings,
          detail_section_order
        ) values (
          $1, $2, $3, $4, $5, $6, $7, $8, $9::text[], $10::text[], $11::text[], $12::text[], $13::text[], $14::text[],
          $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25::text[], $26::text[], $27::text[], $28, $29,
          $30, $31, $32::text[], $33::jsonb, $34::jsonb, $35::jsonb, $36::jsonb, $37::jsonb, $38::jsonb
        )
        on conflict (id) do update
        set
          slug = excluded.slug,
          site_variant = excluded.site_variant,
          title = excluded.title,
          is_active = excluded.is_active,
          short_description = excluded.short_description,
          hero_image_url = excluded.hero_image_url,
          reference = excluded.reference,
          public_target = excluded.public_target,
          objectives = excluded.objectives,
          content = excluded.content,
          methods_and_tools = excluded.methods_and_tools,
          evaluation_methods = excluded.evaluation_methods,
          prerequisites = excluded.prerequisites,
          detail_section_order = excluded.detail_section_order,
          duration = excluded.duration,
          pricing_note = excluded.pricing_note,
          price = excluded.price,
          in_situ_pricing = excluded.in_situ_pricing,
          location = excluded.location,
          contact_phone = excluded.contact_phone,
          contact_email = excluded.contact_email,
          participant_min = excluded.participant_min,
          participant_max = excluded.participant_max,
          registration_deadline = excluded.registration_deadline,
          registration_instructions = excluded.registration_instructions,
          trainers = excluded.trainers,
          pedagogical_managers = excluded.pedagogical_managers,
          accessibility = excluded.accessibility,
          handicap_contact = excluded.handicap_contact,
          qualiopi_scope = excluded.qualiopi_scope,
          category = excluded.category,
          subcategories = excluded.subcategories,
          document_assignments = excluded.document_assignments,
          check_in_journey_config = excluded.check_in_journey_config,
          scenario_sources = excluded.scenario_sources,
          questionnaire_overrides = excluded.questionnaire_overrides,
          questionnaire_mail_settings = excluded.questionnaire_mail_settings
      `,
      [
        payload.id,
        payload.slug,
        payload.siteVariant === 'conferences' || payload.siteVariant === 'soirees' ? 'conferences' : 'simghef',
        payload.title,
        payload.isActive !== false,
        payload.shortDescription,
        heroImageUrl || null,
        payload.reference,
        payload.publicTarget,
        payload.objectives,
        payload.content,
        payload.methodsAndTools,
        payload.evaluationMethods,
        payload.prerequisites,
        payload.duration,
        payload.pricingNote,
        payload.price,
        payload.inSituPricing,
        payload.location,
        payload.contactPhone,
        payload.contactEmail,
        payload.participantMin,
        payload.participantMax,
        payload.registrationDeadline,
        payload.registrationInstructions,
        payload.trainers,
        payload.pedagogicalManagers,
        payload.accessibility,
        payload.handicapContact,
        payload.qualiopiScope,
        payload.category,
        payload.subcategories,
        JSON.stringify(payload.documentAssignments),
        JSON.stringify(payload.checkInJourneySteps),
        JSON.stringify(Array.isArray(payload.scenarioSources) ? payload.scenarioSources : []),
        JSON.stringify(payload.questionnaireOverrides && typeof payload.questionnaireOverrides === 'object' ? payload.questionnaireOverrides : {}),
        JSON.stringify(
          payload.questionnaireMailSettings && typeof payload.questionnaireMailSettings === 'object'
            ? payload.questionnaireMailSettings
            : {
                sendPreTestCorrectionEmail: false,
                preTestCorrectionDeliveryTiming: 'after_completion',
                sendPostTestCorrectionEmail: false,
                postTestCorrectionDeliveryTiming: 'after_completion',
              }
        ),
        JSON.stringify(Array.isArray(payload.detailSectionOrder) ? payload.detailSectionOrder : []),
      ]
    );

    const sessionIds = payload.sessions.map((session) => session.id);

    if (sessionIds.length > 0) {
      await client.query(
        `
          delete from training_sessions
          where program_id = $1
            and not (id = any($2::text[]))
        `,
        [payload.id, sessionIds]
      );
    } else {
      await client.query('delete from training_sessions where program_id = $1', [payload.id]);
    }

    for (const session of payload.sessions) {
      await client.query(
        `
          insert into training_sessions (
            id,
            program_id,
            date,
            start_time,
            end_time,
            end_date,
            site,
            room,
            meal_included,
            seats
          ) values (
            $1,
            $2,
            $3::date,
            $4::time,
            $5::time,
            $10::date,
            $6,
            $7,
            $8,
            $9::jsonb
          )
          on conflict (id) do update
          set
            program_id = excluded.program_id,
            date = excluded.date,
            start_time = excluded.start_time,
            end_time = excluded.end_time,
            end_date = case when $11 then excluded.end_date else training_sessions.end_date end,
            site = excluded.site,
            room = excluded.room,
            meal_included = excluded.meal_included,
            seats = excluded.seats
        `,
        [
          session.id,
          payload.id,
          session.date,
          session.startTime,
          session.endTime,
          session.site,
          session.room,
          session.mealIncluded,
          JSON.stringify(session.seats),
          session.endDate || null,
          Object.hasOwn(session, 'endDate'),
        ]
      );

      await client.query(
        'delete from training_session_trainers where session_id = $1 and not (user_id = any($2::text[]))',
        [session.id, session.trainerIds ?? []]
      );
      if (Array.isArray(session.trainerIds) && session.trainerIds.length > 0) {
        const trainers = await client.query(
          `select id, full_name, email from user_accounts where id = any($1::text[]) and account_role = 'trainer'`,
          [session.trainerIds]
        );
        for (const trainer of trainers.rows) {
          await client.query(
            `insert into training_session_trainers (session_id, user_id) values ($1, $2) on conflict do nothing`,
            [session.id, trainer.id]
          );

        }
      }
    }

    return fetchProgramWithSessions(client, payload.id);
  }

  function normalizeParticipantValue(value) {
    return String(value ?? '')
      .trim()
      .toLowerCase();
  }

  function getParticipantFullName(participant) {
    return `${participant?.firstName ?? ''} ${participant?.lastName ?? ''}`.trim().replace(/\s+/g, ' ');
  }

  function getParticipantLabel(participant) {
    return getParticipantFullName(participant) || String(participant?.email ?? '').trim() || 'participant non renseigne';
  }

  function getParticipantIdentityKeys(participant) {
    const email = normalizeParticipantValue(participant?.email);
    const fullName = normalizeParticipantValue(getParticipantFullName(participant));
    const role = normalizeParticipantValue(participant?.role);
    const keys = [];

    if (email) {
      keys.push(`email:${email}`);
    }

    if (fullName) {
      keys.push(role ? `identity:${fullName}|${role}` : `identity:${fullName}`);
    }

    return keys;
  }

  function findDuplicateRegistration(existingRows, incomingRegistration) {
    const existingRegistrations = existingRows.map(normalizeRegistrationRow);

    for (const existingRegistration of existingRegistrations) {
      if (existingRegistration.id === incomingRegistration.id) {
        continue;
      }

      if (existingRegistration.cancellationStatus === 'approved') {
        continue;
      }

      for (const incomingParticipant of incomingRegistration.participants ?? []) {
        const incomingKeys = getParticipantIdentityKeys(incomingParticipant);

        if (incomingKeys.length === 0) {
          continue;
        }

        for (const existingParticipant of existingRegistration.participants ?? []) {
          if (existingParticipant?.cancellationStatus === 'approved') {
            continue;
          }
          const existingKeys = new Set(getParticipantIdentityKeys(existingParticipant));
          const isDuplicate = incomingKeys.some((key) => existingKeys.has(key));

          if (isDuplicate) {
            const error = new Error('duplicate_participant_in_session');
            error.statusCode = 409;
            error.errorCode = 'duplicate_participant_in_session';
            error.userMessage = `Le candidat ${getParticipantLabel(incomingParticipant)} est deja inscrit sur cette session.`;
            return error;
          }
        }
      }
    }

    return null;
  }

  function getNormalizedProfessionalProfileFromBody(body) {
    if (body?.professionalProfile === null) {
      return null;
    }

    return normalizeProfessionalProfile(body?.professionalProfile);
  }

  async function adjustSessionSeats(client, sessionId, profile, delta) {
    const category = getVisitorCategory(profile);

    if (!category || delta === 0) {
      return;
    }

    const sessionResult = await client.query(
      `
        select seats
        from training_sessions
        where id = $1
        for update
      `,
      [sessionId]
    );

    if (sessionResult.rowCount === 0) {
      const error = new Error('session_not_found');
      error.statusCode = 404;
      throw error;
    }

    const seats = sessionResult.rows[0].seats ?? {};
    const capacityMode =
      seats.capacityMode === 'standard_13_split' || seats.capacityMode === 'top_13_shared'
        ? seats.capacityMode
        : 'by_profile';
    const sharedCategories =
      capacityMode === 'top_13_shared'
        ? ['ghef_medical', 'ghef_paramedical', 'external_medical', 'external_paramedical']
        : capacityMode === 'standard_13_split'
          ? category.endsWith('_medical')
            ? ['ghef_medical', 'external_medical']
            : ['ghef_paramedical', 'external_paramedical']
          : [category];
    const seat = seats[sharedCategories[0]];

    if (!seat) {
      const error = new Error('seat_category_not_found');
      error.statusCode = 409;
      throw error;
    }

    const total = Number(seat.total) || 0;
    const available = Number(seat.available) || 0;
    const nextAvailable = available + delta;

    if (nextAvailable < 0) {
      const error = new Error('not_enough_seats');
      error.statusCode = 409;
      throw error;
    }

    const nextSeats = sharedCategories.reduce(
      (next, targetCategory) => ({
        ...next,
        [targetCategory]: {
          ...next[targetCategory],
          available: Math.min(total, nextAvailable),
        },
      }),
      { ...seats }
    );

    await client.query(
      `
        update training_sessions
        set seats = $2::jsonb
        where id = $1
      `,
      [sessionId, JSON.stringify(nextSeats)]
    );
  }

  async function insertRegistration(client, registration) {
    const result = await client.query(
      `
        insert into registrations (
          id,
          program_id,
          session_id,
          submitted_at,
          requester_user_id,
          profile,
          requester_name,
          requester_email,
          requester_phone,
          requester_service,
          requester_site,
          manager_email,
          manager_name,
          service_head_email,
          pole_head_email,
          head_validation_confirmed,
          participants,
          workflow_status,
          cancellation_status,
          cancellation_requested_at,
          cancellation_reason
        ) values (
          $1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17::jsonb, $18, $19, $20, $21
        )
        returning *
      `,
      [
        registration.id,
        registration.programId,
        registration.sessionId,
        registration.submittedAt,
        registration.requesterUserId || null,
        JSON.stringify(registration.profile),
        registration.requesterName,
        registration.requesterEmail,
        registration.requesterPhone || '',
        registration.requesterService || '',
        registration.requesterSite || '',
        registration.managerEmail || null,
        registration.managerName || null,
        registration.serviceHeadEmail || null,
        registration.poleHeadEmail || null,
        registration.headValidationConfirmed === true,
        JSON.stringify(registration.participants),
        registration.workflowStatus,
        registration.cancellationStatus || null,
        registration.cancellationRequestedAt || null,
        registration.cancellationReason || null,
      ]
    );

    return normalizeRegistrationRow(result.rows[0]);
  }

  return {
    loadGlobalAdminTemplates,
    buildUserAccountConfirmationMail,
    buildUserComplaintMail,
    resolveAdministrativeNotificationRecipients,
    buildRegistrationCancellationRequestMail,
    buildRegistrationManagerApprovalMail,
    buildRegistrationAdministrativeNotificationMail,
    updateUserAccountById,
    normalizeAdminTemplatesPayload,
    normalizeQualiopiEvidenceItemsPayload,
    persistTemplateSourceFiles,
    extractUploadedAssetIdFromUrl,
    persistUploadedAsset,
    sanitizeFileSegment,
    normalizeFiapStartAnswers,
    normalizeFiapEndAnswers,
    isFiapStartComplete,
    isFiapEndComplete,
    hasNonEmptyCheckInAnswer,
    formatCheckInMissingItemLabel,
    getCheckInClosureState,
    buildGeneratedDocumentReplacements,
    applyGeneratedTemplateTokens,
    formatAnswerKeyLabel,
    formatAnswerValue,
    buildAnswerEntries,
    resolveProgramDocument,
    persistBinaryUploadedAsset,
    embedOptionalPdfImage,
    fetchProgramWithSessions,
    upsertProgramWithSessions,
    findDuplicateRegistration,
    getNormalizedProfessionalProfileFromBody,
    queueRegistrationStatusMailJob,
    queueRegistrationLifecycleMailJobs,
    adjustSessionSeats,
    insertRegistration,
  };
}
