import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import { createPublicWriteRateLimiter } from './publicWriteRateLimiter.js';

async function withServer(max, callback) {
  const app = express();
  app.use(['/registrations', '/public'], createPublicWriteRateLimiter({ max }));
  app.post('/registrations', (_req, res) => res.json({ ok: true }));
  app.post('/public/action', (_req, res) => res.json({ ok: true }));
  app.get('/public/sitemap.xml', (_req, res) => res.send('<xml/>'));
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  try {
    return await callback(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('public POST requests share a bounded rate limit without affecting GET', async () => {
  await withServer(2, async (base) => {
    assert.equal((await fetch(`${base}/registrations`, { method: 'POST' })).status, 200);
    assert.equal((await fetch(`${base}/public/action`, { method: 'POST' })).status, 200);
    const blocked = await fetch(`${base}/registrations`, { method: 'POST' });
    assert.equal(blocked.status, 429);
    assert.equal((await blocked.json()).error, 'too_many_requests');
    assert.equal((await fetch(`${base}/public/sitemap.xml`)).status, 200);
  });
});
