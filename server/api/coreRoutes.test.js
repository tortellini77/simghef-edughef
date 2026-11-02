import assert from 'node:assert/strict';
import test from 'node:test';
import registerCoreRoutes from './routes/coreRoutes.js';

async function clientContext({ user = null, admin = null, cookie = true } = {}) {
  const routes = new Map();
  let cleared = 0;
  let payload;
  registerCoreRoutes({
    get: (path, handler) => routes.set(path, handler),
    put() {}, delete() {},
  }, {
    asyncRoute: (handler) => handler,
    resolveUserSessionFromRequest: async () => user,
    resolveAdminSessionFromRequest: async () => admin,
    resolveTrainerSessionFromRequest: async () => null,
    readVisitorContextFromRequest: () => ({ confirmed: false, profile: null }),
    SESSION_COOKIE_NAME: 'shared-session',
    TRAINER_SESSION_COOKIE_NAME: 'trainer-session',
    VISITOR_CONTEXT_COOKIE_NAME: 'visitor-context',
    getCookieValue: (_req, name) => name === 'shared-session' && cookie ? 'test-token' : '',
    clearSessionCookie: () => { cleared += 1; },
    clearTrainerSessionCookie() {}, clearVisitorContextCookie() {},
  });
  await routes.get('/client-context')({}, { json: (value) => { payload = value; } });
  return { cleared, payload };
}

test('client-context preserves the shared cookie for a valid admin session', async () => {
  const admin = { session: { username: 'test-admin' } };
  const result = await clientContext({ admin });
  assert.equal(result.cleared, 0);
  assert.deepEqual(result.payload.adminSession, admin.session);
});

test('client-context preserves a valid user cookie', async () => {
  assert.equal((await clientContext({ user: { session: {}, account: {} } })).cleared, 0);
});

test('client-context still clears an invalid shared session cookie', async () => {
  const result = await clientContext();
  assert.equal(result.cleared, 1);
  assert.equal(result.payload.adminSession, null);
});

test('client-context does not clear an absent cookie', async () => {
  assert.equal((await clientContext({ cookie: false })).cleared, 0);
});
