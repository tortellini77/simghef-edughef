import assert from 'node:assert/strict';
import test from 'node:test';
import { inspectTechnicalRetention, purgeTechnicalRetention } from './retentionService.js';
test('retention preview only reads aggregate counts', async () => {
  const queries = [];
  const result = await inspectTechnicalRetention({ query: async (sql) => { queries.push(sql); return { rows:[{ drafts:2, logs:3 }] }; } });
  assert.deepEqual(result,{drafts:2,logs:3}); assert.equal(queries.length,1); assert.ok(!queries[0].includes('delete'));
});
test('retention cleanup rolls back both categories on failure', async () => {
  const calls = [];
  const client = { query: async (sql) => { calls.push(sql); if (sql.startsWith('delete from activity_logs')) throw new Error('fixture failure'); return { rowCount:1 }; }, release() { calls.push('release'); } };
  await assert.rejects(() => purgeTechnicalRetention({ connect: async () => client }), /fixture failure/);
  assert.equal(calls.includes('commit'),false); assert.deepEqual(calls.slice(-2),['rollback','release']);
});
