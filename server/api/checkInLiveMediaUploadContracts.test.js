import assert from 'node:assert/strict';
import test from 'node:test';
import registerCheckInRoutes from './routes/checkInRoutes.js';

function createResponseRecorder() {
  let statusCode = 200;
  let jsonValue;

  return {
    status(code) {
      statusCode = code;
      return this;
    },
    json(value) {
      jsonValue = value;
    },
    get statusCode() {
      return statusCode;
    },
    get jsonValue() {
      return jsonValue;
    },
  };
}

function createUploadRoute({ poolQuery = async () => ({ rowCount: 1, rows: [] }) } = {}) {
  const postRoutes = new Map();
  const app = {
    get() {},
    post(path, ...handlers) {
      postRoutes.set(path, handlers.at(-1));
    },
    put() {},
    patch() {},
    delete() {},
  };

  registerCheckInRoutes(app, {
    asyncRoute(handler) {
      return handler;
    },
    pool: { query: poolQuery },
    requireTrainerOrAdminSessionContext: async () => ({ accessKind: 'trainer' }),
  });

  const uploadRoute = postRoutes.get('/check-in-live-media/upload');
  assert.ok(uploadRoute, 'La route d’upload Jour J doit être enregistrée.');
  return uploadRoute;
}

test('the Jour J upload route returns every field required by the client success contract', async () => {
  const queries = [];
  const uploadRoute = createUploadRoute({
    poolQuery: async (sql, parameters) => {
      queries.push({ sql, parameters });
      return { rowCount: 1, rows: [] };
    },
  });
  const response = createResponseRecorder();

  await uploadRoute(
    {
      body: Buffer.from('support de formation'),
      headers: {
        'x-upload-filename': encodeURIComponent('support.pdf'),
        'content-type': 'application/pdf',
      },
    },
    response
  );

  assert.equal(response.statusCode, 201);
  assert.equal(response.jsonValue?.ok, true);
  assert.match(response.jsonValue?.asset?.assetId ?? '', /^[0-9a-f-]{36}$/i);
  assert.equal(response.jsonValue?.asset?.url, `/api/uploads/${response.jsonValue?.asset?.assetId}`);
  assert.equal(response.jsonValue?.asset?.fileName, 'support.pdf');
  assert.equal(response.jsonValue?.asset?.mimeType, 'application/pdf');
  assert.equal(response.jsonValue?.asset?.size, Buffer.byteLength('support de formation'));
  assert.equal(queries.length, 1);
});

test('the Jour J upload route rejects an unusable payload instead of returning an incomplete success', async () => {
  const uploadRoute = createUploadRoute();
  const response = createResponseRecorder();

  await uploadRoute(
    {
      body: Buffer.alloc(0),
      headers: {},
    },
    response
  );

  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.jsonValue, {
    ok: false,
    error: 'uploaded_asset_empty',
    message: 'Le fichier sélectionné est vide ou illisible.',
  });
});
