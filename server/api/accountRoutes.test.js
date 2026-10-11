import assert from 'node:assert/strict';
import test from 'node:test';
import registerAccountRoutes from './routes/accountRoutes.js';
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