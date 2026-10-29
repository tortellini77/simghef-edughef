export function isMailWorkerEnabled(env = process.env) {
  if (env.MAIL_WORKER_ENABLED !== undefined) return env.MAIL_WORKER_ENABLED === 'true';
  return env.NODE_ENV !== 'production';
}
