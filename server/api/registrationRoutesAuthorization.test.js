import assert from 'node:assert/strict';
import test from 'node:test';
import registerRegistrationRoutes from './routes/registrationRoutes.js';

function response() {
  return { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; } };
}

test('anonymous, participant, trainer and shared Jour J contexts cannot access administrative registration operations', async () => {
  const routes = new Map();
  registerRegistrationRoutes({
    get(path, handler) { routes.set(`GET ${path}`, handler); },
    post() {}, patch(path, handler) { routes.set(`PATCH ${path}`, handler); }, delete(path, handler) { routes.set(`DELETE ${path}`, handler); },
  }, {
    asyncRoute: (handler) => handler,
    requireAdminSessionContext: async (_req, res) => { res.status(403).json({ ok: false, error: 'admin_required' }); return null; },
  });

  for (const route of ['GET /registrations', 'PATCH /registrations/:id/confirm', 'PATCH /registrations/:id/cancellation-decision', 'DELETE /registrations/:id']) {
    const res = response();
    await routes.get(route)({ params: { id: 'registration-1' }, body: {} }, res);
    assert.equal(res.statusCode, 403, route);
  }
});
