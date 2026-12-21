import { isParticipantAssignment } from '../trainerDocumentService.js';
import { DEFAULT_ADMIN_ACCESS_PROFILES } from '../adminAccess.js';

const SYSTEM_ADMIN_ACCOUNTS = [
  {
    username: 'admin',
    aliases: ['administrateur'],
    role: 'admin',
    label: 'Administrateur',
    description: 'Acces complet : fiches, documents, exports et reinitialisation.',
    email: 'admin@simghef.local',
    profileId: 'profile-admin-full',
    developmentInitialPassword: 'simuweb-demo',
    bootstrapPasswordEnvironmentVariable: 'ADMIN_BOOTSTRAP_PASSWORD',
  },
  {
    username: 'secretaire',
    aliases: ['secrétaire', 'secretariat', 'secrétariat'],
    role: 'secretary',
    label: 'Secretaire',
    description: 'Suivi des sessions, inscriptions, emargements et exports.',
    email: 'secretaire@simghef.local',
    profileId: 'profile-secretary-standard',
    developmentInitialPassword: 'simuweb-secretaire',
    bootstrapPasswordEnvironmentVariable: 'SECRETARY_BOOTSTRAP_PASSWORD',
  },
];

// Réponse identique, que le compte existe ou non : évite l’énumération d’adresses.
const PASSWORD_RESET_REQUEST_ACCEPTED_MESSAGE =
  'Si un compte correspond à cet e-mail, un message de réinitialisation va être envoyé.';

function shouldExposePasswordResetTokenInResponse(smtpConfigured) {
  return process.env.NODE_ENV !== 'production' && !smtpConfigured;
}

export function getSystemAdminBootstrapPassword(account, env = process.env) {
  if (env.NODE_ENV !== 'production') {
    return account.developmentInitialPassword;
  }

  const password = typeof env[account.bootstrapPasswordEnvironmentVariable] === 'string'
    ? env[account.bootstrapPasswordEnvironmentVariable].trim()
    : '';
  if (password.length >= 32 && password !== account.developmentInitialPassword) {
    return password;
  }

  const error = new Error(`${account.bootstrapPasswordEnvironmentVariable} required to create ${account.username}`);
  error.statusCode = 503;
  error.expose = true;
  throw error;
}

export async function ensureSystemAdminProfilesAndAccounts(pool, hashPassword, env = process.env) {
  for (const profile of DEFAULT_ADMIN_ACCESS_PROFILES) {
    await pool.query(
      `
        insert into admin_access_profiles (
          id,
          profile_key,
          label,
          description,
          role,
          permissions,
          system_profile
        )
        values ($1, $2, $3, $4, $5, $6::jsonb, true)
        on conflict (id) do update
        set
          profile_key = excluded.profile_key,
          label = excluded.label,
          description = excluded.description,
          role = excluded.role,
          permissions = excluded.permissions,
          system_profile = true
      `,
      [
        profile.id,
        profile.key,
        profile.label,
        profile.description,
        profile.role,
        JSON.stringify(profile.permissions),
      ]
    );
  }

  for (const account of SYSTEM_ADMIN_ACCOUNTS) {
    const existingAccount = await pool.query(
      `
        select username
        from admin_accounts
        where username = $1
        limit 1
      `,
      [account.username]
    );

    if (existingAccount.rowCount > 0) {
      await pool.query(
        `
          update admin_accounts
          set
            aliases = case
              when cardinality(aliases) = 0 then $2
              else aliases
            end,
            email = case
              when coalesce(email, '') = '' then $3
              else email
            end,
            profile_id = coalesce(profile_id, $4),
            updated_at = updated_at
          where username = $1
        `,
        [account.username, account.aliases, account.email, account.profileId]
      );
      continue;
    }

    const bootstrapPassword = getSystemAdminBootstrapPassword(account, env);
    await pool.query(
      `
        insert into admin_accounts (
          username,
          email,
          aliases,
          role,
          label,
          description,
          password_hash,
          profile_id
        )
        values ($1, $2, $3, $4, $5, $6, $7, $8)
        on conflict (username) do nothing
      `,
      [
        account.username,
        account.email,
        account.aliases,
        account.role,
        account.label,
        account.description,
        hashPassword(bootstrapPassword),
        account.profileId,
      ]
    );
  }
}

