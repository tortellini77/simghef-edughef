import { hasAdminRequestPermission } from './adminPermissionPolicy.js';
import { buildAllowedOriginSet } from './runtimeUtils.js';

export function createSessionAccessHelpers(deps) {
  const {
    pool,
    crypto,
    asTrimmedString,
    parseBooleanEnv,
    parseIntegerEnv,
    normalizeLogin,
    normalizeProfessionalProfile,
    normalizeUserSessionRow,
    normalizeUserAccountRow,
    normalizeAdminSessionRow,
    normalizeTrainerSessionRow,
    defaultSessionLifetimeMs,
    defaultVisitorContextLifetimeMs,
    SESSION_COOKIE_NAME,
    TRAINER_SESSION_COOKIE_NAME,
    VISITOR_CONTEXT_COOKIE_NAME,
    SESSION_TOKEN_VERSION,
  } = deps;

  function getSessionLifetimeMs() {
    return parseIntegerEnv(process.env.SESSION_MAX_AGE_MS, defaultSessionLifetimeMs);
  }

  function getVisitorContextLifetimeMs() {
    return parseIntegerEnv(process.env.VISITOR_CONTEXT_MAX_AGE_MS, defaultVisitorContextLifetimeMs);
  }

  function getSessionSecret() {
    return asTrimmedString(process.env.SESSION_SECRET) || 'simghef-dev-session-secret';
  }

  function encodeBase64Url(value) {
    return Buffer.from(value).toString('base64url');
  }

  function decodeBase64Url(value) {
    return Buffer.from(value, 'base64url').toString('utf8');
  }

  function signCookieValue(encodedPayload) {
    return crypto.createHmac('sha256', getSessionSecret()).update(encodedPayload).digest('base64url');
  }

  function getFollowUpQuestionnaireSecret() {
    return asTrimmedString(process.env.FOLLOW_UP_QUESTIONNAIRE_SECRET) || getSessionSecret();
  }

  function signFollowUpQuestionnaireValue(encodedPayload) {
    return crypto.createHmac('sha256', getFollowUpQuestionnaireSecret()).update(encodedPayload).digest('base64url');
  }

  function getRegistrationApprovalSecret() {
    return asTrimmedString(process.env.REGISTRATION_APPROVAL_SECRET) || getSessionSecret();
  }

  function signRegistrationApprovalValue(encodedPayload) {
    return crypto.createHmac('sha256', getRegistrationApprovalSecret()).update(encodedPayload).digest('base64url');
  }

  function createSignedCookieToken(payload) {
    const encodedPayload = encodeBase64Url(JSON.stringify(payload));
    const signature = signCookieValue(encodedPayload);
    return `${SESSION_TOKEN_VERSION}.${encodedPayload}.${signature}`;
  }

  function readSignedCookieToken(token) {
    const [version, encodedPayload, signature] = String(token ?? '').split('.');

    if (version !== SESSION_TOKEN_VERSION || !encodedPayload || !signature) {
      return null;
    }

    const expectedSignature = signCookieValue(encodedPayload);
    const actual = Buffer.from(signature);
    const expected = Buffer.from(expectedSignature);

    if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) {
      return null;
    }

    try {
      return JSON.parse(decodeBase64Url(encodedPayload));
    } catch {
      return null;
    }
  }

  function createPublicFollowUpQuestionnaireToken(payload) {
    const normalizedPayload = {
      kind: 'follow_up_questionnaire',
      programId: asTrimmedString(payload?.programId),
      sessionId: asTrimmedString(payload?.sessionId),
      registrationId: asTrimmedString(payload?.registrationId) || '',
      respondentEmail: normalizeLogin(payload?.respondentEmail),
      respondentName: asTrimmedString(payload?.respondentName) || '',
      expiresAt: asTrimmedString(payload?.expiresAt) || '',
      issuedAt: new Date().toISOString(),
    };

    const encodedPayload = encodeBase64Url(JSON.stringify(normalizedPayload));
    const signature = signFollowUpQuestionnaireValue(encodedPayload);
    return `fu1.${encodedPayload}.${signature}`;
  }

  function readPublicFollowUpQuestionnaireToken(token) {
    const [version, encodedPayload, signature] = String(token ?? '').split('.');

    if (version !== 'fu1' || !encodedPayload || !signature) {
      return null;
    }

    const expectedSignature = signFollowUpQuestionnaireValue(encodedPayload);
    const actual = Buffer.from(signature);
    const expected = Buffer.from(expectedSignature);

    if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) {
      return null;
    }

    try {
      const payload = JSON.parse(decodeBase64Url(encodedPayload));
      if (!payload || payload.kind !== 'follow_up_questionnaire') {
        return null;
      }

      const expiresAt = asTrimmedString(payload.expiresAt);
      if (expiresAt) {
        const expiresAtTimestamp = Date.parse(expiresAt);
        if (Number.isFinite(expiresAtTimestamp) && expiresAtTimestamp < Date.now()) {
          return null;
        }
      }

      const respondentEmail = normalizeLogin(payload.respondentEmail);
      const sessionId = asTrimmedString(payload.sessionId);
      const programId = asTrimmedString(payload.programId);
      if (!respondentEmail || !sessionId || !programId) {
        return null;
      }

      return {
        kind: 'follow_up_questionnaire',
        programId,
        sessionId,
        registrationId: asTrimmedString(payload.registrationId) || '',
        respondentEmail,
        respondentName: asTrimmedString(payload.respondentName) || '',
        expiresAt,
        issuedAt: asTrimmedString(payload.issuedAt) || '',
      };
    } catch {
      return null;
    }
  }

  function buildPublicFollowUpQuestionnaireUrl(payload, baseUrlOverride = '') {
    const token = createPublicFollowUpQuestionnaireToken(payload);
    const baseUrl = asTrimmedString(baseUrlOverride) || getPublicBaseUrl();
    const relativePath = `/questionnaire-distance/${encodeURIComponent(token)}`;
    return baseUrl ? `${baseUrl}${relativePath}` : relativePath;
  }

  function createPublicRegistrationApprovalToken(payload) {
    const normalizedPayload = {
      kind: 'registration_manager_approval',
      registrationId: asTrimmedString(payload?.registrationId),
      managerEmail: normalizeLogin(payload?.managerEmail),
      managerName: asTrimmedString(payload?.managerName) || '',
      expiresAt: asTrimmedString(payload?.expiresAt) || '',
      issuedAt: new Date().toISOString(),
    };

    const encodedPayload = encodeBase64Url(JSON.stringify(normalizedPayload));
    const signature = signRegistrationApprovalValue(encodedPayload);
    return `ra1.${encodedPayload}.${signature}`;
  }

  function readPublicRegistrationApprovalToken(token) {
    const [version, encodedPayload, signature] = String(token ?? '').split('.');

    if (version !== 'ra1' || !encodedPayload || !signature) {
      return null;
    }

    const expectedSignature = signRegistrationApprovalValue(encodedPayload);
    const actual = Buffer.from(signature);
    const expected = Buffer.from(expectedSignature);

    if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) {
      return null;
    }

    try {
      const payload = JSON.parse(decodeBase64Url(encodedPayload));
      if (!payload || payload.kind !== 'registration_manager_approval') {
        return null;
      }

      const expiresAt = asTrimmedString(payload.expiresAt);
      if (expiresAt) {
        const expiresAtTimestamp = Date.parse(expiresAt);
        if (Number.isFinite(expiresAtTimestamp) && expiresAtTimestamp < Date.now()) {
          return null;
        }
      }

      const registrationId = asTrimmedString(payload.registrationId);
      const managerEmail = normalizeLogin(payload.managerEmail);
      if (!registrationId || !managerEmail) {
        return null;
      }

      return {
        kind: 'registration_manager_approval',
        registrationId,
        managerEmail,
        managerName: asTrimmedString(payload.managerName) || '',
        expiresAt,
        issuedAt: asTrimmedString(payload.issuedAt) || '',
      };
    } catch {
      return null;
    }
  }

  function buildPublicRegistrationApprovalUrl(payload, baseUrlOverride = '') {
    const token = createPublicRegistrationApprovalToken(payload);
    const baseUrl = asTrimmedString(baseUrlOverride) || getPublicBaseUrl();
    const relativePath = `/api/public/registration-manager-approval/${encodeURIComponent(token)}`;
    return baseUrl ? `${baseUrl}${relativePath}` : relativePath;
  }

  function parseCookieHeader(header) {
    const cookieMap = new Map();
    const rawHeader = typeof header === 'string' ? header : '';

    rawHeader.split(/;\s*/).forEach((entry) => {
      if (!entry) {
        return;
      }

      const separatorIndex = entry.indexOf('=');
      if (separatorIndex <= 0) {
        return;
      }

      const name = entry.slice(0, separatorIndex).trim();
      const value = entry.slice(separatorIndex + 1).trim();

      if (!name) {
        return;
      }

      try {
        cookieMap.set(name, decodeURIComponent(value));
      } catch {
        cookieMap.set(name, value);
      }
    });

    return cookieMap;
  }

  function getCookieValue(req, name) {
    return parseCookieHeader(req?.headers?.cookie).get(name) ?? '';
  }

  function getPublicBaseUrl() {
    const value = asTrimmedString(process.env.APP_PUBLIC_BASE_URL);
    if (!value) {
      return '';
    }

    return value.replace(/\/+$/, '');
  }

  function getFirstForwardedHeaderValue(value) {
    if (Array.isArray(value)) {
      return asTrimmedString(value[0]);
    }

    return asTrimmedString(String(value ?? '').split(',')[0]);
  }

  function normalizeHostName(host) {
    const trimmed = asTrimmedString(host);
    if (!trimmed) {
      return '';
    }

    if (trimmed.startsWith('[')) {
      const closingIndex = trimmed.indexOf(']');
      return closingIndex >= 0 ? trimmed.slice(1, closingIndex).toLowerCase() : trimmed.toLowerCase();
    }

    return trimmed.replace(/:\d+$/, '').toLowerCase();
  }

  function isPrivateIpv4Host(hostname) {
    if (!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname)) {
      return false;
    }

    const octets = hostname.split('.').map((value) => Number.parseInt(value, 10));
    if (octets.some((octet) => !Number.isFinite(octet) || octet < 0 || octet > 255)) {
      return false;
    }

    return (
      octets[0] === 10 ||
      octets[0] === 127 ||
      (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
      (octets[0] === 192 && octets[1] === 168)
    );
  }

  function shouldPreferRequestHost(host) {
    const hostname = normalizeHostName(host);
    if (!hostname || hostname === 'localhost' || hostname.endsWith('.local')) {
      return false;
    }

    if (isPrivateIpv4Host(hostname)) {
      return false;
    }

    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname)) {
      return true;
    }

    return hostname.includes('.');
  }

  function getRequestPublicBaseUrl(req) {
    const configuredBaseUrl = getPublicBaseUrl();
    const host =
      getFirstForwardedHeaderValue(req?.headers?.['x-forwarded-host']) ||
      asTrimmedString(typeof req?.get === 'function' ? req.get('host') : req?.headers?.host);
    const proto =
      getFirstForwardedHeaderValue(req?.headers?.['x-forwarded-proto']) ||
      (req?.secure ? 'https' : configuredBaseUrl.startsWith('https://') ? 'https' : 'http');

    if (process.env.NODE_ENV === 'production') {
      const candidate = `https://${host}`;
      return buildAllowedOriginSet({ includeLocalDefaults: false }).has(candidate) ? candidate : configuredBaseUrl;
    }
    if (shouldPreferRequestHost(host)) {
      return `${proto}://${host}`.replace(/\/+$/, '');
    }

    if (configuredBaseUrl) {
      return configuredBaseUrl;
    }

    if (host) {
      return `${proto}://${host}`.replace(/\/+$/, '');
    }

    return '';
  }

  function shouldUseSecureCookies(req) {
    const explicitSetting = process.env.SESSION_COOKIE_SECURE;
    if (typeof explicitSetting === 'string' && explicitSetting.trim().length > 0) {
      return parseBooleanEnv(explicitSetting, false);
    }

    const forwardedProto = getFirstForwardedHeaderValue(req?.headers?.['x-forwarded-proto']);
    if (forwardedProto) {
      return forwardedProto.split(',')[0].trim().toLowerCase() === 'https';
    }

    if (req?.secure) {
      return true;
    }

    return getPublicBaseUrl().startsWith('https://');
  }

  function serializeCookie(name, value, options = {}) {
    const attributes = [`${name}=${encodeURIComponent(value)}`, `Path=${options.path || '/'}`];

    if (typeof options.maxAgeSeconds === 'number') {
      attributes.push(`Max-Age=${Math.max(0, Math.floor(options.maxAgeSeconds))}`);
    }

    if (options.httpOnly !== false) {
      attributes.push('HttpOnly');
    }

    attributes.push(`SameSite=${options.sameSite || 'Lax'}`);

    if (options.secure) {
      attributes.push('Secure');
    }

    if (options.expires) {
      attributes.push(`Expires=${options.expires.toUTCString()}`);
    }

    return attributes.join('; ');
  }

  function appendSetCookie(res, cookieValue) {
    const existing = res.getHeader('Set-Cookie');
    if (!existing) {
      res.setHeader('Set-Cookie', cookieValue);
      return;
    }

    if (Array.isArray(existing)) {
      res.setHeader('Set-Cookie', [...existing, cookieValue]);
      return;
    }

    res.setHeader('Set-Cookie', [existing, cookieValue]);
  }

  function setSessionCookie(res, req, payload) {
    const maxAgeSeconds = Math.floor(getSessionLifetimeMs() / 1000);
    appendSetCookie(
      res,
      serializeCookie(SESSION_COOKIE_NAME, createSignedCookieToken(payload), {
        httpOnly: true,
        sameSite: 'Lax',
        secure: shouldUseSecureCookies(req),
        maxAgeSeconds,
        path: '/',
      })
    );
  }

  function clearSessionCookie(res, req) {
    appendSetCookie(
      res,
      serializeCookie(SESSION_COOKIE_NAME, '', {
        httpOnly: true,
        sameSite: 'Lax',
        secure: shouldUseSecureCookies(req),
        maxAgeSeconds: 0,
        expires: new Date(0),
        path: '/',
      })
    );
  }

  function setTrainerSessionCookie(res, req, payload) {
    const maxAgeSeconds = Math.floor(getSessionLifetimeMs() / 1000);
    appendSetCookie(
      res,
      serializeCookie(TRAINER_SESSION_COOKIE_NAME, createSignedCookieToken(payload), {
        httpOnly: true,
        sameSite: 'Lax',
        secure: shouldUseSecureCookies(req),
        maxAgeSeconds,
        path: '/',
      })
    );
  }

  function clearTrainerSessionCookie(res, req) {
    appendSetCookie(
      res,
      serializeCookie(TRAINER_SESSION_COOKIE_NAME, '', {
        httpOnly: true,
        sameSite: 'Lax',
        secure: shouldUseSecureCookies(req),
        maxAgeSeconds: 0,
        expires: new Date(0),
        path: '/',
      })
    );
  }

  function setVisitorContextCookie(res, req, payload) {
    const maxAgeSeconds = Math.floor(getVisitorContextLifetimeMs() / 1000);
    appendSetCookie(
      res,
      serializeCookie(VISITOR_CONTEXT_COOKIE_NAME, createSignedCookieToken(payload), {
        httpOnly: true,
        sameSite: 'Lax',
        secure: shouldUseSecureCookies(req),
        maxAgeSeconds,
        path: '/',
      })
    );
  }

  function clearVisitorContextCookie(res, req) {
    appendSetCookie(
      res,
      serializeCookie(VISITOR_CONTEXT_COOKIE_NAME, '', {
        httpOnly: true,
        sameSite: 'Lax',
        secure: shouldUseSecureCookies(req),
        maxAgeSeconds: 0,
        expires: new Date(0),
        path: '/',
      })
    );
  }

  function buildUserSessionCookiePayload(account) {
    return {
      kind: 'user',
      userId: account.id,
      issuedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + getSessionLifetimeMs()).toISOString(),
    };
  }

  function buildAdminSessionCookiePayload(account) {
    return {
      kind: 'admin',
      username: account.username,
      issuedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + getSessionLifetimeMs()).toISOString(),
    };
  }

  function getTrainerAuthConfig() {
    return {
      username: normalizeLogin(process.env.TRAINER_LOGIN) || 'formateur',
      // The server boot path rejects this fallback in production.
      password:
        typeof process.env.TRAINER_PASSWORD === 'string' && process.env.TRAINER_PASSWORD.length > 0
          ? process.env.TRAINER_PASSWORD
          : 'formateur',
      displayName: asTrimmedString(process.env.TRAINER_DISPLAY_NAME) || 'Formateur SIMGHEF',
    };
  }

  function buildTrainerSessionCookiePayload(username) {
    return {
      kind: 'trainer',
      username,
      issuedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + getSessionLifetimeMs()).toISOString(),
    };
  }

  function buildVisitorContextCookiePayload(profile, confirmed) {
    return {
      kind: 'visitor_context',
      profile,
      confirmed: confirmed === true,
      issuedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + getVisitorContextLifetimeMs()).toISOString(),
    };
  }

  function isCookiePayloadExpired(payload) {
    if (!payload?.expiresAt) {
      return false;
    }

    const expiresAt = new Date(payload.expiresAt).getTime();
    return Number.isFinite(expiresAt) ? expiresAt <= Date.now() : false;
  }

  async function resolveUserSessionFromRequest(req) {
    const payload = readSignedCookieToken(getCookieValue(req, SESSION_COOKIE_NAME));

    if (!payload || payload.kind !== 'user' || !payload.userId || isCookiePayloadExpired(payload)) {
      return null;
    }

    const result = await pool.query(
      `
        select id, login, email, full_name, phone, site, service, professional_profile, account_role, created_at
        from user_accounts
        where id = $1
        limit 1
      `,
      [payload.userId]
    );

    if (result.rowCount === 0) {
      return null;
    }

    return {
      session: normalizeUserSessionRow(result.rows[0]),
      account: normalizeUserAccountRow(result.rows[0]),
    };
  }

  async function resolveAdminSessionFromRequest(req) {
    const payload = readSignedCookieToken(getCookieValue(req, SESSION_COOKIE_NAME));

    if (!payload || payload.kind !== 'admin' || !payload.username || isCookiePayloadExpired(payload)) {
      return null;
    }

    const result = await pool.query(
      `
        select
          admin_accounts.username,
          admin_accounts.email,
          admin_accounts.role,
          admin_accounts.label,
          admin_accounts.profile_id,
          admin_access_profiles.label as profile_label,
          admin_access_profiles.permissions
        from admin_accounts
        left join admin_access_profiles
          on admin_access_profiles.id = admin_accounts.profile_id
        where admin_accounts.username = $1
        limit 1
      `,
      [payload.username]
    );

    if (result.rowCount === 0) {
      return null;
    }

    return {
      session: normalizeAdminSessionRow(result.rows[0]),
    };
  }

  async function resolveTrainerSessionFromRequest(req) {
    const payload = readSignedCookieToken(getCookieValue(req, TRAINER_SESSION_COOKIE_NAME));

    if (!payload || payload.kind !== 'trainer' || isCookiePayloadExpired(payload)) {
      return null;
    }

    const trainerConfig = getTrainerAuthConfig();
    if (!trainerConfig.username || payload.username !== trainerConfig.username) {
      return null;
    }

    return {
      session: normalizeTrainerSessionRow({
        username: trainerConfig.username,
        displayName: trainerConfig.displayName,
      }),
    };
  }

  function sendUnauthorizedJson(res, message = 'Authentification requise.') {
    res.status(401).json({
      ok: false,
      error: 'authentication_required',
      message,
    });
  }

  function sendForbiddenJson(res, message = 'Acces refuse.') {
    res.status(403).json({
      ok: false,
      error: 'forbidden',
      message,
    });
  }

  async function requireUserSessionContext(req, res) {
    const userContext = await resolveUserSessionFromRequest(req);

    if (!userContext) {
      sendUnauthorizedJson(res, 'Merci de vous connecter pour acceder a votre compte.');
      return null;
    }

    return userContext;
  }

  async function requireAdminSessionContext(req, res) {
    const adminContext = await resolveAdminSessionFromRequest(req);

    if (!adminContext) {
      sendUnauthorizedJson(res, 'Merci de vous connecter avec un compte administrateur.');
      return null;
    }

    if (!hasAdminRequestPermission(adminContext.session, req)) {
      sendForbiddenJson(res, 'Votre profil ne permet pas cette opération.');
      return null;
    }
    return adminContext;
  }

  async function requireTrainerOrAdminSessionContext(req, res) {
    const adminContext = await resolveAdminSessionFromRequest(req);
    if (adminContext) {
      if (!hasAdminRequestPermission(adminContext.session, req)) {
        sendForbiddenJson(res, 'Votre profil ne permet pas cette opération.');
        return null;
      }
      return {
        session: adminContext.session,
        accessKind: 'admin',
      };
    }

    const trainerContext = await resolveTrainerSessionFromRequest(req);
    if (trainerContext) {
      return {
        session: trainerContext.session,
        accessKind: 'trainer',
      };
    }

    sendUnauthorizedJson(res, 'Merci de vous connecter avec le compte formateur ou un compte administrateur.');
    return null;
  }

  async function requireTrainerUserSessionContext(req, res) {
    const userContext = await resolveUserSessionFromRequest(req);

    if (!userContext) {
      if (await resolveAdminSessionFromRequest(req)) {
        sendForbiddenJson(res, 'Le portail formateur est réservé aux comptes formateur individuels.');
        return null;
      }

      sendUnauthorizedJson(res, 'Merci de vous connecter avec votre compte formateur individuel.');
      return null;
    }

    if (userContext.session.accountRole !== 'trainer') {
      sendForbiddenJson(res, 'Ce compte n’est pas un compte formateur.');
      return null;
    }

    return userContext;
  }

  async function requireAssignedTrainerSessionContext(req, res, sessionId, existingUserContext = null) {
    const normalizedSessionId = asTrimmedString(sessionId);
    const userContext = existingUserContext || (await resolveUserSessionFromRequest(req));

    if (!userContext) {
      sendUnauthorizedJson(res, 'Merci de vous connecter avec votre compte formateur.');
      return null;
    }

    if (userContext.session.accountRole !== 'trainer') {
      sendForbiddenJson(res, 'Ce compte n’est pas un compte formateur.');
      return null;
    }

    if (!normalizedSessionId) {
      res.status(400).json({ ok: false, error: 'session_id_missing', message: 'La session est obligatoire.' });
      return null;
    }

    const assignment = await pool.query(
      `
        select 1
        from training_session_trainers assignments
        inner join user_accounts accounts on accounts.id = assignments.user_id
        where assignments.session_id = $1
          and assignments.user_id = $2
          and accounts.account_role = 'trainer'
        limit 1
      `,
      [normalizedSessionId, userContext.session.userId]
    );

    if (assignment.rowCount === 0) {
      sendForbiddenJson(res, 'Vous n’êtes pas affecté(e) à cette session.');
      return null;
    }

    return { accessKind: 'assigned_trainer', session: userContext.session, account: userContext.account };
  }

  async function authorizeUserAccountAccess(req, res, accountId) {
    const adminContext = await resolveAdminSessionFromRequest(req);

    if (adminContext) {
      return {
        accessRole: 'admin',
        adminContext,
        userContext: null,
      };
    }

    const userContext = await resolveUserSessionFromRequest(req);

    if (!userContext) {
      sendUnauthorizedJson(res, 'Merci de vous connecter pour acceder a ce compte.');
      return null;
    }

    if (userContext.session.userId !== accountId) {
      sendForbiddenJson(res, 'Vous ne pouvez pas acceder a ce compte.');
      return null;
    }

    return {
      accessRole: 'user',
      adminContext: null,
      userContext,
    };
  }

  function readVisitorContextFromRequest(req) {
    const payload = readSignedCookieToken(getCookieValue(req, VISITOR_CONTEXT_COOKIE_NAME));

    if (!payload || payload.kind !== 'visitor_context' || isCookiePayloadExpired(payload)) {
      return {
        profile: null,
        confirmed: false,
      };
    }

    return {
      profile: normalizeProfessionalProfile(payload.profile),
      confirmed: payload.confirmed === true,
    };
  }

  return {
    getPublicBaseUrl,
    getRequestPublicBaseUrl,
    createPublicFollowUpQuestionnaireToken,
    readPublicFollowUpQuestionnaireToken,
    buildPublicFollowUpQuestionnaireUrl,
    createPublicRegistrationApprovalToken,
    readPublicRegistrationApprovalToken,
    buildPublicRegistrationApprovalUrl,
    getCookieValue,
    setSessionCookie,
    clearSessionCookie,
    setTrainerSessionCookie,
    clearTrainerSessionCookie,
    setVisitorContextCookie,
    clearVisitorContextCookie,
    buildUserSessionCookiePayload,
    buildAdminSessionCookiePayload,
    getTrainerAuthConfig,
    buildTrainerSessionCookiePayload,
    buildVisitorContextCookiePayload,
    resolveUserSessionFromRequest,
    resolveAdminSessionFromRequest,
    resolveTrainerSessionFromRequest,
    requireUserSessionContext,
    requireAdminSessionContext,
    requireTrainerOrAdminSessionContext,
    requireTrainerUserSessionContext,
    requireAssignedTrainerSessionContext,
    authorizeUserAccountAccess,
    readVisitorContextFromRequest,
  };
}
