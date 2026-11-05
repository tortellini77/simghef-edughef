import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { createSessionAccessHelpers } from './sessionAccessService.js';

function createResponseRecorder() {
  let headerValue;
  let statusCode;
  let jsonValue;

  return {
    getHeader(name) {
      return name === 'Set-Cookie' ? headerValue : undefined;
    },
    setHeader(name, value) {
      if (name === 'Set-Cookie') {
        headerValue = value;
      }
    },
    status(code) {
      statusCode = code;
      return this;
    },
    json(value) {
      jsonValue = value;
    },
    get statusCode() {
      return statusCode;
    },
    get jsonValue() {
      return jsonValue;
    },
  };
}

let sessionPoolQuery = async () => ({ rowCount: 0, rows: [] });
const sessionHelpers = createSessionAccessHelpers({
  pool: { query: (...args) => sessionPoolQuery(...args) },
  crypto,
  asTrimmedString(value) {
    return typeof value === 'string' ? value.trim() : '';
  },
  parseBooleanEnv(value, fallback) {
    if (typeof value !== 'string') {
      return fallback;
    }
    return value.trim().toLowerCase() === 'true';
  },
  parseIntegerEnv(value, fallback) {
    const parsed = Number.parseInt(String(value ?? ''), 10);
    return Number.isFinite(parsed) ? parsed : fallback;
  },
  normalizeLogin(value) {
    return typeof value === 'string' ? value.trim().toLowerCase() : '';
  },
  normalizeProfessionalProfile(value) {
    return value && typeof value === 'object'
      ? value
      : {
          discipline: 'paramedical',
        };
  },
  normalizeUserSessionRow(row) {
    return { ...row, userId: row.id, accountRole: row.account_role };
  },
  normalizeUserAccountRow(row) {
    return row;
  },
  normalizeAdminSessionRow(row) {
    return row;
  },
  normalizeTrainerSessionRow(row) {
    return row;
  },
  defaultSessionLifetimeMs: 86_400_000,
  defaultVisitorContextLifetimeMs: 86_400_000,
  SESSION_COOKIE_NAME: 'simghef_session',
  TRAINER_SESSION_COOKIE_NAME: 'simghef_trainer_session',
  VISITOR_CONTEXT_COOKIE_NAME: 'simghef_visitor_context',
  SESSION_TOKEN_VERSION: 'v1',
});

test('getRequestPublicBaseUrl prefers forwarded public host over local host', () => {
  const baseUrl = sessionHelpers.getRequestPublicBaseUrl({
    headers: {
      'x-forwarded-host': 'simghef.tortellini.ovh',
      'x-forwarded-proto': 'https',
      host: 'localhost:3000',
    },
  });

  assert.equal(baseUrl, 'https://simghef.tortellini.ovh');
});

test('readVisitorContextFromRequest restores a signed visitor context cookie', () => {
  const response = createResponseRecorder();
  const request = {
    headers: {
      host: 'simghef.tortellini.ovh',
      'x-forwarded-proto': 'https',
    },
    secure: true,
  };

  const payload = sessionHelpers.buildVisitorContextCookiePayload(
    {
      organization: 'ghef',
      discipline: 'medical',
      isManager: false,
      isIntern: false,
    },
    true
  );

  sessionHelpers.setVisitorContextCookie(response, request, payload);
  const cookieHeader = response.getHeader('Set-Cookie');
  const serializedCookie = Array.isArray(cookieHeader) ? cookieHeader[0] : cookieHeader;

  const restoredContext = sessionHelpers.readVisitorContextFromRequest({
    headers: {
      cookie: String(serializedCookie).split(';')[0],
    },
  });

  assert.equal(restoredContext.confirmed, true);
  assert.deepEqual(restoredContext.profile, {
    organization: 'ghef',
    discipline: 'medical',
    isManager: false,
    isIntern: false,
  });
});