export default function registerAccountRoutes(app, deps) {
  const {
    asyncRoute,
    pool,
    crypto,
    normalizeLogin,
    verifyPassword,
    timingSafeStringEqual,
    appendActivityLog,
    setSessionCookie,
    setTrainerSessionCookie,
    buildAdminSessionCookiePayload,
    buildUserSessionCookiePayload,
    buildTrainerSessionCookiePayload,
    runtimeEnv = process.env,
    normalizeAdminSessionRow,
    normalizeTrainerSessionRow,
    hashPassword,
    getNormalizedProfessionalProfileFromBody,
    buildUserAccountConfirmationMail,
    getRequestPublicBaseUrl,
    readPublicFollowUpQuestionnaireToken,
    queueOutboundMailJob,
    normalizeUserSessionRow,
    normalizeUserAccountRow,
    isSmtpConfigured,
    triggerOutboundMailProcessing,
    requireAdminSessionContext,
    requireUserSessionContext,
    buildUserComplaintMail,
    resolveAdministrativeNotificationRecipients,
    asTrimmedString,
    complaintRecipientEmail,
    authorizeUserAccountAccess,
    updateUserAccountById,
    clearSessionCookie,
    clearTrainerSessionCookie,
    createPasswordResetToken,
    hashOpaqueToken,
    getTrainerAuthConfig,
    normalizeAdminPermissions,
    loadGlobalAdminTemplates,
    fetchProgramWithSessions,
    formatLongDateLabel,
    markFollowUpCampaignResponded,
    normalizeActivityActor,
  } = deps;

  const AUTH_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
  const AUTH_RATE_LIMIT_MAX_FAILURES = 10;
  const authFailureBuckets = new Map();
  const authFailureBucketCleanupInterval = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of authFailureBuckets) {
      if (entry.resetAt <= now) {
        authFailureBuckets.delete(key);
      }
    }
  }, 60 * 60 * 1000);
  authFailureBucketCleanupInterval.unref?.();

  const getRequestIp = (req) => {
    const forwardedHeader = req.headers['x-forwarded-for'];
    const forwarded =
      typeof forwardedHeader === 'string'
        ? forwardedHeader.split(',')[0]?.trim()
        : Array.isArray(forwardedHeader)
          ? forwardedHeader[0]?.split(',')[0]?.trim()
          : '';

    return forwarded || req.ip || req.socket?.remoteAddress || 'unknown';
  };

  const buildAuthRateLimitKey = (scope, req, loginHint) =>
    `${scope}:${getRequestIp(req)}:${typeof loginHint === 'string' && loginHint.trim() ? loginHint.trim() : '*'}`;

  const getActiveAuthFailureEntry = (key, now = Date.now()) => {
    const entry = authFailureBuckets.get(key);

    if (!entry) {
      return null;
    }

    if (entry.resetAt <= now) {
      authFailureBuckets.delete(key);
      return null;
    }

    return entry;
  };

  const enforceAuthRateLimit = (req, res, scope, loginHint) => {
    const now = Date.now();
    const key = buildAuthRateLimitKey(scope, req, loginHint);
    const entry = getActiveAuthFailureEntry(key, now);

    if (entry && entry.failures >= AUTH_RATE_LIMIT_MAX_FAILURES) {
      const retryAfterSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.set('Retry-After', String(retryAfterSeconds));
      res.status(429).json({
        ok: false,
        error: 'too_many_attempts',
        message: 'Trop de tentatives de connexion. Merci de réessayer dans quelques minutes.',
      });
      return null;
    }

    return key;
  };

  const recordAuthFailure = (key) => {
    const now = Date.now();
    const entry = getActiveAuthFailureEntry(key, now);

    if (entry) {
      authFailureBuckets.set(key, {
        failures: entry.failures + 1,
        resetAt: entry.resetAt,
      });
      return;
    }

    authFailureBuckets.set(key, {
      failures: 1,
      resetAt: now + AUTH_RATE_LIMIT_WINDOW_MS,
    });
  };

  const clearAuthFailures = (key) => {
    authFailureBuckets.delete(key);
  };

  const requireFullAdminSession = async (req, res) => {
    const adminContext = await requireAdminSessionContext(req, res);
    if (!adminContext) {
      return null;
    }

    if (adminContext.session.role !== 'admin') {
      res.status(403).json({
        ok: false,
        error: 'forbidden',
        message: "Seul un compte administrateur peut gérer les profils et comptes du back-office.",
      });
      return null;
    }

    return adminContext;
  };

  const normalizeAdminAccessProfileRow = (row) => ({
    id: asTrimmedString(row.id),
    key: asTrimmedString(row.profile_key),
    label: asTrimmedString(row.label),
    description: asTrimmedString(row.description),
    role: row.role === 'secretary' ? 'secretary' : 'admin',
    permissions: normalizeAdminPermissions(row.permissions, row.role === 'secretary' ? 'secretary' : 'admin'),
    systemProfile: row.system_profile === true,
    createdAt: row.created_at?.toISOString?.() ?? row.created_at,
    updatedAt: row.updated_at?.toISOString?.() ?? row.updated_at,
  });

  const normalizeAdminAccountDetailsRow = (row) => ({
    username: asTrimmedString(row.username),
    email: asTrimmedString(row.email),
    label: asTrimmedString(row.label),
    description: asTrimmedString(row.description),
    aliases: Array.isArray(row.aliases)
      ? row.aliases.filter((item) => typeof item === 'string').map((item) => item.trim()).filter(Boolean)
      : [],
    role: row.role === 'secretary' ? 'secretary' : 'admin',
    profileId: asTrimmedString(row.profile_id),
    profileLabel: asTrimmedString(row.profile_label),
    permissions: normalizeAdminPermissions(row.permissions, row.role === 'secretary' ? 'secretary' : 'admin'),
    createdAt: row.created_at?.toISOString?.() ?? row.created_at,
    updatedAt: row.updated_at?.toISOString?.() ?? row.updated_at,
  });

  const deleteUserAccountById = async (req, res, userId, adminContext) => {
    const client = await pool.connect();

    try {
      await client.query('begin');

      const existing = await client.query(
        `
          select id, full_name, email
          from user_accounts
          where id = $1
          limit 1
        `,
        [userId]
      );

      if (existing.rowCount === 0) {
        await client.query('rollback');
        res.status(404).json({
          ok: false,
          error: 'user_not_found',
          message: 'Compte introuvable.',
        });
        return;
      }

      await client.query(
        `
          update registrations
          set requester_user_id = null
          where requester_user_id = $1
        `,
        [userId]
      );

      await client.query(
        `
          update outbound_mail_jobs
          set related_user_id = null
          where related_user_id = $1
        `,
        [userId]
      );

      await client.query(
        `
          update follow_up_questionnaire_responses
          set user_account_id = null
          where user_account_id = $1
        `,
        [userId]
      );

      await client.query(
        `
          delete from user_accounts
          where id = $1
        `,
        [userId]
      );

      await client.query('commit');

      const actor = normalizeActivityActor(
        req.body?.actor,
        adminContext.session.role === 'secretary' ? 'secretary' : 'admin',
        adminContext.session.label || adminContext.session.username || 'Back-office'
      );
      void appendActivityLog(pool, {
        actorRole: actor.role,
        actorLabel: actor.label,
        actionKey: 'user_account_deleted',
        targetType: 'user_account',
        targetId: existing.rows[0].id,
        targetLabel: existing.rows[0].full_name || existing.rows[0].email,
        details: {
          email: existing.rows[0].email,
        },
      }).catch((activityError) => console.error('activity_log_error', activityError));

      res.json({
        ok: true,
        message: `Compte utilisateur supprimé : ${existing.rows[0].full_name || existing.rows[0].email}.`,
      });
    } catch (error) {
      await client.query('rollback');

      if (error?.code === '23503') {
        res.status(409).json({
          ok: false,
          error: 'user_account_delete_blocked',
          message:
            'Ce compte est encore lié à des données serveur. Merci de réessayer après nettoyage des références associées.',
        });
        return;
      }

      throw error;
    } finally {
      client.release();
    }
  };

  const normalizeFollowUpAnswers = (value) => {
    if (!value || typeof value !== 'object') {
      return {};
    }

    return Object.fromEntries(
      Object.entries(value)
        .map(([key, item]) => [asTrimmedString(key), typeof item === 'string' ? item.trim() : ''])
        .filter(([key]) => Boolean(key))
    );
  };

  const normalizeFollowUpQuestionnaireRow = (row) => ({
    id: asTrimmedString(row.id),
    programId: asTrimmedString(row.program_id),
    sessionId: asTrimmedString(row.session_id),
    registrationId: asTrimmedString(row.registration_id) || undefined,
    userAccountId: asTrimmedString(row.user_account_id) || undefined,
    respondentEmail: asTrimmedString(row.respondent_email),
    questionnaireStage: 'follow_up',
    answers: normalizeFollowUpAnswers(row.answers),
    completedAt: row.completed_at?.toISOString?.() ?? row.completed_at ?? undefined,
    createdAt: row.created_at?.toISOString?.() ?? row.created_at,
    updatedAt: row.updated_at?.toISOString?.() ?? row.updated_at,
  });

  const buildPublicFollowUpIntroduction = (program, session) =>
    [
      `Vous avez été en formation par simulation à SIMGHEF sur la thématique : « ${program.title} »${session ? `, lors de la session du ${formatLongDateLabel(session.date)}` : ''}.`,
      'Afin d’évaluer, avec un peu de recul, les bénéfices de votre passage chez nous et ce qui a réellement été transféré dans votre pratique, pouvez-vous répondre à quelques questions ?',
      'Je vous remercie par avance pour votre retour.',
    ].join(' ');

  const resolvePublicFollowUpQuestionnaireContext = async (token) => {
    const tokenPayload = readPublicFollowUpQuestionnaireToken(token);
    if (!tokenPayload) {
      return null;
    }

    const [program, templates, responseResult] = await Promise.all([
      fetchProgramWithSessions(pool, tokenPayload.programId),
      loadGlobalAdminTemplates(pool),
      pool.query(
        `
          select *
          from follow_up_questionnaire_responses
          where questionnaire_stage = 'follow_up'
            and session_id = $1
            and respondent_email = $2
          limit 1
        `,
        [tokenPayload.sessionId, tokenPayload.respondentEmail]
      ),
    ]);

    if (!program) {
      return null;
    }

    const session = Array.isArray(program.sessions)
      ? program.sessions.find((candidate) => candidate.id === tokenPayload.sessionId) ?? null
      : null;

    if (!session) {
      return null;
    }

    const followUpQuestionnaireConfig =
      program.questionnaireOverrides && typeof program.questionnaireOverrides === 'object'
        ? program.questionnaireOverrides.follow_up
        : null;
    if (followUpQuestionnaireConfig?.isActive === false) {
      return null;
    }

    const sourceMode =
      followUpQuestionnaireConfig?.sourceMode === 'url'
        ? 'url'
        : followUpQuestionnaireConfig?.sourceMode === 'ai_generated'
          ? 'ai_generated'
          : 'json_import';
    const definition =
      sourceMode === 'url'
        ? null
        : followUpQuestionnaireConfig?.definition && followUpQuestionnaireConfig.definition.enabled !== false
          ? followUpQuestionnaireConfig.definition
          : templates.candidateQuestionnaires?.follow_up;
    if (sourceMode !== 'url' && (!definition || definition.enabled === false)) {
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
    const followUpDocument = templates.documents.find((candidate) => candidate.id === followUpDocumentId) ?? null;
    const response = responseResult.rowCount > 0 ? normalizeFollowUpQuestionnaireRow(responseResult.rows[0]) : null;
    const preferredRegistrationId =
      tokenPayload.registrationId || asTrimmedString(responseResult.rows[0]?.registration_id) || '';
    const registrationProfileResult = preferredRegistrationId
      ? await pool.query(
          `
            select profile
            from registrations
            where id = $1
            limit 1
          `,
          [preferredRegistrationId]
        )
      : null;
    const respondentDiscipline =
      registrationProfileResult?.rowCount && registrationProfileResult.rows[0]?.profile?.discipline === 'medical'
        ? 'medical'
        : registrationProfileResult?.rowCount && registrationProfileResult.rows[0]?.profile?.discipline === 'paramedical'
          ? 'paramedical'
          : null;

    return {
      tokenPayload,
      program,
      session,
      definition,
      sourceMode,
      followUpDocument,
      response,
      respondentDiscipline,
    };
  };

  app.post(
    '/trainer/auth/login',
    asyncRoute(async (req, res) => {
      const trainerConfig = getTrainerAuthConfig();
      const username = normalizeLogin(req.body?.username);
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const rateLimitKey = enforceAuthRateLimit(req, res, 'trainer_login', username);

      if (!rateLimitKey) {
        return;
      }

      if (!username || !password) {
        recordAuthFailure(rateLimitKey);
        res.status(400).json({
          ok: false,
          error: 'invalid_credentials',
          message: 'Identifiant formateur ou mot de passe manquant.',
        });
        return;
      }

      if (
        !timingSafeStringEqual(username, trainerConfig.username) ||
        !timingSafeStringEqual(password, trainerConfig.password)
      ) {
        recordAuthFailure(rateLimitKey);
        res.status(401).json({
          ok: false,
          error: 'invalid_credentials',
          message: 'Identifiants formateur invalides.',
        });
        return;
      }

      clearAuthFailures(rateLimitKey);
      setTrainerSessionCookie(res, req, buildTrainerSessionCookiePayload(trainerConfig.username));
      res.json({
        ok: true,
        session: normalizeTrainerSessionRow({
          username: trainerConfig.username,
          displayName: trainerConfig.displayName,
        }),
      });
    })
  );

  app.post(
    '/admin/auth/login',
    asyncRoute(async (req, res) => {
      const username = normalizeLogin(req.body?.username);
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const rateLimitKey = enforceAuthRateLimit(req, res, 'admin_login', username);

      if (!rateLimitKey) {
        return;
      }

      if (!username || !password) {
        recordAuthFailure(rateLimitKey);
        res.status(400).json({
          ok: false,
          error: 'invalid_credentials',
          message: 'Login administrateur ou mot de passe manquant.',
        });
        return;
      }

      const result = await pool.query(
        `
          select
            admin_accounts.username,
            admin_accounts.email,
            admin_accounts.role,
            admin_accounts.aliases,
            admin_accounts.label,
            admin_accounts.profile_id,
            admin_accounts.password_hash,
            admin_access_profiles.label as profile_label,
            admin_access_profiles.permissions
          from admin_accounts
          left join admin_access_profiles
            on admin_access_profiles.id = admin_accounts.profile_id
          where username = $1 or $1 = any(aliases)
          limit 1
        `,
        [username]
      );

      if (result.rowCount === 0 || !verifyPassword(password, result.rows[0].password_hash)) {
        recordAuthFailure(rateLimitKey);
        res.status(401).json({
          ok: false,
          error: 'invalid_credentials',
          message: 'Identifiants administrateur invalides.',
        });
        return;
      }

      clearAuthFailures(rateLimitKey);
      void appendActivityLog(pool, {
        actorRole: result.rows[0].role === 'secretary' ? 'secretary' : 'admin',
        actorLabel: result.rows[0].username,
        actionKey: 'admin_login',
        targetType: 'admin_account',
        targetId: result.rows[0].username,
        targetLabel: result.rows[0].username,
        details: {
          role: result.rows[0].role === 'secretary' ? 'secretary' : 'admin',
        },
      }).catch((activityError) => console.error('activity_log_error', activityError));

      setSessionCookie(res, req, buildAdminSessionCookiePayload(result.rows[0]));

      res.json({ ok: true, session: normalizeAdminSessionRow(result.rows[0]) });
    })
  );

  app.patch(
    '/admin/accounts/:username/password',
    asyncRoute(async (req, res) => {
      const targetUsername = normalizeLogin(req.params.username);
      const actorUsername = normalizeLogin(req.body?.actorUsername);
      const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

      if (!targetUsername || !actorUsername || !currentPassword || !newPassword) {
        res.status(400).json({
          ok: false,
          error: 'invalid_password_payload',
          message: 'Merci de renseigner le mot de passe actuel du compte connecté et le nouveau mot de passe.',
        });
        return;
      }

      if (newPassword.length < 8) {
        res.status(400).json({
          ok: false,
          error: 'invalid_password',
          message: 'Le nouveau mot de passe doit contenir au moins 8 caracteres.',
        });
        return;
      }

      const actorResult = await pool.query(
        `
          select username, role, password_hash
          from admin_accounts
          where username = $1
          limit 1
        `,
        [actorUsername]
      );

      if (actorResult.rowCount === 0 || !verifyPassword(currentPassword, actorResult.rows[0].password_hash)) {
        res.status(403).json({
          ok: false,
          error: 'invalid_current_password',
          message: 'Le mot de passe actuel du compte connecté est incorrect.',
        });
        return;
      }

      const targetResult = await pool.query(
        `
          select username, role
          from admin_accounts
          where username = $1
          limit 1
        `,
        [targetUsername]
      );

      if (targetResult.rowCount === 0) {
        res.status(404).json({
          ok: false,
          error: 'admin_account_not_found',
          message: 'Compte administrateur introuvable.',
        });
        return;
      }

      const actorAccount = actorResult.rows[0];
      const targetAccount = targetResult.rows[0];
      const actorRole = actorAccount.role === 'secretary' ? 'secretary' : 'admin';

      if (actorRole === 'secretary' && targetAccount.username !== actorAccount.username) {
        res.status(403).json({
          ok: false,
          error: 'forbidden_password_change',
          message: 'Le compte secretaire peut uniquement modifier son propre mot de passe.',
        });
        return;
      }

      await pool.query(
        `
          update admin_accounts
          set password_hash = $2
          where username = $1
        `,
        [targetAccount.username, hashPassword(newPassword)]
      );

      void appendActivityLog(pool, {
        actorRole,
        actorLabel: actorAccount.username,
        actionKey: 'admin_password_updated',
        targetType: 'admin_account',
        targetId: targetAccount.username,
        targetLabel: targetAccount.username,
        details: {
          targetRole: targetAccount.role === 'secretary' ? 'secretary' : 'admin',
        },
      }).catch((activityError) => console.error('activity_log_error', activityError));

      res.json({
        ok: true,
        message:
          targetAccount.username === actorAccount.username
            ? 'Votre mot de passe a ete mis a jour.'
            : `Mot de passe mis a jour pour le compte ${targetAccount.username}.`,
      });
    })
  );

  app.post(
    '/admin/auth/password-reset-request',
    asyncRoute(async (req, res) => {
      const email = normalizeLogin(req.body?.email);

      if (!email) {
        res.status(400).json({
          ok: false,
          error: 'missing_email',
          message: 'Merci de renseigner un e-mail pour demander la reinitialisation du mot de passe.',
        });
        return;
      }

      const existing = await pool.query(
        `
          select username, email, label
          from admin_accounts
          where email = $1
          limit 1
        `,
        [email]
      );

      if (existing.rowCount === 0) {
        res.json({ ok: true, message: PASSWORD_RESET_REQUEST_ACCEPTED_MESSAGE });
        return;
      }

      const token = createPasswordResetToken();
      const hashedToken = hashOpaqueToken(token);
      const publicBaseUrl = getRequestPublicBaseUrl(req);
      const resetLink = publicBaseUrl
        ? `${publicBaseUrl}/admin?mode=reset&token=${encodeURIComponent(token)}`
        : '';

      await pool.query(
        `
          update admin_accounts
          set
            reset_token = $2,
            reset_token_expires_at = now() + interval '1 hour'
          where username = $1
        `,
        [existing.rows[0].username, hashedToken]
      );

      const queuedMail = await queueOutboundMailJob(pool, {
        jobKind: 'password_reset',
        recipientEmail: existing.rows[0].email,
        recipientName: existing.rows[0].label || existing.rows[0].username,
        subject: 'Réinitialisation de votre mot de passe back-office SIMGHEF',
        bodyText: [
          'Une demande de réinitialisation du mot de passe back-office a été enregistrée.',
          '',
          `Code de réinitialisation : ${token}`,
          ...(resetLink ? ['', `Lien direct : ${resetLink}`] : []),
          '',
          'Ce code est valable 1 heure.',
          "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.",
        ].join('\n'),
        status: 'queued',
        metadata: {
          kind: 'admin_password_reset',
          username: existing.rows[0].username,
        },
      });

      void appendActivityLog(pool, {
        actorRole: 'system',
        actorLabel: 'Back-office',
        actionKey: 'mail_job_queued',
        targetType: 'outbound_mail_job',
        targetId: queuedMail.id,
        targetLabel: existing.rows[0].email,
        details: {
          jobKind: queuedMail.jobKind,
          status: queuedMail.status,
          kind: 'admin_password_reset',
        },
      }).catch((activityError) => console.error('activity_log_error', activityError));

      triggerOutboundMailProcessing();

      const exposeToken = shouldExposePasswordResetTokenInResponse(isSmtpConfigured());
      res.json({
        ok: true,
        message: exposeToken
          ? 'Demande de reinitialisation enregistree. Le code de demonstration reste visible tant que le SMTP reel n est pas branche.'
          : PASSWORD_RESET_REQUEST_ACCEPTED_MESSAGE,
        ...(exposeToken ? { token } : {}),
      });
    })
  );

  app.post(
    '/admin/auth/password-reset',
    asyncRoute(async (req, res) => {
      const token = asTrimmedString(req.body?.token);
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!token || !password) {
        res.status(400).json({
          ok: false,
          error: 'invalid_reset_payload',
          message: 'Merci de renseigner le code de reinitialisation et le nouveau mot de passe.',
        });
        return;
      }

      if (password.length < 8) {
        res.status(400).json({
          ok: false,
          error: 'invalid_password',
          message: 'Le mot de passe doit contenir au moins 8 caracteres.',
        });
        return;
      }

      const hashedToken = hashOpaqueToken(token);
      const existing = await pool.query(
        `
          -- Keep the raw-token fallback temporarily so older reset links remain consumable
          -- during the hash rollout. Remove $2 once production rows have been normalized.
          select username, email, label, reset_token_expires_at
          from admin_accounts
          where reset_token in ($1, $2)
          limit 1
        `,
        [hashedToken, token]
      );

      if (existing.rowCount === 0) {
        res.status(404).json({
          ok: false,
          error: 'reset_token_not_found',
          message: 'Ce code de reinitialisation est invalide.',
        });
        return;
      }

      const expiresAt = existing.rows[0].reset_token_expires_at;
      if (!expiresAt || new Date(expiresAt).getTime() < Date.now()) {
        res.status(410).json({
          ok: false,
          error: 'reset_token_expired',
          message: 'Ce code de reinitialisation a expire. Merci de refaire une demande.',
        });
        return;
      }

      await pool.query(
        `
          update admin_accounts
          set
            password_hash = $2,
            reset_token = null,
            reset_token_expires_at = null
          where username = $1
        `,
        [existing.rows[0].username, hashPassword(password)]
      );

      res.json({
        ok: true,
        message: 'Mot de passe back-office mis a jour avec succes. Vous pouvez maintenant vous reconnecter.',
      });
    })
  );

  app.get(
    '/admin/access-profiles',
    asyncRoute(async (req, res) => {
      const adminContext = await requireFullAdminSession(req, res);
      if (!adminContext) {
        return;
      }

      const result = await pool.query(
        `
          select *
          from admin_access_profiles
          order by system_profile desc, role asc, label asc
        `
      );

      res.json({
        ok: true,
        profiles: result.rows.map(normalizeAdminAccessProfileRow),
      });
    })
  );

  app.post(
    '/admin/access-profiles',
    asyncRoute(async (req, res) => {
      const adminContext = await requireFullAdminSession(req, res);
      if (!adminContext) {
        return;
      }

      const label = asTrimmedString(req.body?.label);
      const description = asTrimmedString(req.body?.description);
      const role = req.body?.role === 'secretary' ? 'secretary' : 'admin';
      const permissions = normalizeAdminPermissions(req.body?.permissions, role);

      if (!label) {
        res.status(400).json({
          ok: false,
          error: 'invalid_profile_payload',
          message: 'Merci de renseigner un nom de profil.',
        });
        return;
      }

      const profileId = crypto.randomUUID();
      const profileKey = `custom_${profileId.slice(0, 8)}`;
      const result = await pool.query(
        `
          insert into admin_access_profiles (
            id,
            profile_key,
            label,
            description,
            role,
            permissions,
            system_profile
          ) values ($1, $2, $3, $4, $5, $6::jsonb, false)
          returning *
        `,
        [profileId, profileKey, label, description, role, JSON.stringify(permissions)]
      );

      res.status(201).json({
        ok: true,
        profile: normalizeAdminAccessProfileRow(result.rows[0]),
        message: 'Profil d’accès back-office créé.',
      });
    })
  );

  app.patch(
    '/admin/access-profiles/:profileId',
    asyncRoute(async (req, res) => {
      const adminContext = await requireFullAdminSession(req, res);
      if (!adminContext) {
        return;
      }

      const profileId = asTrimmedString(req.params.profileId);
      const existing = await pool.query(
        `
          select *
          from admin_access_profiles
          where id = $1
          limit 1
        `,
        [profileId]
      );

      if (existing.rowCount === 0) {
        res.status(404).json({
          ok: false,
          error: 'admin_access_profile_not_found',
          message: 'Profil d’accès introuvable.',
        });
        return;
      }

      const current = existing.rows[0];
      const nextLabel = asTrimmedString(req.body?.label) || current.label;
      const nextDescription =
        Object.prototype.hasOwnProperty.call(req.body ?? {}, 'description')
          ? asTrimmedString(req.body?.description)
          : current.description;
      const nextRole = req.body?.role === 'secretary' ? 'secretary' : req.body?.role === 'admin' ? 'admin' : current.role;
      const nextPermissions = normalizeAdminPermissions(req.body?.permissions ?? current.permissions, nextRole);

      if (!nextLabel) {
        res.status(400).json({
          ok: false,
          error: 'invalid_profile_payload',
          message: 'Merci de renseigner un nom de profil.',
        });
        return;
      }

      if (current.system_profile === true && nextRole !== current.role) {
        res.status(400).json({
          ok: false,
          error: 'system_profile_role_locked',
          message: 'Le rôle de base d’un profil système ne peut pas être modifié.',
        });
        return;
      }

      const result = await pool.query(
        `
          update admin_access_profiles
          set
            label = $2,
            description = $3,
            role = $4,
            permissions = $5::jsonb
          where id = $1
          returning *
        `,
        [profileId, nextLabel, nextDescription, nextRole, JSON.stringify(nextPermissions)]
      );

      res.json({
        ok: true,
        profile: normalizeAdminAccessProfileRow(result.rows[0]),
        message: 'Profil d’accès mis à jour.',
      });
    })
  );

  app.delete(
    '/admin/access-profiles/:profileId',
    asyncRoute(async (req, res) => {
      const adminContext = await requireFullAdminSession(req, res);
      if (!adminContext) {
        return;
      }

      const profileId = asTrimmedString(req.params.profileId);
      const existing = await pool.query(
        `
          select *
          from admin_access_profiles
          where id = $1
          limit 1
        `,
        [profileId]
      );

      if (existing.rowCount === 0) {
        res.status(404).json({
          ok: false,
          error: 'admin_access_profile_not_found',
          message: 'Profil d’accès introuvable.',
        });
        return;
      }

      if (existing.rows[0].system_profile === true) {
        res.status(400).json({
          ok: false,
          error: 'system_profile_locked',
          message: 'Ce profil système ne peut pas être supprimé.',
        });
        return;
      }

      const linkedAccounts = await pool.query(
        `
          select count(*)::int as count
          from admin_accounts
          where profile_id = $1
        `,
        [profileId]
      );

      if ((linkedAccounts.rows[0]?.count ?? 0) > 0) {
        res.status(400).json({
          ok: false,
          error: 'profile_still_linked',
          message: 'Ce profil est encore utilisé par un ou plusieurs comptes back-office.',
        });
        return;
      }

      await pool.query(
        `
          delete from admin_access_profiles
          where id = $1
        `,
        [profileId]
      );

      res.json({
        ok: true,
        message: 'Profil d’accès supprimé.',
      });
    })
  );

  app.get(
    '/admin/accounts',
    asyncRoute(async (req, res) => {
      const adminContext = await requireFullAdminSession(req, res);
      if (!adminContext) {
        return;
      }

      await ensureSystemAdminProfilesAndAccounts(pool, hashPassword, runtimeEnv);

      const result = await pool.query(
        `
          select
            admin_accounts.username,
            admin_accounts.email,
            admin_accounts.label,
            admin_accounts.description,
            admin_accounts.aliases,
            admin_accounts.role,
            admin_accounts.profile_id,
            admin_accounts.created_at,
            admin_accounts.updated_at,
            admin_access_profiles.label as profile_label,
            admin_access_profiles.permissions
          from admin_accounts
          left join admin_access_profiles
            on admin_access_profiles.id = admin_accounts.profile_id
          order by admin_accounts.created_at asc, admin_accounts.username asc
        `
      );

      res.json({
        ok: true,
        accounts: result.rows.map(normalizeAdminAccountDetailsRow),
      });
    })
  );

  app.post(
    '/admin/accounts',
    asyncRoute(async (req, res) => {
      const adminContext = await requireFullAdminSession(req, res);
      if (!adminContext) {
        return;
      }

      const username = normalizeLogin(req.body?.username);
      const email = normalizeLogin(req.body?.email);
      const label = asTrimmedString(req.body?.label);
      const description = asTrimmedString(req.body?.description);
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const profileId = asTrimmedString(req.body?.profileId);
      const aliases = Array.isArray(req.body?.aliases)
        ? req.body.aliases.filter((item) => typeof item === 'string').map((item) => normalizeLogin(item)).filter(Boolean)
        : [];

      if (!username || !email || !label || password.length < 8 || !profileId) {
        res.status(400).json({
          ok: false,
          error: 'invalid_admin_account_payload',
          message: 'Merci de renseigner le login, le nom affiché, l’e-mail, le profil et un mot de passe d’au moins 8 caractères.',
        });
        return;
      }

      const profileResult = await pool.query(
        `
          select *
          from admin_access_profiles
          where id = $1
          limit 1
        `,
        [profileId]
      );

      if (profileResult.rowCount === 0) {
        res.status(404).json({
          ok: false,
          error: 'admin_access_profile_not_found',
          message: 'Profil d’accès introuvable.',
        });
        return;
      }

      const profile = profileResult.rows[0];

      try {
        const result = await pool.query(
          `
            insert into admin_accounts (
              username,
              email,
              aliases,
              role,
              label,
              description,
              password_hash,
              profile_id
            ) values ($1, $2, $3, $4, $5, $6, $7, $8)
            returning username, email, label, description, aliases, role, profile_id, created_at, updated_at
          `,
          [
            username,
            email,
            aliases,
            profile.role === 'secretary' ? 'secretary' : 'admin',
            label,
            description,
            hashPassword(password),
            profile.id,
          ]
        );

        res.status(201).json({
          ok: true,
          account: normalizeAdminAccountDetailsRow({
            ...result.rows[0],
            profile_label: profile.label,
            permissions: profile.permissions,
          }),
          message: 'Compte back-office créé.',
        });
      } catch (error) {
        if (error.code === '23505') {
          res.status(409).json({
            ok: false,
            error: 'admin_account_already_exists',
            message: 'Un compte back-office existe déjà avec ce login ou cet e-mail.',
          });
          return;
        }

        throw error;
      }
    })
  );

  app.patch(
    '/admin/accounts/:username',
    asyncRoute(async (req, res) => {
      const adminContext = await requireFullAdminSession(req, res);
      if (!adminContext) {
        return;
      }

      const username = normalizeLogin(req.params.username);
      const existing = await pool.query(
        `
          select *
          from admin_accounts
          where username = $1
          limit 1
        `,
        [username]
      );

      if (existing.rowCount === 0) {
        res.status(404).json({
          ok: false,
          error: 'admin_account_not_found',
          message: 'Compte back-office introuvable.',
        });
        return;
      }

      const current = existing.rows[0];
      const nextEmail =
        Object.prototype.hasOwnProperty.call(req.body ?? {}, 'email')
          ? normalizeLogin(req.body?.email)
          : current.email;
      const nextLabel =
        Object.prototype.hasOwnProperty.call(req.body ?? {}, 'label')
          ? asTrimmedString(req.body?.label)
          : current.label;
      const nextDescription =
        Object.prototype.hasOwnProperty.call(req.body ?? {}, 'description')
          ? asTrimmedString(req.body?.description)
          : current.description;
      const nextAliases = Array.isArray(req.body?.aliases)
        ? req.body.aliases.filter((item) => typeof item === 'string').map((item) => normalizeLogin(item)).filter(Boolean)
        : current.aliases;
      const nextProfileId =
        Object.prototype.hasOwnProperty.call(req.body ?? {}, 'profileId')
          ? asTrimmedString(req.body?.profileId)
          : current.profile_id;

      if (!nextEmail || !nextLabel || !nextProfileId) {
        res.status(400).json({
          ok: false,
          error: 'invalid_admin_account_payload',
          message: 'Login, e-mail, nom affiché et profil sont obligatoires.',
        });
        return;
      }

      const profileResult = await pool.query(
        `
          select *
          from admin_access_profiles
          where id = $1
          limit 1
        `,
        [nextProfileId]
      );

      if (profileResult.rowCount === 0) {
        res.status(404).json({
          ok: false,
          error: 'admin_access_profile_not_found',
          message: 'Profil d’accès introuvable.',
        });
        return;
      }

      const profile = profileResult.rows[0];

      try {
        const result = await pool.query(
          `
            update admin_accounts
            set
              email = $2,
              aliases = $3,
              role = $4,
              label = $5,
              description = $6,
              profile_id = $7
            where username = $1
            returning username, email, label, description, aliases, role, profile_id, created_at, updated_at
          `,
          [
            username,
            nextEmail,
            nextAliases,
            profile.role === 'secretary' ? 'secretary' : 'admin',
            nextLabel,
            nextDescription,
            profile.id,
          ]
        );

        res.json({
          ok: true,
          account: normalizeAdminAccountDetailsRow({
            ...result.rows[0],
            profile_label: profile.label,
            permissions: profile.permissions,
          }),
          message: 'Compte back-office mis à jour.',
        });
      } catch (error) {
        if (error.code === '23505') {
          res.status(409).json({
            ok: false,
            error: 'admin_account_already_exists',
            message: 'Un autre compte back-office utilise déjà cet e-mail.',
          });
          return;
        }

        throw error;
      }
    })
  );

  app.delete(
    '/admin/accounts/:username',
    asyncRoute(async (req, res) => {
      const adminContext = await requireFullAdminSession(req, res);
      if (!adminContext) {
        return;
      }

      const username = normalizeLogin(req.params.username);
      if (username === adminContext.session.username) {
        res.status(400).json({
          ok: false,
          error: 'cannot_delete_current_admin',
          message: 'Le compte connecté ne peut pas se supprimer lui-même.',
        });
        return;
      }

      const existing = await pool.query(
        `
          select username, label, email
          from admin_accounts
          where username = $1
          limit 1
        `,
        [username]
      );

      if (existing.rowCount === 0) {
        res.status(404).json({
          ok: false,
          error: 'admin_account_not_found',
          message: 'Compte back-office introuvable.',
        });
        return;
      }

      await pool.query(
        `
          delete from admin_accounts
          where username = $1
        `,
        [username]
      );

      res.json({
        ok: true,
        message: `Compte back-office supprimé : ${existing.rows[0].label || existing.rows[0].username}.`,
      });
    })
  );

  app.post(
    '/users',
    asyncRoute(async (req, res) => {
      const login = normalizeLogin(req.body?.login);
      const email = normalizeLogin(req.body?.email);
      const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const professionalProfile = getNormalizedProfessionalProfileFromBody(req.body);

      if (!login || !email || !fullName || password.length < 8) {
        res.status(400).json({
          ok: false,
          error: 'invalid_user_payload',
          message: 'Merci de renseigner un login, un e-mail, un nom et un mot de passe d au moins 8 caracteres.',
        });
        return;
      }

      const client = await pool.connect();

      try {
        await client.query('begin');

        const result = await client.query(
          `
            insert into user_accounts (
              id,
              login,
              email,
              full_name,
              phone,
              site,
              service,
              professional_profile,
              password_hash
            ) values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)
            returning id, login, email, full_name, phone, site, service, professional_profile, account_role, created_at
          `,
          [
            crypto.randomUUID(),
            login,
            email,
            fullName,
            typeof req.body?.phone === 'string' ? req.body.phone.trim() : '',
            typeof req.body?.site === 'string' ? req.body.site.trim() : '',
            typeof req.body?.service === 'string' ? req.body.service.trim() : '',
            professionalProfile ? JSON.stringify(professionalProfile) : null,
            hashPassword(password),
          ]
        );

        const createdAccount = result.rows[0];
        const confirmationMail = buildUserAccountConfirmationMail(
          {
            login: createdAccount.login,
            email: createdAccount.email,
            fullName: createdAccount.full_name,
          },
          getRequestPublicBaseUrl(req)
        );

        const queuedMail = await queueOutboundMailJob(client, {
          jobKind: 'manual',
          recipientEmail: createdAccount.email,
          recipientName: createdAccount.full_name,
          subject: confirmationMail.subject,
          bodyText: confirmationMail.bodyText,
          relatedUserId: createdAccount.id,
          status: 'queued',
          metadata: {
            kind: 'user_account_confirmation',
            login: createdAccount.login,
          },
        });

        await client.query('commit');

        setSessionCookie(res, req, buildUserSessionCookiePayload(createdAccount));

        res.status(201).json({
          ok: true,
          session: normalizeUserSessionRow(createdAccount),
          account: normalizeUserAccountRow(createdAccount),
          message: isSmtpConfigured()
            ? 'Compte cree. Vous etes connecte. Un e-mail de confirmation va etre envoye.'
            : 'Compte cree. Vous etes connecte. Le message de confirmation a ete prepare dans la file serveur.',
        });

        void appendActivityLog(pool, {
          actorRole: 'user',
          actorLabel: createdAccount.login,
          actionKey: 'user_account_created',
          targetType: 'user_account',
          targetId: createdAccount.id,
          targetLabel: createdAccount.full_name || createdAccount.email,
          details: {
            email: createdAccount.email,
          },
        }).catch((activityError) => console.error('activity_log_error', activityError));

        void appendActivityLog(pool, {
          actorRole: 'system',
          actorLabel: 'Serveur mail',
          actionKey: 'mail_job_queued',
          targetType: 'outbound_mail_job',
          targetId: queuedMail.id,
          targetLabel: createdAccount.email,
          details: {
            jobKind: queuedMail.jobKind,
            status: queuedMail.status,
            kind: 'user_account_confirmation',
          },
        }).catch((activityError) => console.error('activity_log_error', activityError));

        triggerOutboundMailProcessing();
      } catch (error) {
        await client.query('rollback');

        if (error.code === '23505') {
          res.status(409).json({
            ok: false,
            error: 'user_already_exists',
            message: 'Un compte existe deja avec ce login ou cet e-mail.',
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
    '/users',
    asyncRoute(async (req, res) => {
      if (!(await requireAdminSessionContext(req, res))) {
        return;
      }

      const result = await pool.query(
        `
          select id, login, email, full_name, phone, site, service, professional_profile, account_role, created_at
          from user_accounts
          order by created_at desc
        `
      );

      res.json({
        ok: true,
        accounts: result.rows.map(normalizeUserAccountRow),
      });
    })
  );

  app.get(
    '/users/me',
    asyncRoute(async (req, res) => {
      const userContext = await requireUserSessionContext(req, res);

      if (!userContext) {
        return;
      }

      res.json({ ok: true, account: userContext.account });
    })
  );

  app.patch(
    '/users/me',
    asyncRoute(async (req, res) => {
      const userContext = await requireUserSessionContext(req, res);

      if (!userContext) {
        return;
      }

      await updateUserAccountById(req, res, userContext.session.userId);
    })
  );

  app.get(
    '/users/me/follow-up-questionnaires',
    asyncRoute(async (req, res) => {
      const userContext = await requireUserSessionContext(req, res);

      if (!userContext) {
        return;
      }

      const normalizedEmail = normalizeLogin(userContext.account.email);
      const result = await pool.query(
        `
          select *
          from follow_up_questionnaire_responses
          where questionnaire_stage = 'follow_up'
            and (
              user_account_id = $1
              or respondent_email = $2
            )
          order by updated_at desc, created_at desc
        `,
        [userContext.session.userId, normalizedEmail]
      );

      res.json({
        ok: true,
        responses: result.rows.map(normalizeFollowUpQuestionnaireRow),
      });
    })
  );

  app.get(
    '/admin/follow-up-questionnaire-responses',
    asyncRoute(async (req, res) => {
      if (!(await requireAdminSessionContext(req, res))) {
        return;
      }

      const result = await pool.query(
        `
          select *
          from follow_up_questionnaire_responses
          where questionnaire_stage = 'follow_up'
          order by updated_at desc, created_at desc
        `
      );

      res.json({
        ok: true,
        responses: result.rows.map(normalizeFollowUpQuestionnaireRow),
      });
    })
  );

  app.put(
    '/users/me/follow-up-questionnaires/:sessionId',
    asyncRoute(async (req, res) => {
      const userContext = await requireUserSessionContext(req, res);

      if (!userContext) {
        return;
      }

      const sessionId = asTrimmedString(req.params.sessionId);
      if (!sessionId) {
        res.status(400).json({
          ok: false,
          error: 'invalid_follow_up_session',
          message: 'Session de questionnaire à distance manquante.',
        });
        return;
      }

      const registrationsResult = await pool.query(
        `
          select id, program_id, session_id, requester_user_id, requester_email, participants, cancellation_status
          from registrations
          where session_id = $1
            and (cancellation_status is null or cancellation_status <> 'approved')
          order by submitted_at asc
        `,
        [sessionId]
      );

      const normalizedEmail = normalizeLogin(userContext.account.email);
      const linkedRegistrations = registrationsResult.rows.filter((row) => {
        if (asTrimmedString(row.requester_user_id) === userContext.session.userId) {
          return true;
        }

        if (normalizeLogin(row.requester_email) === normalizedEmail) {
          return true;
        }

        return Array.isArray(row.participants)
          ? row.participants.some(
              (participant) =>
                participant &&
                typeof participant === 'object' &&
                normalizeLogin(typeof participant.email === 'string' ? participant.email : '') === normalizedEmail
            )
          : false;
      });

      if (linkedRegistrations.length === 0) {
        res.status(403).json({
          ok: false,
          error: 'follow_up_not_allowed',
          message: "Ce questionnaire à distance n'est pas rattaché à votre compte utilisateur.",
        });
        return;
      }

      const preferredRegistrationId = asTrimmedString(req.body?.registrationId);
      const linkedRegistration =
        linkedRegistrations.find((row) => asTrimmedString(row.id) === preferredRegistrationId) ?? linkedRegistrations[0];
      const answers = normalizeFollowUpAnswers(req.body?.answers);

      const completedAt = answers.completed === 'yes' ? new Date().toISOString() : null;
      const upsertResult = await pool.query(
        `
          insert into follow_up_questionnaire_responses (
            id,
            program_id,
            session_id,
            registration_id,
            user_account_id,
            respondent_email,
            questionnaire_stage,
            answers,
            completed_at
          ) values ($1, $2, $3, $4, $5, $6, 'follow_up', $7::jsonb, $8::timestamptz)
          on conflict (session_id, respondent_email, questionnaire_stage) do update
          set
            program_id = excluded.program_id,
            registration_id = excluded.registration_id,
            user_account_id = excluded.user_account_id,
            answers = excluded.answers,
            completed_at = excluded.completed_at
          returning *
        `,
        [
          crypto.randomUUID(),
          asTrimmedString(linkedRegistration.program_id),
          sessionId,
          asTrimmedString(linkedRegistration.id) || null,
          userContext.session.userId,
          normalizedEmail,
          JSON.stringify(answers),
          completedAt,
        ]
      );

      await appendActivityLog(pool, {
        actorRole: 'user',
        actorLabel: userContext.account.fullName,
        actionKey: 'user_account_updated',
        targetType: 'follow_up_questionnaire',
        targetId: asTrimmedString(upsertResult.rows[0]?.id),
        targetLabel: sessionId,
        details: {
          sessionId,
          programId: asTrimmedString(linkedRegistration.program_id),
          registrationId: asTrimmedString(linkedRegistration.id),
          questionnaireStage: 'follow_up',
          answeredCount: answers.answeredCount,
          completed: answers.completed === 'yes',
        },
      });

      await markFollowUpCampaignResponded(pool, {
        sessionId,
        respondentEmail: normalizedEmail,
        responseId: asTrimmedString(upsertResult.rows[0]?.id),
        respondedAt: completedAt || undefined,
        registrationId: asTrimmedString(linkedRegistration.id) || undefined,
        actorLabel: userContext.account.fullName,
      });

      res.json({
        ok: true,
        response: normalizeFollowUpQuestionnaireRow(upsertResult.rows[0]),
        message: 'Questionnaire à distance enregistré.',
      });
    })
  );

  app.get(
    '/public/follow-up-questionnaire/:token',
    asyncRoute(async (req, res) => {
      const token = asTrimmedString(req.params.token);
      const context = await resolvePublicFollowUpQuestionnaireContext(token);

      if (!context) {
        res.status(404).json({
          ok: false,
          error: 'follow_up_questionnaire_not_found',
          message: "Le lien de questionnaire à distance n'est pas valide ou n'est plus disponible.",
        });
        return;
      }

      res.json({
        ok: true,
        context: {
          programId: context.program.id,
          programTitle: context.program.title,
          sessionId: context.session.id,
          sessionDate: context.session.date,
          sessionSite: context.session.site,
          sessionRoom: context.session.room,
          respondentEmail: context.tokenPayload.respondentEmail,
          respondentName: context.tokenPayload.respondentName || undefined,
          respondentDiscipline: context.respondentDiscipline || undefined,
          introductionText: buildPublicFollowUpIntroduction(context.program, context.session),
          sourceMode: context.sourceMode,
          definition: context.definition,
          response: context.response,
          primaryExternalUrl:
            context.sourceMode === 'url'
              ? context.program.questionnaireOverrides?.follow_up?.externalUrl || undefined
              : undefined,
          supportUrl: context.followUpDocument?.externalUrl || context.followUpDocument?.sourceFile?.url || undefined,
          supportLabel: context.followUpDocument?.title || undefined,
        },
      });
    })
  );

  app.put(
    '/public/follow-up-questionnaire/:token',
    asyncRoute(async (req, res) => {
      const token = asTrimmedString(req.params.token);
      const context = await resolvePublicFollowUpQuestionnaireContext(token);

      if (!context) {
        res.status(404).json({
          ok: false,
          error: 'follow_up_questionnaire_not_found',
          message: "Le lien de questionnaire à distance n'est pas valide ou n'est plus disponible.",
        });
        return;
      }

      if (context.sourceMode === 'url' || !context.definition) {
        res.status(400).json({
          ok: false,
          error: 'follow_up_questionnaire_external_only',
          message: "Ce questionnaire J+90 est diffusé via un lien externe et n'enregistre pas de réponse directement dans l'application.",
        });
        return;
      }

      const answers = normalizeFollowUpAnswers(req.body?.answers);
      const completedAt = answers.completed === 'yes' ? new Date().toISOString() : null;
      const registrationId =
        asTrimmedString(req.body?.registrationId) ||
        context.tokenPayload.registrationId ||
        context.response?.registrationId ||
        null;

      const upsertResult = await pool.query(
        `
          insert into follow_up_questionnaire_responses (
            id,
            program_id,
            session_id,
            registration_id,
            user_account_id,
            respondent_email,
            questionnaire_stage,
            answers,
            completed_at
          ) values ($1, $2, $3, $4, null, $5, 'follow_up', $6::jsonb, $7::timestamptz)
          on conflict (session_id, respondent_email, questionnaire_stage) do update
          set
            program_id = excluded.program_id,
            registration_id = excluded.registration_id,
            answers = excluded.answers,
            completed_at = excluded.completed_at
          returning *
        `,
        [
          crypto.randomUUID(),
          context.program.id,
          context.session.id,
          registrationId,
          context.tokenPayload.respondentEmail,
          JSON.stringify(answers),
          completedAt,
        ]
      );

      void appendActivityLog(pool, {
        actorRole: 'user',
        actorLabel: context.tokenPayload.respondentName || context.tokenPayload.respondentEmail,
        actionKey: 'document_delivery_updated',
        targetType: 'follow_up_questionnaire',
        targetId: asTrimmedString(upsertResult.rows[0]?.id),
        targetLabel: context.program.title,
        details: {
          sessionId: context.session.id,
          programId: context.program.id,
          registrationId: registrationId || undefined,
          questionnaireStage: 'follow_up',
          answeredCount: answers.answeredCount,
          completed: answers.completed === 'yes',
          accessMode: 'public_link',
        },
      }).catch((activityError) => console.error('activity_log_error', activityError));

      await markFollowUpCampaignResponded(pool, {
        sessionId: context.session.id,
        respondentEmail: context.tokenPayload.respondentEmail,
        responseId: asTrimmedString(upsertResult.rows[0]?.id),
        respondedAt: completedAt || undefined,
        registrationId: registrationId || undefined,
        actorLabel: context.tokenPayload.respondentName || context.tokenPayload.respondentEmail,
      });

      res.json({
        ok: true,
        response: normalizeFollowUpQuestionnaireRow(upsertResult.rows[0]),
        message: 'Questionnaire à distance enregistré.',
      });
    })
  );

  app.post(
    '/users/me/complaints',
    asyncRoute(async (req, res) => {
      const userContext = await requireUserSessionContext(req, res);

      if (!userContext) {
        return;
      }

      const category = asTrimmedString(req.body?.category);
      const subject = asTrimmedString(req.body?.subject);
      const description = asTrimmedString(req.body?.description);
      const expectedResolution = asTrimmedString(req.body?.expectedResolution);
      const relatedRegistrationId = asTrimmedString(req.body?.relatedRegistrationId);
      const relatedRegistrationLabel = asTrimmedString(req.body?.relatedRegistrationLabel);
      const consent = req.body?.consent === true;

      if (!category || !subject || !description || !consent) {
        res.status(400).json({
          ok: false,
          error: 'invalid_complaint_payload',
          message:
            'Merci de renseigner la catégorie, l objet, la description de la réclamation et de confirmer l exactitude des informations.',
        });
        return;
      }

      if (!isSmtpConfigured()) {
        res.status(503).json({
          ok: false,
          error: 'smtp_not_configured',
          message: 'Le serveur mail n est pas configuré. La réclamation ne peut pas être envoyée immédiatement.',
        });
        return;
      }

      const mail = buildUserComplaintMail(userContext.account, {
        category,
        subject,
        description,
        expectedResolution,
        relatedRegistrationLabel,
      });
      const recipients = await resolveAdministrativeNotificationRecipients(pool, complaintRecipientEmail);

      if (recipients.length === 0) {
        res.status(503).json({
          ok: false,
          error: 'complaint_recipients_missing',
          message: 'Aucun destinataire administratif n est configuré pour recevoir la réclamation.',
        });
        return;
      }

      const queuedJobs = await Promise.all(
        recipients.map((recipient) =>
          queueOutboundMailJob(pool, {
            jobKind: 'manual',
            recipientEmail: recipient.email,
            recipientName: recipient.name,
            subject: mail.subject,
            bodyText: mail.bodyText,
            relatedUserId: userContext.account.id,
            metadata: {
              category: 'user_complaint',
              complaintCategory: category,
              relatedRegistrationId: relatedRegistrationId || null,
              replyTo: userContext.account.email,
            },
          })
        )
      );
      void triggerOutboundMailProcessing().catch((mailError) =>
        console.error('complaint_mail_trigger_error', mailError)
      );

      void appendActivityLog(pool, {
        actorRole: 'user',
        actorLabel: userContext.account.login,
        actionKey: 'user_complaint_submitted',
        targetType: 'user_complaint',
        targetId: relatedRegistrationId || userContext.account.id,
        targetLabel: subject,
        details: {
          category,
          relatedRegistrationId,
          relatedRegistrationLabel,
          recipientEmails: recipients.map((recipient) => recipient.email),
          queuedMailJobIds: queuedJobs.map((job) => job.id),
        },
      }).catch((activityError) => console.error('activity_log_error', activityError));

      res.json({
        ok: true,
        message: `Votre réclamation a bien été transmise à ${recipients.length} destinataire(s) administratifs.`,
      });
    })
  );

  app.get(
    '/users/:id',
    asyncRoute(async (req, res) => {
      const authorization = await authorizeUserAccountAccess(req, res, req.params.id);

      if (!authorization) {
        return;
      }

      const result = await pool.query(
        `
          select id, login, email, full_name, phone, site, service, professional_profile, created_at
          from user_accounts
          where id = $1
          limit 1
        `,
        [req.params.id]
      );

      if (result.rowCount === 0) {
        res.status(404).json({ ok: false, error: 'user_not_found', message: 'Compte introuvable.' });
        return;
      }

      res.json({ ok: true, account: normalizeUserAccountRow(result.rows[0]) });
    })
  );

  app.patch(
    '/users/:id',
    asyncRoute(async (req, res) => {
      const authorization = await authorizeUserAccountAccess(req, res, req.params.id);

      if (!authorization) {
        return;
      }

      await updateUserAccountById(req, res, req.params.id);
    })
  );

  app.delete(
    '/admin/user-accounts/:id',
    asyncRoute(async (req, res) => {
      const adminContext = await requireAdminSessionContext(req, res);
      if (!adminContext) {
        return;
      }
      await deleteUserAccountById(req, res, req.params.id, adminContext);
    })
  );

  app.patch(
    '/admin/user-accounts/:id/role',
    asyncRoute(async (req, res) => {
      if (!(await requireAdminSessionContext(req, res))) {
        return;
      }
      const accountRole = req.body?.accountRole === 'trainer' ? 'trainer' : 'participant';
      const result = await pool.query(
        `update user_accounts set account_role = $2 where id = $1
         returning id, login, email, full_name, phone, site, service, professional_profile, account_role, created_at`,
        [req.params.id, accountRole]
      );
      if (result.rowCount === 0) {
        res.status(404).json({ ok: false, message: 'Compte introuvable.' });
        return;
      }
      res.json({ ok: true, account: normalizeUserAccountRow(result.rows[0]) });
    })
  );

  app.delete(
    '/users/:id',
    asyncRoute(async (req, res) => {
      const adminContext = await requireAdminSessionContext(req, res);
      if (!adminContext) {
        return;
      }
      await deleteUserAccountById(req, res, req.params.id, adminContext);
    })
  );

  app.post(
    '/auth/login',
    asyncRoute(async (req, res) => {
      const loginOrEmail = normalizeLogin(req.body?.loginOrEmail);
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const rateLimitKey = enforceAuthRateLimit(req, res, 'user_login', loginOrEmail);

      if (!rateLimitKey) {
        return;
      }

      if (!loginOrEmail || !password) {
        recordAuthFailure(rateLimitKey);
        res.status(400).json({ ok: false, error: 'invalid_credentials' });
        return;
      }

      const result = await pool.query(
        `
          select id, login, email, full_name, phone, site, service, professional_profile, account_role, created_at, password_hash
          from user_accounts
          where login = $1 or email = $1
          limit 1
        `,
        [loginOrEmail]
      );

      if (result.rowCount === 0 || !verifyPassword(password, result.rows[0].password_hash)) {
        recordAuthFailure(rateLimitKey);
        res.status(401).json({
          ok: false,
          error: 'invalid_credentials',
          message: 'Login/e-mail ou mot de passe incorrect.',
        });
        return;
      }

      clearAuthFailures(rateLimitKey);
      void appendActivityLog(pool, {
        actorRole: 'user',
        actorLabel: result.rows[0].login,
        actionKey: 'user_login',
        targetType: 'user_account',
        targetId: result.rows[0].id,
        targetLabel: result.rows[0].full_name || result.rows[0].email,
        details: {},
      }).catch((activityError) => console.error('activity_log_error', activityError));

      setSessionCookie(res, req, buildUserSessionCookiePayload(result.rows[0]));

      res.json({
        ok: true,
        session: normalizeUserSessionRow(result.rows[0]),
        account: normalizeUserAccountRow(result.rows[0]),
      });
    })
  );

  app.post(
    '/trainer/auth/logout',
    asyncRoute(async (req, res) => {
      clearTrainerSessionCookie(res, req);
      res.json({
        ok: true,
        message: 'Session formateur clôturée.',
      });
    })
  );

  app.post(
    '/auth/logout',
    asyncRoute(async (req, res) => {
      clearSessionCookie(res, req);
      res.json({
        ok: true,
        message: 'Session clôturée.',
      });
    })
  );

  app.post(
    '/auth/password-reset-request',
    asyncRoute(async (req, res) => {
      const email = normalizeLogin(req.body?.email);

      if (!email) {
        res.status(400).json({
          ok: false,
          error: 'missing_email',
          message: 'Merci de renseigner un e-mail pour demander la reinitialisation du mot de passe.',
        });
        return;
      }

      const existing = await pool.query(
        `
          select id, email
          from user_accounts
          where email = $1
          limit 1
        `,
        [email]
      );

      if (existing.rowCount === 0) {
        res.json({ ok: true, message: PASSWORD_RESET_REQUEST_ACCEPTED_MESSAGE });
        return;
      }

      const token = createPasswordResetToken();
      const hashedToken = hashOpaqueToken(token);
      const publicBaseUrl = getRequestPublicBaseUrl(req);
      const resetLink = publicBaseUrl
        ? `${publicBaseUrl}/compte?mode=reset&token=${encodeURIComponent(token)}`
        : '';

      await pool.query(
        `
          update user_accounts
          set
            reset_token = $2,
            reset_token_expires_at = now() + interval '1 hour'
          where id = $1
        `,
        [existing.rows[0].id, hashedToken]
      );

      const queuedMail = await queueOutboundMailJob(pool, {
        jobKind: 'password_reset',
        recipientEmail: existing.rows[0].email,
        subject: 'Réinitialisation de votre mot de passe SIMGHEF',
        bodyText: [
          'Une demande de réinitialisation du mot de passe a été enregistrée.',
          '',
          `Code de réinitialisation : ${token}`,
          ...(resetLink ? ['', `Lien direct : ${resetLink}`] : []),
          '',
          'Ce code est valable 1 heure.',
          'Si vous n êtes pas à l origine de cette demande, ignorez ce message.',
        ].join('\n'),
        relatedUserId: existing.rows[0].id,
        status: 'queued',
        metadata: {
          kind: 'password_reset',
        },
      });

      void appendActivityLog(pool, {
        actorRole: 'user',
        actorLabel: existing.rows[0].email,
        actionKey: 'user_password_reset_requested',
        targetType: 'user_account',
        targetId: existing.rows[0].id,
        targetLabel: existing.rows[0].email,
        details: {},
      }).catch((activityError) => console.error('activity_log_error', activityError));

      void appendActivityLog(pool, {
        actorRole: 'system',
        actorLabel: 'Serveur mail',
        actionKey: 'mail_job_queued',
        targetType: 'outbound_mail_job',
        targetId: queuedMail.id,
        targetLabel: existing.rows[0].email,
        details: {
          jobKind: queuedMail.jobKind,
          status: queuedMail.status,
        },
      }).catch((activityError) => console.error('activity_log_error', activityError));

      triggerOutboundMailProcessing();

      const exposeToken = shouldExposePasswordResetTokenInResponse(isSmtpConfigured());
      res.json({
        ok: true,
        message: exposeToken
          ? "Demande de reinitialisation enregistree. Le message est maintenant prepare dans la file serveur. Tant que le SMTP reel n'est pas branche, le code de demonstration reste affiche a l'ecran."
          : PASSWORD_RESET_REQUEST_ACCEPTED_MESSAGE,
        ...(exposeToken ? { token } : {}),
      });
    })
  );

  app.post(
    '/auth/password-reset',
    asyncRoute(async (req, res) => {
      const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!token || !password) {
        res.status(400).json({
          ok: false,
          error: 'invalid_reset_payload',
          message: 'Merci de renseigner le code de reinitialisation et le nouveau mot de passe.',
        });
        return;
      }

      if (password.length < 8) {
        res.status(400).json({
          ok: false,
          error: 'invalid_password',
          message: 'Le mot de passe doit contenir au moins 8 caracteres.',
        });
        return;
      }

      const hashedToken = hashOpaqueToken(token);
      const existing = await pool.query(
        `
          -- Keep the raw-token fallback temporarily so older reset links remain consumable
          -- during the hash rollout. Remove $2 once production rows have been normalized.
          select id, login, email, full_name, reset_token_expires_at
          from user_accounts
          where reset_token in ($1, $2)
          limit 1
        `,
        [hashedToken, token]
      );

      if (existing.rowCount === 0) {
        res.status(404).json({
          ok: false,
          error: 'reset_token_not_found',
          message: 'Ce code de reinitialisation est invalide.',
        });
        return;
      }

      const expiresAt = existing.rows[0].reset_token_expires_at;

      if (!expiresAt || new Date(expiresAt).getTime() < Date.now()) {
        res.status(410).json({
          ok: false,
          error: 'reset_token_expired',
          message: 'Ce code de reinitialisation a expire. Merci de refaire une demande.',
        });
        return;
      }

      await pool.query(
        `
          update user_accounts
          set
            password_hash = $2,
            reset_token = null,
            reset_token_expires_at = null
          where id = $1
        `,
        [existing.rows[0].id, hashPassword(password)]
      );

      void appendActivityLog(pool, {
        actorRole: 'user',
        actorLabel: existing.rows[0].login || existing.rows[0].email,
        actionKey: 'user_password_reset_completed',
        targetType: 'user_account',
        targetId: existing.rows[0].id,
        targetLabel: existing.rows[0].full_name || existing.rows[0].email,
        details: {},
      }).catch((activityError) => console.error('activity_log_error', activityError));

      res.json({
        ok: true,
        message: 'Mot de passe mis a jour avec succes. Vous pouvez maintenant vous reconnecter.',
      });
    })
  );
}
