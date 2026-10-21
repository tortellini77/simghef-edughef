import assert from 'node:assert/strict';
import test from 'node:test';
import { getProductionRuntimeConfigurationErrors } from './productionConfig.js';

const productionEnv = {
  NODE_ENV: 'production',
  DATABASE_URL: 'postgresql://example.test/application',
  SESSION_SECRET: 'a'.repeat(32),
  FOLLOW_UP_QUESTIONNAIRE_SECRET: 'b'.repeat(32),
  REGISTRATION_APPROVAL_SECRET: 'c'.repeat(32),
  APP_PUBLIC_BASE_URL: 'https://formation.example.test',
  CORS_ALLOWED_ORIGINS: 'https://formation.example.test',
  SESSION_COOKIE_SECURE: 'true',
  TRAINER_PASSWORD: 'not-a-development-password',
};

test('production runtime configuration rejects missing defaults and permits explicit hardened values', () => {
  assert.deepEqual(getProductionRuntimeConfigurationErrors(productionEnv), []);
  const errors = getProductionRuntimeConfigurationErrors({ ...productionEnv, SESSION_SECRET: 'simghef-dev-session-secret', SESSION_COOKIE_SECURE: 'false' });
  assert.match(errors.join('\n'), /SESSION_SECRET/);
  assert.match(errors.join('\n'), /SESSION_COOKIE_SECURE/);
  assert.deepEqual(getProductionRuntimeConfigurationErrors({ NODE_ENV: 'test' }), []);
});
