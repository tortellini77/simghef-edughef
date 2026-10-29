import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import zlib from 'node:zlib';
import express from 'express';
import proxyaddr from 'proxy-addr';
import qs from 'qs';

test('mapped IPv6 trust subnet does not trust unrelated IPv4 clients', () => {
  const trust = proxyaddr.compile('::ffff:10.0.0.0/8');
  assert.equal(trust('203.0.113.1'), false);
});

test('comma query serialization handles a non-callable own toString without throwing', () => {
  assert.doesNotThrow(() => qs.stringify({ a: [{ toString: 'x' }] }, { arrayFormat: 'comma' }));
});

test('compressed JSON with trailing bytes cannot crash the HTTP parser', { timeout: 10000 }, async () => {
  const app = express();
  app.use(express.json({ limit: '25mb' }));
  app.post('/fixture', (_req, res) => res.json({ ok: true }));
  app.get('/health', (_req, res) => res.json({ ok: true }));
  app.use((_error, _req, res, _next) => res.status(400).json({ ok: false }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const port = server.address().port;
  try {
    const body = Buffer.concat([zlib.gzipSync(Buffer.from('{"synthetic":true}')), Buffer.from('invalid trailing bytes')]);
    const status = await new Promise((resolve, reject) => {
      const req = http.request({
        hostname: '127.0.0.1', port, method: 'POST', path: '/fixture',
        headers: { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip', 'Content-Length': body.length },
      }, res => { res.resume(); res.on('end', () => resolve(res.statusCode)); });
      req.on('error', reject);
      req.end(body);
    });
    assert.ok([200, 400].includes(status));
    const health = await fetch('http://127.0.0.1:' + port + '/health');
    assert.equal(health.status, 200);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});
