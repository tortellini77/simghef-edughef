import assert from 'node:assert/strict';
import test from 'node:test';
import registerCoreRoutes from './routes/coreRoutes.js';
test('readiness depends on the database while liveness remains independent', async () => {
  const routes = new Map(); let failed = false;
  registerCoreRoutes({ get: (path, handler) => routes.set(path, handler), put() {}, delete() {} }, {
    asyncRoute: (handler) => handler,
    pool: { query: async () => { if (failed) throw new Error('private infrastructure detail'); return { rows: [] }; } },
    isSmtpConfigured: () => false, isMailWorkerEnabled: () => false,
  });
  const response = () => ({ code: 200, status(code) { this.code = code; return this; }, json(body) { this.body = body; }, setHeader() {} });
  let res = response(); await routes.get('/ready')({}, res); assert.equal(res.code, 200);
  failed = true; res = response(); await routes.get('/ready')({}, res); assert.equal(res.code, 503); assert.deepEqual(res.body, { ok: false, error: 'not_ready' });
  res = response(); routes.get('/health')({}, res); assert.equal(res.body.ok, true);
});