test('requireAssignedTrainerSessionContext only authorizes an assigned trainer', async () => {
  const trainerContext = {
    session: { userId: 'trainer-a', accountRole: 'trainer' },
    account: { id: 'trainer-a', accountRole: 'trainer' },
  };
  const participantContext = {
    session: { userId: 'participant-a', accountRole: 'participant' },
    account: { id: 'participant-a', accountRole: 'participant' },
  };

  try {
    sessionPoolQuery = async (_sql, params) => ({ rowCount: params[0] === 'session-a' && params[1] === 'trainer-a' ? 1 : 0, rows: [] });

    const allowed = await sessionHelpers.requireAssignedTrainerSessionContext({}, createResponseRecorder(), 'session-a', trainerContext);
    assert.equal(allowed?.accessKind, 'assigned_trainer');

    const otherSessionResponse = createResponseRecorder();
    const otherSession = await sessionHelpers.requireAssignedTrainerSessionContext({}, otherSessionResponse, 'session-b', trainerContext);
    assert.equal(otherSession, null);
    assert.equal(otherSessionResponse.statusCode, 403);

    const participantResponse = createResponseRecorder();
    const participant = await sessionHelpers.requireAssignedTrainerSessionContext({}, participantResponse, 'session-a', participantContext);
    assert.equal(participant, null);
    assert.equal(participantResponse.statusCode, 403);

    const unassignedResponse = createResponseRecorder();
    const unassigned = await sessionHelpers.requireAssignedTrainerSessionContext({}, unassignedResponse, 'session-c', trainerContext);
    assert.equal(unassigned, null);
    assert.equal(unassignedResponse.statusCode, 403);
  } finally {
    sessionPoolQuery = async () => ({ rowCount: 0, rows: [] });
  }
});

test('requireTrainerUserSessionContext accepts only an individually authenticated trainer', async () => {
  const makeRequest = (kind, userId) => {
    const response = createResponseRecorder();
    const payload = kind === 'admin'
      ? sessionHelpers.buildAdminSessionCookiePayload({ username: 'admin' })
      : kind === 'trainer'
        ? sessionHelpers.buildTrainerSessionCookiePayload('formateur')
        : sessionHelpers.buildUserSessionCookiePayload({ id: userId });
    if (kind === 'trainer') {
      sessionHelpers.setTrainerSessionCookie(response, { secure: false }, payload);
    } else {
      sessionHelpers.setSessionCookie(response, { secure: false }, payload);
    }
    const cookie = response.getHeader('Set-Cookie');
    return { headers: { cookie: String(cookie).split(';')[0] }, response: createResponseRecorder() };
  };

  try {
    sessionPoolQuery = async (sql, params) => {
      if (String(sql).includes('from user_accounts')) {
        const accountRole = params[0] === 'trainer-user' ? 'trainer' : 'participant';
        return {
          rowCount: 1,
          rows: [{ id: params[0], login: 'user', account_role: accountRole }],
        };
      }
      if (String(sql).includes('from admin_accounts')) {
        return { rowCount: 1, rows: [{ username: 'admin', role: 'admin', permissions: {} }] };
      }
      return { rowCount: 0, rows: [] };
    };

    const unauthenticatedResponse = createResponseRecorder();
    assert.equal(await sessionHelpers.requireTrainerUserSessionContext({}, unauthenticatedResponse), null);
    assert.equal(unauthenticatedResponse.statusCode, 401);

    const participantRequest = makeRequest('user', 'participant-user');
    assert.equal(await sessionHelpers.requireTrainerUserSessionContext(participantRequest, participantRequest.response), null);
    assert.equal(participantRequest.response.statusCode, 403);

    const adminRequest = makeRequest('admin');
    assert.equal(await sessionHelpers.requireTrainerUserSessionContext(adminRequest, adminRequest.response), null);
    assert.equal(adminRequest.response.statusCode, 403);

    const sharedTrainerRequest = makeRequest('trainer');
    assert.equal(await sessionHelpers.requireTrainerUserSessionContext(sharedTrainerRequest, sharedTrainerRequest.response), null);
    assert.equal(sharedTrainerRequest.response.statusCode, 401);

    const trainerRequest = makeRequest('user', 'trainer-user');
    const trainer = await sessionHelpers.requireTrainerUserSessionContext(trainerRequest, trainerRequest.response);
    assert.equal(trainer?.session.accountRole, 'trainer');
    assert.equal(trainer?.session.userId, 'trainer-user');
  } finally {
    sessionPoolQuery = async () => ({ rowCount: 0, rows: [] });
  }
});

