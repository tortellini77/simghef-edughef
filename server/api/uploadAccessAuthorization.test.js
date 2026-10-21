import assert from 'node:assert/strict';
import test from 'node:test';
import registerTemplateRoutes, { isPublicUploadedAssetStorageKind, normalizeDocumentVisibilityInput } from './routes/templateRoutes.js';

function createResponse() {
  return {
    statusCode: 200,
    body: null,
    headers: {},
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
    setHeader(name, value) {
      this.headers[name] = value;
    },
    send(body) {
      this.body = body;
    },
    end(body) {
      this.body = body;
    },
  };
}

function createUploadRoute({
  storageKind,
  documentVisibility = null,
  trainingAccess = false,
  trainingProgramId = documentVisibility === 'training_private' ? 'program-1' : null,
  trainingSessionId = documentVisibility === 'training_private' ? 'session-1' : null,
  requireAdminSessionContext,
  resolveAdminSessionFromRequest = async () => null,
  resolveUserSessionFromRequest = async () => null,
}) {
  const getRoutes = new Map();
  const app = {
    get(path, handler) { getRoutes.set(path, handler); },
    post() {},
    patch() {},
    put() {},
    delete() {},
  };

  registerTemplateRoutes(app, {
    asyncRoute: (handler) => handler,
    pool: {
      async query(sql) {
        if (sql.includes('select 1') && sql.includes('from training_session_trainers')) {
          return { rowCount: trainingAccess ? 1 : 0, rows: trainingAccess ? [{ '?column?': 1 }] : [] };
        }
        return {
          rowCount: 1,
          rows: [{
            id: 'asset-1',
            storage_kind: storageKind,
            document_visibility: documentVisibility,
            training_program_id: trainingProgramId,
            training_session_id: trainingSessionId,
            file_name: 'document.pdf',
            mime_type: 'application/pdf',
            binary_data: Buffer.from('document'),
            size_bytes: 8,
          }],
        };
      },
    },
    requireAdminSessionContext,
    resolveAdminSessionFromRequest,
    resolveUserSessionFromRequest,
  });

  const route = getRoutes.get('/uploads/:id');
  assert.ok(route, 'La route de téléchargement doit être enregistrée.');
  return route;
}

test('only intentional public upload storage kinds remain anonymously downloadable', () => {
  assert.equal(isPublicUploadedAssetStorageKind('document_source'), false);
  assert.equal(isPublicUploadedAssetStorageKind('program_hero'), true);
  assert.equal(isPublicUploadedAssetStorageKind('site_media_header_logo'), true);
  assert.equal(isPublicUploadedAssetStorageKind('live_media_source'), true);
  assert.equal(isPublicUploadedAssetStorageKind('generated_document'), false);
  assert.equal(isPublicUploadedAssetStorageKind('center_signature'), false);
  assert.equal(isPublicUploadedAssetStorageKind('unknown_asset_kind'), false);
});

test('document visibility requires an explicit training session and keeps admin_private as the safe default', () => {
  assert.deepEqual(normalizeDocumentVisibilityInput({}), { visibility: 'admin_private', trainingProgramId: '', trainingSessionId: '' });
  assert.deepEqual(normalizeDocumentVisibilityInput({ visibility: 'training_private' }), { error: 'training_document_session_required' });
  assert.deepEqual(normalizeDocumentVisibilityInput({ visibility: 'training_private', trainingProgramId: 'program-1' }), {
    error: 'training_document_session_required',
  });
  assert.deepEqual(normalizeDocumentVisibilityInput({ visibility: 'public', trainingProgramId: 'program-1' }), { error: 'training_document_context_not_allowed' });
  assert.deepEqual(normalizeDocumentVisibilityInput({ visibility: 'training_private', trainingSessionId: 'session-1' }), {
    visibility: 'training_private', trainingProgramId: '', trainingSessionId: 'session-1',
  });
});

test('anonymous requests cannot download a generated document', async () => {
  const route = createUploadRoute({
    storageKind: 'generated_document',
    requireAdminSessionContext: async (_req, response) => {
      response.status(403).json({ ok: false, error: 'admin_auth_required' });
      return null;
    },
  });
  const response = createResponse();

  await route({ params: { id: 'asset-1' }, headers: {} }, response);

  assert.equal(response.statusCode, 403);
  assert.deepEqual(response.body, { ok: false, error: 'admin_auth_required' });
});

