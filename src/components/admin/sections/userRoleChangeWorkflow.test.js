import assert from 'node:assert/strict';
import test from 'node:test';
import { changeUserAccountRole } from './userRoleChangeWorkflow.js';

test('role changes refresh accounts before the next toggle is calculated', async () => {
  let account = { id: 'user-1', fullName: 'Test User', accountRole: 'participant' };
  const requestedRoles = [];
  const feedback = [];

  const updateRole = async (userId, accountRole) => {
    assert.equal(userId, account.id);
    requestedRoles.push(accountRole);
    return { ok: true, account: { ...account, accountRole } };
  };
  const refreshCatalog = async () => {
    account = { ...account, accountRole: requestedRoles.at(-1) };
    return true;
  };

  assert.equal(await changeUserAccountRole({ account, updateRole, refreshCatalog, setFeedback: (value) => feedback.push(value) }), true);
  assert.equal(account.accountRole, 'trainer');
  assert.equal(await changeUserAccountRole({ account, updateRole, refreshCatalog, setFeedback: (value) => feedback.push(value) }), true);

  assert.deepEqual(requestedRoles, ['trainer', 'participant']);
  assert.equal(account.accountRole, 'participant');
  assert.deepEqual(feedback.map((item) => item.tone), ['success', 'success']);
});

test('role mutation failure is reported as a mutation failure and skips refresh', async () => {
  const feedback = [];
  let refreshCount = 0;

  const result = await changeUserAccountRole({
    account: { id: 'user-1', fullName: 'Test User', accountRole: 'participant' },
    updateRole: async () => ({ ok: false, message: 'HTTP 401' }),
    refreshCatalog: async () => { refreshCount += 1; return true; },
    setFeedback: (value) => feedback.push(value),
  });

  assert.equal(result, false);
  assert.equal(refreshCount, 0);
  assert.deepEqual(feedback, [{ tone: 'error', message: 'HTTP 401' }]);
});

test('refresh failure does not relabel a successful role mutation as failed', async () => {
  const feedback = [];
  const result = await changeUserAccountRole({
    account: { id: 'user-1', fullName: 'Test User', accountRole: 'participant' },
    updateRole: async () => ({
      ok: true,
      account: { id: 'user-1', fullName: 'Test User', accountRole: 'trainer' },
    }),
    refreshCatalog: async () => false,
    setFeedback: (value) => feedback.push(value),
  });

  assert.equal(result, true);
  assert.deepEqual(feedback.map((item) => item.tone), ['success', 'error']);
  assert.match(feedback[0].message, /désormais formateur/);
  assert.match(feedback[1].message, /rôle a bien été modifié/);
  assert.match(feedback[1].message, /GET \/api\/users/);
});