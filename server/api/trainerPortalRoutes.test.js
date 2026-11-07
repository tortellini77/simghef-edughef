import assert from 'node:assert/strict';
import test from 'node:test';
import registerTrainerPortalRoutes from './routes/trainerPortalRoutes.js';
import { getTrainerMissionState } from './trainerMissionService.js';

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
  };
}

function createRoutes({ query, requireTrainerUserSessionContext, requireAssignedTrainerSessionContext }) {
  const handlers = new Map();
  const app = {
    post(path, handler) {
      handlers.set(path, handler);
    },
    get(path, handler) {
      handlers.set(path, handler);
    },
  };
  registerTrainerPortalRoutes(app, {
    asyncRoute: (handler) => handler,
    pool: { query },
    requireTrainerUserSessionContext,
    requireAssignedTrainerSessionContext,
    getTrainerMissionState: (session) => getTrainerMissionState(session, { now: new Date('2026-10-11T08:30:00Z'), timeZone: 'Europe/Paris' }),
  });
  return handlers;
}

test('mission list is scoped to the connected user and returns only the minimal DTO', async () => {
  let queryParams;
  const handlers = createRoutes({
    query: async (sql, params) => {
      assert.match(sql, /where assignments\.user_id = \$1/);
      assert.doesNotMatch(sql, /accounts\.email|trainer_ids|trainer_full_name/);
      queryParams = params;
      return {
        rows: [true, false, null].map((mealIncluded, index) => ({
          session_id: `session-${index}`,
          program_id: `program-${index}`,
          program_title: `Formation ${index}`,
          program_location: 'Bâtiment A',
          date_as_text: '2026-10-11',
          start_time_as_text: '10:00',
          end_time_as_text: '11:00',
          site: 'Centre SIMGHEF',
          room: 'Salle 2',
          meal_included: mealIncluded,
        })),
      };
    },
    requireTrainerUserSessionContext: async () => ({ session: { userId: 'trainer-7', accountRole: 'trainer' } }),
    requireAssignedTrainerSessionContext: async () => null,
  });

  const response = createResponseRecorder();
  await handlers.get('/trainer/missions')({ headers: {} }, response);

  assert.deepEqual(queryParams, ['trainer-7']);
  assert.equal(response.body.missions.length, 3);
  assert.deepEqual(response.body.missions.map((mission) => mission.mealIncluded), [true, false, null]);
  assert.equal(response.body.missions[0].state, 'ongoing');
  assert.equal(response.body.missions[0].site, 'Centre SIMGHEF');
  assert.equal(response.body.missions[0].room, 'Salle 2');
  assert.equal(response.body.missions[0].location, 'Bâtiment A');
  assert.deepEqual(Object.keys(response.body.missions[0]), [
    'sessionId', 'program', 'date', 'startTime', 'endTime', 'site', 'room', 'location', 'mealIncluded', 'state',
  ]);
});

test('mission detail requires assignment before querying and never returns another trainer mission', async () => {
  let detailQueryCount = 0;
  const handlers = createRoutes({
    query: async () => {
      detailQueryCount += 1;
      return {
        rowCount: 1,
        rows: [{
          session_id: 'assigned-session',
          program_id: 'program-1',
          program_title: 'Formation autorisée',
          program_location: 'Bâtiment A',
          date_as_text: '2026-10-11',
          start_time_as_text: '10:00',
          end_time_as_text: '11:00',
          site: 'Centre SIMGHEF',
          room: 'Salle 2',
          meal_included: false,
        }],
      };
    },
    requireTrainerUserSessionContext: async () => ({ session: { userId: 'trainer-a', accountRole: 'trainer' } }),
    requireAssignedTrainerSessionContext: async (_req, res, sessionId) => {
      if (sessionId !== 'assigned-session') {
        res.status(403).json({ ok: false, error: 'forbidden' });
        return null;
      }
      return { accessKind: 'assigned_trainer' };
    },
  });

  const forbiddenResponse = createResponseRecorder();
  await handlers.get('/trainer/missions/:sessionId')({ params: { sessionId: 'other-session' } }, forbiddenResponse);
  assert.equal(forbiddenResponse.statusCode, 403);
  assert.deepEqual(forbiddenResponse.body, { ok: false, error: 'forbidden' });
  assert.equal(detailQueryCount, 0);

  const authorizedResponse = createResponseRecorder();
  await handlers.get('/trainer/missions/:sessionId')({ params: { sessionId: 'assigned-session' } }, authorizedResponse);
  assert.equal(authorizedResponse.statusCode, 200);
  assert.equal(authorizedResponse.body.mission.sessionId, 'assigned-session');
  assert.equal(authorizedResponse.body.mission.program.title, 'Formation autorisée');
  assert.equal(authorizedResponse.body.mission.mealIncluded, false);
  assert.equal(detailQueryCount, 1);
});

test('unknown mission detail does not disclose whether a session exists', async () => {
  let queryParams;
  const handlers = createRoutes({
    query: async (_sql, params) => {
      queryParams = params;
      return { rowCount: 0, rows: [] };
    },
    requireTrainerUserSessionContext: async () => ({ session: { userId: 'trainer-a', accountRole: 'trainer' } }),
    requireAssignedTrainerSessionContext: async (_req, res) => {
      res.status(403).json({ ok: false, error: 'forbidden' });
      return null;
    },
  });

  const response = createResponseRecorder();
  await handlers.get('/trainer/missions/:sessionId')({ params: { sessionId: 'unknown' } }, response);
  assert.equal(response.statusCode, 403);
  assert.deepEqual(response.body, { ok: false, error: 'forbidden' });
  assert.equal(queryParams, undefined);
});
