import { spawn } from 'node:child_process';
const fixture = spawn(process.execPath, ['scripts/testing/audit-integration.mjs'], { env: { ...process.env, AUDIT_KEEP_API: 'yes' }, stdio: ['ignore','pipe','pipe'] });
fixture.stderr.resume();
let tests;
try {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Local fixture did not become ready')), 45000);
    fixture.once('exit', (code) => { clearTimeout(timer); reject(new Error('Local fixture exited: ' + code)); });
    fixture.stdout.on('data', (chunk) => { if (chunk.toString().includes('Fixture API ready')) { clearTimeout(timer); resolve(); } });
  });
  tests = spawn(process.execPath, ['node_modules/@playwright/test/cli.js','test'], { stdio: 'inherit' });
  process.exitCode = await new Promise((resolve) => tests.once('exit', (code) => resolve(code ?? 1)));
} finally {
  if (tests && tests.exitCode === null) tests.kill('SIGTERM');
  if (fixture.exitCode === null) { const done = new Promise((resolve) => fixture.once('exit', resolve)); fixture.kill('SIGTERM'); await done; }
}
