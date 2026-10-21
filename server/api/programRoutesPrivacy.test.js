import assert from 'node:assert/strict';
import test from 'node:test';
import registerProgramRoutes from './routes/programRoutes.js';

function createResponse() {
  return { body: null, json(body) { this.body = body; } };
}

function createRoute(resolveAdminSessionFromRequest) {
  const handlers = new Map();
  registerProgramRoutes({
    get(path, handler) { handlers.set(path, handler); },
    put() {},
    delete() {},
  }, {
    asyncRoute: (handler) => handler,
    resolveAdminSessionFromRequest,
    pool: {
      query: async (sql) => {
        if (sql.includes('from training_programs')) {
          return { rowCount: 1, rows: [{ id: 'program-1', slug: 'program-1', title: 'Formation' }] };
        }
        return { rows: [{ id: 'session-1', program_id: 'program-1', trainer_ids: ['trainer-1'], trainers: [{ id: 'trainer-1', fullName: 'A', email: 'a@example.test' }] }] };
      },
    },
    normalizeProgramRow: (program, sessions) => ({
      ...program,
      scenarioSources: [{ id: 'internal-scenario', sourceFile: { url: '/api/uploads/private' } }],
      questionnaireOverrides: { pre_test: { definition: { questions: [{ id: 'internal-question' }] } } },
      questionnaireMailSettings: { sendPreTestCorrectionEmail: true },
      checkInJourneySteps: [{ id: 'internal-step' }],
      sessions: sessions.map((session) => ({ id: session.id, trainerIds: session.trainer_ids, trainers: session.trainers })),
    }),
  });
  return handlers.get('/formations');
}

test('public program catalog never discloses trainer assignment identifiers or email addresses', async () => {
  const response = createResponse();
  await createRoute(async () => null)({}, response);
  assert.deepEqual(response.body.programs[0].sessions, [{ id: 'session-1' }]);
  assert.doesNotMatch(JSON.stringify(response.body), /trainer-1|a@example\.test|internal-scenario|internal-question|internal-step/);
  assert.deepEqual(response.body.programs[0].scenarioSources, []);
  assert.deepEqual(response.body.programs[0].questionnaireOverrides, {});
  assert.equal(response.body.programs[0].checkInJourneySteps, undefined);
});

test('authenticated administrators retain assignment data required by program administration', async () => {
  const response = createResponse();
  await createRoute(async () => ({ session: { role: 'admin' } }))({}, response);
  assert.deepEqual(response.body.programs[0].sessions[0].trainerIds, ['trainer-1']);
  assert.equal(response.body.programs[0].sessions[0].trainers[0].email, 'a@example.test');
  assert.equal(response.body.programs[0].scenarioSources[0].id, 'internal-scenario');
});
