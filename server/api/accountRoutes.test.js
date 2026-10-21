import assert from 'node:assert/strict';
import test from 'node:test';
import registerAccountRoutes, { getSystemAdminBootstrapPassword } from './routes/accountRoutes.js';
import { createServerBusinessHelpers } from './serverBusinessService.js';
import { normalizeUserSessionRow } from './userAccountNormalization.js';

function createResponseRecorder() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
    set() {
      return this;
    },
  };
}

test('user session normalization preserves only the supported account roles', () => {
  const baseAccount = {
    id: 'user-42',
    login: 'trainer-a',
    email: 'trainer-a@example.test',
    full_name: 'Trainer A',
  };

  assert.equal(normalizeUserSessionRow({ ...baseAccount, account_role: 'trainer' }).accountRole, 'trainer');
  assert.equal(normalizeUserSessionRow({ ...baseAccount, account_role: 'participant' }).accountRole, 'participant');
  assert.equal(normalizeUserSessionRow({ ...baseAccount, account_role: 'unexpected' }).accountRole, 'participant');
});

test('production bootstrap refuses demonstration credentials and requires a dedicated secret', () => {
  const account = {
    username: 'admin',
    developmentInitialPassword: 'development-password',
    bootstrapPasswordEnvironmentVariable: 'ADMIN_BOOTSTRAP_PASSWORD',
  };

  assert.equal(
    getSystemAdminBootstrapPassword(account, { NODE_ENV: 'development' }),
    'development-password'
  );
  assert.throws(
    () => getSystemAdminBootstrapPassword(account, { NODE_ENV: 'production' }),
    /ADMIN_BOOTSTRAP_PASSWORD required/
  );
  assert.throws(
    () => getSystemAdminBootstrapPassword(account, { NODE_ENV: 'production', ADMIN_BOOTSTRAP_PASSWORD: 'short' }),
    /ADMIN_BOOTSTRAP_PASSWORD required/
  );
  assert.equal(
    getSystemAdminBootstrapPassword(account, {
      NODE_ENV: 'production',
      ADMIN_BOOTSTRAP_PASSWORD: 'a'.repeat(32),
    }),
    'a'.repeat(32)
  );
});

test('individual login returns the normalized database role immediately', async () => {
  const registeredRoutes = new Map();
  const app = {
    get(path, handler) { registeredRoutes.set(`GET ${path}`, handler); },
    post(path, handler) { registeredRoutes.set(`POST ${path}`, handler); },
    put(path, handler) { registeredRoutes.set(`PUT ${path}`, handler); },
    patch(path, handler) { registeredRoutes.set(`PATCH ${path}`, handler); },
    delete(path, handler) { registeredRoutes.set(`DELETE ${path}`, handler); },
  };
  let selectedAccountRole = false;
  let accountRow = null;

  registerAccountRoutes(app, {
    asyncRoute: (handler) => handler,
    pool: {
      async query(sql) {
        selectedAccountRole = /select[\s\S]*account_role[\s\S]*from user_accounts/i.test(sql);
        return {
          rowCount: 1,
          rows: [{ ...accountRow, password_hash: 'hash' }],
        };
      },
    },
    normalizeLogin: (value) => String(value ?? '').trim().toLowerCase(),
    verifyPassword: () => true,
    appendActivityLog: async () => {},
    setSessionCookie: () => {},
    buildUserSessionCookiePayload: (account) => account,
    normalizeUserSessionRow,
    normalizeUserAccountRow: (row) => ({ id: row.id, accountRole: row.account_role }),
  });

  for (const [id, accountRole, expectedRole] of [
    ['trainer-1', 'trainer', 'trainer'],
    ['participant-1', 'participant', 'participant'],
    ['unknown-role-1', 'unexpected', 'participant'],
  ]) {
    accountRow = {
      id,
      login: id,
      email: `${id}@example.test`,
      full_name: id,
      account_role: accountRole,
    };
    const response = createResponseRecorder();
    await registeredRoutes.get('POST /auth/login')(
      { body: { loginOrEmail: id, password: 'password' }, headers: {}, ip: '127.0.0.1' },
      response
    );

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.session.accountRole, expectedRole);
    assert.equal(response.body.session.userId, id);
    assert.equal(response.body.account.accountRole, accountRole);
  }

  assert.equal(selectedAccountRole, true);
});

test('authenticated account update forwards a partial payload to the shared update handler', async () => {
  const registeredRoutes = new Map();
  const app = {
    get(path, handler) { registeredRoutes.set(`GET ${path}`, handler); },
    post(path, handler) { registeredRoutes.set(`POST ${path}`, handler); },
    put(path, handler) { registeredRoutes.set(`PUT ${path}`, handler); },
    patch(path, handler) { registeredRoutes.set(`PATCH ${path}`, handler); },
    delete(path, handler) { registeredRoutes.set(`DELETE ${path}`, handler); },
  };
  let receivedUpdate = null;

  registerAccountRoutes(app, {
    asyncRoute: (handler) => handler,
    requireUserSessionContext: async () => ({ session: { userId: 'user-42' } }),
    updateUserAccountById: async (request, response, userId) => {
      receivedUpdate = { body: request.body, userId };
      response.json({ ok: true });
    },
  });

  const response = createResponseRecorder();
  const body = { service: 'Réanimation' };
  await registeredRoutes.get('PATCH /users/me')({ body }, response);

  assert.deepEqual(receivedUpdate, { body, userId: 'user-42' });
  assert.deepEqual(response.body, { ok: true });
});

test('partial account update preserves fields absent from the payload', async () => {
  const existingAccount = {
    id: 'user-42',
    login: 'trainer-a',
    email: 'trainer-a@example.test',
    full_name: 'Trainer A',
    phone: '0102030405',
    site: 'Site A',
    service: 'Urgences',
    professional_profile: { organization: 'ghef', discipline: 'medical', isManager: false, isIntern: false },
    password_hash: 'stored-password-hash',
    account_role: 'trainer',
    created_at: '2026-01-01T00:00:00.000Z',
  };
  let updateParameters = null;
  const pool = {
    async query(sql, parameters) {
      if (/select \*/i.test(sql)) {
        return { rowCount: 1, rows: [existingAccount] };
      }

      if (/update user_accounts/i.test(sql)) {
        updateParameters = parameters;
        return {
          rowCount: 1,
          rows: [{ ...existingAccount, service: parameters[6] }],
        };
      }

      throw new Error('Unexpected query');
    },
  };
  const { updateUserAccountById } = createServerBusinessHelpers({
    pool,
    normalizeLogin: (value) => String(value ?? '').trim().toLowerCase(),
    normalizeProfessionalProfile: (value) => value,
    normalizeUserSessionRow,
    normalizeUserAccountRow: (row) => ({ id: row.id, service: row.service, accountRole: row.account_role }),
    appendActivityLog: async () => {},
  });
  const response = createResponseRecorder();

  await updateUserAccountById({ body: { service: 'Réanimation' } }, response, existingAccount.id);

  assert.deepEqual(updateParameters?.slice(0, 8), [
    'user-42',
    'trainer-a',
    'trainer-a@example.test',
    'Trainer A',
    '0102030405',
    'Site A',
    'Réanimation',
    JSON.stringify(existingAccount.professional_profile),
  ]);
  assert.deepEqual(response.body, {
    ok: true,
    session: normalizeUserSessionRow({ ...existingAccount, service: 'Réanimation' }),
    account: { id: 'user-42', service: 'Réanimation', accountRole: 'trainer' },
  });
});
