import assert from 'node:assert/strict';
import test from 'node:test';
import registerTemplateRoutes, { isPublicUploadedAssetStorageKind } from './routes/templateRoutes.js';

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

function createUploadRoute({ storageKind, requireAdminSessionContext }) {
  const getRoutes = new Map();
  const app = {
    get(path, handler) { getRoutes.set(path, handler); },
    post() {},
    put() {},
    patch() {},
    delete() {},
  };

  registerTemplateRoutes(app, {
    asyncRoute: (handler) => handler,
    pool: {
      async query() {
        return {
          rowCount: 1,
          rows: [{
            id: 'asset-1',
            storage_kind: storageKind,
            file_name: 'document.pdf',
            mime_type: 'application/pdf',
            binary_data: Buffer.from('document'),
            size_bytes: 8,
          }],
        };
      },
    },
    requireAdminSessionContext,
  });

  const route = getRoutes.get('/uploads/:id');
  assert.ok(route, 'La route de téléchargement doit être enregistrée.');
  return route;
}

test('only intentional public upload storage kinds remain anonymously downloadable', () => {
  assert.equal(isPublicUploadedAssetStorageKind('program_hero'), true);
  assert.equal(isPublicUploadedAssetStorageKind('site_media_header_logo'), true);
  assert.equal(isPublicUploadedAssetStorageKind('live_media_source'), true);
  assert.equal(isPublicUploadedAssetStorageKind('generated_document'), false);
  assert.equal(isPublicUploadedAssetStorageKind('center_signature'), false);
  assert.equal(isPublicUploadedAssetStorageKind('unknown_asset_kind'), false);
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