test('individual trainer authorization is unaffected by a simultaneous shared Jour J cookie', async () => {
  const userCookieResponse = createResponseRecorder();
  sessionHelpers.setSessionCookie(
    userCookieResponse,
    { secure: false },
    sessionHelpers.buildUserSessionCookiePayload({ id: 'individual-trainer' })
  );
  const sharedCookieResponse = createResponseRecorder();
  sessionHelpers.setTrainerSessionCookie(
    sharedCookieResponse,
    { secure: false },
    sessionHelpers.buildTrainerSessionCookiePayload('formateur')
  );
  const userCookie = String(userCookieResponse.getHeader('Set-Cookie')).split(';')[0];
  const sharedCookie = String(sharedCookieResponse.getHeader('Set-Cookie')).split(';')[0];
  const request = { headers: { cookie: `${userCookie}; ${sharedCookie}` } };
  const response = createResponseRecorder();
  const queries = [];

  try {
    sessionPoolQuery = async (sql, params) => {
      queries.push(String(sql));
      if (String(sql).includes('from user_accounts')) {
        assert.deepEqual(params, ['individual-trainer']);
        return {
          rowCount: 1,
          rows: [{ id: 'individual-trainer', login: 'trainer', account_role: 'trainer' }],
        };
      }
      return { rowCount: 0, rows: [] };
    };

    const context = await sessionHelpers.requireTrainerUserSessionContext(request, response);
    assert.equal(context?.session.userId, 'individual-trainer');
    assert.equal(context?.session.accountRole, 'trainer');
    assert.equal(queries.length, 1);
    assert.match(queries[0], /from user_accounts/i);
  } finally {
    sessionPoolQuery = async () => ({ rowCount: 0, rows: [] });
  }
});

test('admin and shared Jour J trainer authentication remain accepted by their existing helper', async () => {
  try {
    sessionPoolQuery = async (sql) => {
      if (String(sql).includes('from admin_accounts')) {
        return { rowCount: 1, rows: [{ username: 'admin', role: 'admin', permissions: {} }] };
      }
      return { rowCount: 0, rows: [] };
    };

    const adminCookieResponse = createResponseRecorder();
    sessionHelpers.setSessionCookie(adminCookieResponse, { secure: false }, sessionHelpers.buildAdminSessionCookiePayload({ username: 'admin' }));
    const adminResult = await sessionHelpers.requireTrainerOrAdminSessionContext(
      { headers: { cookie: String(adminCookieResponse.getHeader('Set-Cookie')).split(';')[0] } },
      createResponseRecorder()
    );
    assert.equal(adminResult?.accessKind, 'admin');

    const trainerCookieResponse = createResponseRecorder();
    sessionHelpers.setTrainerSessionCookie(trainerCookieResponse, { secure: false }, sessionHelpers.buildTrainerSessionCookiePayload('formateur'));
    const trainerResult = await sessionHelpers.requireTrainerOrAdminSessionContext(
      { headers: { cookie: String(trainerCookieResponse.getHeader('Set-Cookie')).split(';')[0] } },
      createResponseRecorder()
    );
    assert.equal(trainerResult?.accessKind, 'trainer');
  } finally {
    sessionPoolQuery = async () => ({ rowCount: 0, rows: [] });
  }
});

test('production public links reject an injected host and accept configured HTTPS variants', () => {
  const previous = Object.fromEntries(['NODE_ENV','APP_PUBLIC_BASE_URL','CORS_ALLOWED_ORIGINS'].map((key) => [key, process.env[key]]));
  try {
    process.env.NODE_ENV='production'; process.env.APP_PUBLIC_BASE_URL='https://simghef.tortellini.ovh';
    process.env.CORS_ALLOWED_ORIGINS='https://simghef.tortellini.ovh,https://edughef.conferences.tortellini.ovh';
    assert.equal(sessionHelpers.getRequestPublicBaseUrl({ headers:{ 'x-forwarded-host':'attacker.invalid', 'x-forwarded-proto':'https' } }), 'https://simghef.tortellini.ovh');
    assert.equal(sessionHelpers.getRequestPublicBaseUrl({ headers:{ 'x-forwarded-host':'edughef.conferences.tortellini.ovh', 'x-forwarded-proto':'http' } }), 'https://edughef.conferences.tortellini.ovh');
  } finally {
    for (const [key,value] of Object.entries(previous)) { if (value === undefined) delete process.env[key]; else process.env[key]=value; }
  }
});
