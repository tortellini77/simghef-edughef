import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildContentDisposition,
  decodeUploadFileName,
  isAllowedUploadMimeType,
  normalizeUploadMimeType,
  resolveServedFileHeaders,
  toStorableMimeType,
} from './uploadSecurity.js';

test('upload MIME allow-list refuses executable browser content', () => {
  for (const mimeType of ['text/html', 'application/xhtml+xml', 'text/xml', 'application/javascript', 'text/javascript', 'image/svg+xml', '']) {
    assert.equal(isAllowedUploadMimeType(mimeType), false, mimeType);
  }
  for (const mimeType of ['application/pdf', 'image/png', 'image/jpeg', 'video/mp4', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']) {
    assert.equal(isAllowedUploadMimeType(mimeType), true, mimeType);
  }
  assert.equal(normalizeUploadMimeType('Application/PDF; charset=binary'), 'application/pdf');
});

test('stored executable or unknown content is always an opaque download', () => {
  for (const mimeType of ['text/html', 'image/svg+xml', 'application/x-unknown', null]) {
    const headers = resolveServedFileHeaders({ mimeType, fileName: 'unsafe.html' });
    assert.equal(headers['Content-Type'], 'application/octet-stream', String(mimeType));
    assert.match(headers['Content-Disposition'], /^attachment;/, String(mimeType));
    assert.equal(headers['X-Content-Type-Options'], 'nosniff');
    assert.match(headers['Content-Security-Policy'], /sandbox/);
  }
});

test('PDF and raster images retain their supported inline rendering', () => {
  const pdf = resolveServedFileHeaders({ mimeType: 'application/pdf', fileName: 'support.pdf' });
  assert.equal(pdf['Content-Type'], 'application/pdf');
  assert.match(pdf['Content-Disposition'], /^inline;/);
  assert.equal(pdf['Content-Security-Policy'], undefined);

  const png = resolveServedFileHeaders({ mimeType: 'image/png', fileName: 'illustration.png' });
  assert.equal(png['Content-Type'], 'image/png');
  assert.match(png['Content-Disposition'], /^inline;/);
  assert.match(png['Content-Security-Policy'], /sandbox/);
});

test('upload file names are safe in response headers', () => {
  assert.equal(decodeUploadFileName(encodeURIComponent('../../etc/passwd')), '_.._etc_passwd');
  assert.equal(decodeUploadFileName('%E0%A4%A'), '%E0%A4%A');
  assert.equal(decodeUploadFileName(encodeURIComponent('a\r\nSet-Cookie: x=1.pdf')), 'aSet-Cookie: x=1.pdf');
  const disposition = buildContentDisposition('attachment', 'rapport "final" é.pdf');
  assert.ok(!/[\r\n]/.test(disposition));
  assert.match(disposition, /filename\*=UTF-8''/);
  assert.ok(!disposition.includes('"final"'));
});

test('MIME types are normalized before persistence', () => {
  assert.equal(toStorableMimeType('Application/PDF; charset=x'), 'application/pdf');
  assert.equal(toStorableMimeType('video/x-m4v'), 'video/x-m4v');
  for (const unsafeType of ['text/html', 'image/svg+xml', 'application/javascript', '', undefined, null]) {
    assert.equal(toStorableMimeType(unsafeType), 'application/octet-stream', String(unsafeType));
  }
});
