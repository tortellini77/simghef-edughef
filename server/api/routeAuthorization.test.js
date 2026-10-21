import assert from 'node:assert/strict';
import test from 'node:test';
import { createAdminNamespaceGuard, createTrainerOrAdminGuard } from './routeAuthorization.js';

function createResponse() {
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
  };
}

test('admin namespace only leaves explicit authentication entry points public', async () => {
  let nextCount = 0;
  const guard = createAdminNamespaceGuard({
    requireAdminSessionContext: async (_req, res) => {
      res.status(403).json({ ok: false, error: 'admin_required' });
      return null;
    },
  });

  const anonymousResponse = createResponse();
  await guard({ path: '/templates' }, anonymousResponse, () => { nextCount += 1; });
  assert.equal(nextCount, 0);
  assert.equal(anonymousResponse.statusCode, 403);

  await guard({ path: '/auth/login' }, createResponse(), () => { nextCount += 1; });
  await guard({ path: '/auth/password-reset-request' }, createResponse(), () => { nextCount += 1; });
  await guard({ path: '/auth/password-reset' }, createResponse(), () => { nextCount += 1; });
  assert.equal(nextCount, 3);
});

test('admin namespace and Jour J guards admit only their intended authenticated contexts', async () => {
  let adminNext = 0;
  let jourJNext = 0;
  const adminGuard = createAdminNamespaceGuard({
    requireAdminSessionContext: async () => ({ session: { role: 'admin' } }),
  });
  const jourJGuard = createTrainerOrAdminGuard({
    requireTrainerOrAdminSessionContext: async () => ({ accessKind: 'trainer' }),
  });

  await adminGuard({ path: '/mail-jobs' }, createResponse(), () => { adminNext += 1; });
  await jourJGuard({ path: '/check-ins' }, createResponse(), () => { jourJNext += 1; });

  assert.equal(adminNext, 1);
  assert.equal(jourJNext, 1);
});
