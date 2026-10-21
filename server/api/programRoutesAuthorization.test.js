import assert from 'node:assert/strict';
import test from 'node:test';
import registerProgramRoutes from './routes/programRoutes.js';

function createResponse() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

function createRoutes(requireAdminSessionContext) {
  const handlers = new Map();
  registerProgramRoutes({
    get(path, handler) { handlers.set(`GET ${path}`, handler); },
    put(path, handler) { handlers.set(`PUT ${path}`, handler); },
    delete(path, handler) { handlers.set(`DELETE ${path}`, handler); },
  }, {
    asyncRoute: (handler) => handler,
    pool: {
      connect: async () => { throw new Error('database must not be reached without authorization'); },
      query: async () => { throw new Error('database must not be reached without authorization'); },
    },
    requireAdminSessionContext,
    normalizeProgramRow: (value) => value,
    normalizeTrainingProgramPayload: () => null,
    upsertProgramWithSessions: async () => null,
    normalizeActivityActor: () => ({}),
    appendActivityLog: async () => {},
  });
  return handlers;
}

test('anonymous and individual trainer requests cannot mutate or delete programs', async () => {
  for (const accountRole of ['participant', 'trainer']) {
    const handlers = createRoutes(async (_req, res) => {
      res.status(403).json({ ok: false, error: `${accountRole}_forbidden` });
      return null;
    });
    for (const method of ['PUT /formations/:id', 'DELETE /formations/:id']) {
      const response = createResponse();
      await handlers.get(method)({ params: { id: 'program-1' }, body: {} }, response);
      assert.equal(response.statusCode, 403);
      assert.equal(response.body.ok, false);
    }
  }
});
