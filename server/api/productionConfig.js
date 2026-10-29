const DEVELOPMENT_SECRET_VALUES = new Set(['simghef-dev-session-secret', 'formateur']);

function hasProductionSecret(value) {
  return typeof value === 'string' && value.trim().length >= 32 && !DEVELOPMENT_SECRET_VALUES.has(value.trim()) && !/remplacer|change.?me|example/i.test(value);
}

export function getProductionRuntimeConfigurationErrors(env = process.env) {
  if (env.NODE_ENV !== 'production') {
    return [];
  }

  const errors = [];
  if (!['true', 'false'].includes(env.MAIL_WORKER_ENABLED)) {
    errors.push('MAIL_WORKER_ENABLED doit être explicitement true ou false');
  }
  if (typeof env.DATABASE_URL !== 'string' || env.DATABASE_URL.trim().length === 0) {
    errors.push('DATABASE_URL manquant');
  }
  for (const name of ['SESSION_SECRET', 'FOLLOW_UP_QUESTIONNAIRE_SECRET', 'REGISTRATION_APPROVAL_SECRET']) {
    if (!hasProductionSecret(env[name])) {
      errors.push(`${name} absent, trop court ou valeur de développement`);
    }
  }
  if (!String(env.APP_PUBLIC_BASE_URL ?? '').trim().startsWith('https://')) {
    errors.push('APP_PUBLIC_BASE_URL doit utiliser HTTPS');
  }
  if (!String(env.CORS_ALLOWED_ORIGINS ?? env.APP_ALLOWED_ORIGINS ?? '').trim()) {
    errors.push('CORS_ALLOWED_ORIGINS manquant');
  }
  if (String(env.SESSION_COOKIE_SECURE ?? '').trim().toLowerCase() !== 'true') {
    errors.push('SESSION_COOKIE_SECURE doit être true');
  }
  if (
    typeof env.TRAINER_PASSWORD !== 'string' ||
    env.TRAINER_PASSWORD.trim().length === 0 ||
    env.TRAINER_PASSWORD === 'formateur'
  ) {
    errors.push('TRAINER_PASSWORD manquant ou valeur de développement');
  }
  return errors;
}
