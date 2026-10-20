import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { normalizeActivityLogAction } from '../../src/lib/activityLogContracts.js';

const projectRoot = path.resolve(import.meta.dirname, '../..');
const typesSource = fs.readFileSync(path.join(projectRoot, 'src/types.ts'), 'utf8');

function getActivityLogActionKeysFromType() {
  const match = typesSource.match(/export type ActivityLogActionKey =([\s\S]*?);/);
  return new Set([...match[1].matchAll(/'([^']+)'/g)].map((item) => item[1]));
}

function getActivityLogActionKeysFromLabels() {
  const match = typesSource.match(/export const ACTIVITY_LOG_ACTION_LABELS:[\s\S]*?= \{([\s\S]*?)\n\};/);
  return new Set([...match[1].matchAll(/^\s{2}([a-z_]+):/gm)].map((item) => item[1]));
}

function readJavaScriptFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name);
    return entry.isDirectory() ? readJavaScriptFiles(entryPath) : entry.name.endsWith('.js') ? [entryPath] : [];
  });
}

function getBackendActivityLogActionKeys() {
  return new Set(
    readJavaScriptFiles(path.join(projectRoot, 'server/api')).flatMap((filePath) => {
      const source = fs.readFileSync(filePath, 'utf8');
      return [...source.matchAll(/actionKey:\s*[^\n]+/g)].flatMap((entry) =>
        [...entry[0].matchAll(/'([^']+)'/g)].map((item) => item[1]).filter((key) => key.includes('_'))
      );
    })
  );
}

test('every backend activity action has a frontend key and French label', () => {
  const actionKeys = getActivityLogActionKeysFromType();
  const labelKeys = getActivityLogActionKeysFromLabels();
  const backendActionKeys = getBackendActivityLogActionKeys();

  assert.deepEqual([...backendActionKeys].filter((key) => !actionKeys.has(key)).sort(), []);
  assert.deepEqual([...backendActionKeys].filter((key) => !labelKeys.has(key)).sort(), []);
});

test('activity action normalizer preserves known keys and marks unknown keys explicitly', () => {
  const labels = Object.fromEntries([...getActivityLogActionKeysFromLabels()].map((key) => [key, key]));

  for (const key of [
    'follow_up_campaign_scheduled',
    'follow_up_campaign_disabled',
    'follow_up_campaign_sent_now',
    'follow_up_campaign_reminded_now',
    'follow_up_campaign_postponed',
    'follow_up_campaign_enabled',
    'follow_up_questionnaire_answered',
    'program_questionnaire_generated',
    'mail_job_retry_scheduled',
    'user_account_updated',
  ]) {
    assert.deepEqual(normalizeActivityLogAction(key, labels), { actionKey: key });
  }

  assert.deepEqual(normalizeActivityLogAction('future_action', labels), {
    actionKey: 'unknown',
    unknownActionKey: 'future_action',
  });
  assert.deepEqual(normalizeActivityLogAction(null, labels), { actionKey: 'unknown' });
});
