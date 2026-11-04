import assert from 'node:assert/strict';
import test from 'node:test';
import { prepareRegistration, canRequestCancellation } from './registrationPolicy.js';
import { hasAdminRequestPermission } from './adminPermissionPolicy.js';
const program = { id: 'p', site_variant: 'simghef', is_active: true };
const profile = { organization: 'ghef', discipline: 'paramedical', isManager: false };
const user = { session: { userId: 'owner', fullName: 'Compte réel', email: 'owner@example.test' }, account: { professionalProfile: profile } };
const input = { id: 'r', programId: 'p', sessionId: 's', requesterName: 'Déclaratif', requesterEmail: 'spoof@example.test', requesterUserId: 'victim', workflowStatus: 'confirmed', managerEmail: 'manager@example.test', profile, participants: [{ firstName: 'A', lastName: 'B', cancellationStatus: 'approved' }] };
test('creation derives owner and workflow from the authenticated account, never client claims', () => {
  const result = prepareRegistration(input, { user, program });
  assert.equal(result.requesterUserId, 'owner');
  assert.equal(result.requesterEmail, 'owner@example.test');
  assert.equal(result.workflowStatus, 'pending_manager_approval');
  assert.equal(result.participants[0].cancellationStatus, undefined);
  assert.equal(result.headValidationConfirmed, false);
});
test('guest is restricted to active conferences and cannot claim account ownership', () => {
  assert.throws(() => prepareRegistration(input, { program }), { statusCode: 401 });
  assert.throws(() => prepareRegistration(input, { user, program: { ...program, is_active: false } }), { statusCode: 404 });
  const result = prepareRegistration({ ...input, profile: { organization: 'external', discipline: 'medical' } }, { program: { ...program, site_variant: 'conferences' } });
  assert.equal(result.requesterUserId, undefined);
  assert.equal(result.workflowStatus, 'confirmed');
});
test('malformed participant lists and bypassed manager approval are refused', () => {
  assert.throws(() => prepareRegistration({ ...input, participants: [{}] }, { user, program }), { statusCode: 400 });
  assert.throws(() => prepareRegistration({ ...input, managerEmail: '' }, { user, program }), { statusCode: 400 });
});
test('only the owner or an authorized administrative caller may request cancellation', () => {
  const registration = { requesterUserId: 'owner' };
  assert.equal(canRequestCancellation(registration, user), true);
  assert.equal(canRequestCancellation(registration, { session: { userId: 'other' } }), false);
  assert.equal(canRequestCancellation(registration), false);
  assert.equal(canRequestCancellation({}, { session: {} }), false);
});
test('fine permissions apply to direct API calls including custom admin profiles', () => {
  const secretary = { permissions: { sections: ['inscriptions', 'documents'] } };
  assert.equal(hasAdminRequestPermission(secretary, { originalUrl: '/formations/p', method: 'PUT' }), false);
  assert.equal(hasAdminRequestPermission(secretary, { originalUrl: '/api/registrations/r/confirm', method: 'PATCH' }), true);
  assert.equal(hasAdminRequestPermission({ role: 'admin', permissions: { sections: [] } }, { path: '/formations/p', method: 'DELETE' }), false);
  assert.equal(hasAdminRequestPermission({ permissions: { sections: ['formations'] } }, { path: '/formations/p', method: 'PUT' }), true);
});
test('duplicate candidates inside the same group are refused', () => {
  assert.throws(() => prepareRegistration({ ...input, participants:[{ firstName:'Alice',lastName:'Test',email:'a@example.test' },{firstName:'Alice',lastName:'Test',email:'different@example.test'}] }, { program, admin:{ session:{ username:'admin' } } }), { statusCode:409 });
});
