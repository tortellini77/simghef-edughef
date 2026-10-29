import assert from 'node:assert/strict';
import test from 'node:test';
import { getProductionRuntimeConfigurationErrors } from './productionConfig.js';

const productionEnv = {
  NODE_ENV: 'production',
  MAIL_WORKER_ENABLED: 'false',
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

test('production refuses ambiguous workers and placeholder secrets', () => {
  for (const value of [undefined, '', 'yes', 'TRUE']) {
    assert.match(getProductionRuntimeConfigurationErrors({ ...productionEnv, MAIL_WORKER_ENABLED: value }).join('\n'), /MAIL_WORKER_ENABLED/);
  }
  assert.deepEqual(getProductionRuntimeConfigurationErrors({ ...productionEnv, MAIL_WORKER_ENABLED: 'true' }), []);
  assert.match(getProductionRuntimeConfigurationErrors({ ...productionEnv, SESSION_SECRET: 'remplacer_par_un_secret_aleatoire_d_au_moins_32_caracteres' }).join('\n'), /SESSION_SECRET/);
});
