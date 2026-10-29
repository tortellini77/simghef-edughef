import { getProductionRuntimeConfigurationErrors } from './productionConfig.js';
const errors = getProductionRuntimeConfigurationErrors({ ...process.env, NODE_ENV: 'production' });
if (process.env.NODE_ENV !== 'production') errors.unshift('NODE_ENV doit être production');
if (errors.length) {
  console.error(errors.join('\n')); // Variable names only, never values.
  process.exitCode = 1;
} else {
  console.log('Production configuration valid; mail worker ' + process.env.MAIL_WORKER_ENABLED);
}
