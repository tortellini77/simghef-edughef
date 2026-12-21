import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
const root = path.dirname(fileURLToPath(import.meta.url));
test('Docker includes every relative runtime import and excludes dotenv and tests', () => {
  const dockerfile = fs.readFileSync(path.join(root, 'Dockerfile'), 'utf8');
  assert.ok(dockerfile.includes('COPY *.js ./'));
  assert.ok(dockerfile.includes('COPY routes ./routes'));
  assert.ok(dockerfile.includes('COPY fonts ./fonts'));
  for (const name of ['DejaVuSans.ttf.gz','unifont.ttf.gz','unifont_upper.ttf.gz','DejaVu-LICENSE.txt','Unifont-OFL.txt']) {
    assert.ok(fs.existsSync(path.join(root,'fonts',name)), 'missing packaged font or license: ' + name);
  }
  assert.ok(dockerfile.includes('npm ci --omit=dev'));
  const ignore = fs.readFileSync(path.join(root, '.dockerignore'), 'utf8');
  assert.ok(ignore.split('\n').includes('.env'));
  assert.ok(ignore.split('\n').includes('*.test.js'));
  const seen = new Set();
  function visit(file) {
    if (seen.has(file)) return;
    seen.add(file);
    assert.ok(fs.existsSync(file), 'missing runtime module: ' + path.relative(root, file));
    const source = fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const match of source.matchAll(/(?:from\s*|import\s*|import\(\s*)['"](\.[^'"]+)['"]/g)) {
      const target = path.resolve(path.dirname(file), match[1]);
      assert.ok(target.startsWith(root + path.sep), 'import escapes Docker context: ' + file + ' -> ' + match[1]);
      assert.ok(target.endsWith('.js'));
      assert.ok(path.dirname(target) === root || target.startsWith(path.join(root, 'routes') + path.sep));
      visit(target);
    }
  }
  visit(path.join(root, 'server.js'));
  assert.ok(seen.has(path.join(root, 'productionConfig.js')));
  assert.ok(seen.has(path.join(root, 'routeAuthorization.js')));
});
test('production API boots and serves health without a database or worker', { timeout: 15000 }, async () => {
  const child = spawn(process.execPath, ['server.js'], {
    cwd: root, env: {
      ...process.env, NODE_ENV: 'production', PORT: '0', MAIL_WORKER_ENABLED: 'false',
      DATABASE_URL: 'postgresql://test:test@127.0.0.1:1/simghef_test_no_connection',
      SESSION_SECRET: 'a'.repeat(40), FOLLOW_UP_QUESTIONNAIRE_SECRET: 'b'.repeat(40),
      REGISTRATION_APPROVAL_SECRET: 'c'.repeat(40), TRAINER_PASSWORD: 'test-only-unpublished-password',
      SESSION_COOKIE_SECURE: 'true', APP_PUBLIC_BASE_URL: 'https://test.invalid',
      CORS_ALLOWED_ORIGINS: 'https://test.invalid', SMTP_HOST: '', SMTP_FROM_EMAIL: '',
    }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stderr.resume(); // Never echo child logs or environment.
  try {
    const port = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('API startup timed out')), 8000);
      child.once('error', error => { clearTimeout(timer); reject(error); });
      child.once('exit', code => { clearTimeout(timer); reject(new Error('API exited before health: ' + code)); });
      let output = '';
      child.stdout.on('data', chunk => {
        output += chunk;
        const match = output.match(/listening on port (\d+)/);
        if (match) { clearTimeout(timer); resolve(Number(match[1])); }
      });
    });
    const response = await fetch('http://127.0.0.1:' + port + '/health');
    assert.equal(response.status, 200);
    const health = await response.json();
    assert.equal(health.ok, true);
    assert.equal(health.mailWorkerEnabled, false);
  } finally {
    const exited = new Promise(resolve => child.once('exit', resolve));
    if (child.exitCode === null) { child.kill('SIGTERM'); await exited; }
  }
});
