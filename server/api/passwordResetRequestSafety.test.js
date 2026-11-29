import assert from 'node:assert/strict';
import test from 'node:test';
import registerAccountRoutes from './routes/accountRoutes.js';

function createResponse() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    set() { return this; },
  };
}

function setup({ exists, smtpConfigured }) {
  const routes = new Map();
  const queued = [];
  registerAccountRoutes({ get() {}, put() {}, patch() {}, delete() {}, post(path, handler) { routes.set(path, handler); } }, {
    asyncRoute: (handler) => handler,
    normalizeLogin: (value) => String(value ?? '').trim().toLowerCase(),
    pool: { async query(sql) {
      if (/^\s*select/i.test(sql)) {
        return exists
          ? { rowCount: 1, rows: [{ id: 'user-1', username: 'admin', email: 'cible@example.test', label: 'Admin' }] }
          : { rowCount: 0, rows: [] };
      }
      return { rowCount: 1, rows: [] };
    } },
    createPasswordResetToken: () => 'TEST-SECRET-RESET-TOKEN',
    hashOpaqueToken: (value) => `hash(${value})`,
    getRequestPublicBaseUrl: () => 'https://example.test',
    queueOutboundMailJob: async (_pool, job) => { queued.push(job); return { id: 'mail-1', jobKind: job.jobKind, status: 'queued' }; },
    appendActivityLog: async () => {},
    triggerOutboundMailProcessing: () => {},
    isSmtpConfigured: () => smtpConfigured,
  });
  return { routes, queued };
}

async function request(routes, path, email = 'cible@example.test') {
  const response = createResponse();
  await routes.get(path)({ body: { email }, headers: {} }, response);
  return response;
}

for (const path of ['/admin/auth/password-reset-request', '/auth/password-reset-request']) {
  test(`${path} does not enumerate accounts or expose tokens in production`, async () => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const found = setup({ exists: true, smtpConfigured: false });
      const missing = setup({ exists: false, smtpConfigured: false });
      const foundResponse = await request(found.routes, path);
      const missingResponse = await request(missing.routes, path, 'unknown@example.test');
      assert.equal(foundResponse.statusCode, 200);
      assert.deepEqual(missingResponse.body, foundResponse.body);
      assert.equal(foundResponse.body.token, undefined);
      assert.equal(found.queued.length, 1);
      assert.equal(missing.queued.length, 0);
    } finally {
      if (previous === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = previous;
    }
  });
}