test('an authenticated administrator can download a generated document', async () => {
  const route = createUploadRoute({
    storageKind: 'generated_document',
    requireAdminSessionContext: async () => ({ session: { role: 'admin' } }),
  });
  const response = createResponse();

  await route({ params: { id: 'asset-1' }, headers: {} }, response);

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.toString(), 'document');
  assert.equal(response.headers['Content-Type'], 'application/pdf');
});

test('public catalogue assets remain downloadable without an administrator session', async () => {
  let adminCheckCalled = false;
  const route = createUploadRoute({
    storageKind: 'program_hero',
    requireAdminSessionContext: async () => {
      adminCheckCalled = true;
      return null;
    },
  });
  const response = createResponse();

  await route({ params: { id: 'asset-1' }, headers: {} }, response);

  assert.equal(adminCheckCalled, false);
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.toString(), 'document');
});

test('an explicitly public document source is downloadable while an unclassified legacy source stays private', async () => {
  const publicRoute = createUploadRoute({
    storageKind: 'document_source',
    documentVisibility: 'public',
    requireAdminSessionContext: async () => null,
  });
  const publicResponse = createResponse();
  await publicRoute({ params: { id: 'asset-1' }, headers: {} }, publicResponse);
  assert.equal(publicResponse.statusCode, 200);

  const legacyRoute = createUploadRoute({
    storageKind: 'document_source',
    requireAdminSessionContext: async (_req, response) => {
      response.status(401).json({ ok: false, error: 'admin_auth_required' });
      return null;
    },
  });
  const legacyResponse = createResponse();
  await legacyRoute({ params: { id: 'asset-1' }, headers: {} }, legacyResponse);
  assert.equal(legacyResponse.statusCode, 401);
});

test('training-private source requires a matching participant or trainer context and never admits the shared Jour J account', async () => {
  const request = { params: { id: 'asset-1' }, headers: {} };
  const response = createResponse();
  const allowedRoute = createUploadRoute({
    storageKind: 'document_source', documentVisibility: 'training_private', trainingAccess: true,
    requireAdminSessionContext: async () => null,
    resolveUserSessionFromRequest: async () => ({ session: { userId: 'user-1' }, account: { email: 'participant@example.test' } }),
  });
  await allowedRoute(request, response);
  assert.equal(response.statusCode, 200);

  const deniedResponse = createResponse();
  const deniedRoute = createUploadRoute({
    storageKind: 'document_source', documentVisibility: 'training_private', trainingAccess: false,
    requireAdminSessionContext: async () => null,
    resolveUserSessionFromRequest: async () => ({ session: { userId: 'user-2', accountRole: 'trainer' }, account: { email: 'other@example.test' } }),
  });
  await deniedRoute(request, deniedResponse);
  assert.equal(deniedResponse.statusCode, 403);

  const sharedResponse = createResponse();
  const sharedRoute = createUploadRoute({
    storageKind: 'document_source', documentVisibility: 'training_private', trainingAccess: true,
    requireAdminSessionContext: async () => null,
    resolveUserSessionFromRequest: async () => null,
  });
  await sharedRoute(request, sharedResponse);
  assert.equal(sharedResponse.statusCode, 401);
});

test('a training-private source cannot be accessed across sessions or from a program-only legacy context', async () => {
  const request = { params: { id: 'asset-1' }, headers: {} };
  const participant = async () => ({ session: { userId: 'user-1' }, account: { email: 'participant@example.test' } });

  const otherSessionResponse = createResponse();
  const otherSessionRoute = createUploadRoute({
    storageKind: 'document_source',
    documentVisibility: 'training_private',
    trainingSessionId: 'session-b',
    trainingAccess: false,
    requireAdminSessionContext: async () => null,
    resolveUserSessionFromRequest: participant,
  });
  await otherSessionRoute(request, otherSessionResponse);
  assert.equal(otherSessionResponse.statusCode, 403);
  assert.equal(otherSessionResponse.body.error, 'document_access_forbidden');

  const programOnlyResponse = createResponse();
  const programOnlyRoute = createUploadRoute({
    storageKind: 'document_source',
    documentVisibility: 'training_private',
    trainingProgramId: 'program-1',
    trainingSessionId: null,
    trainingAccess: true,
    requireAdminSessionContext: async () => null,
    resolveUserSessionFromRequest: participant,
  });
  await programOnlyRoute(request, programOnlyResponse);
  assert.equal(programOnlyResponse.statusCode, 403);
  assert.equal(programOnlyResponse.body.error, 'document_access_forbidden');
});
