import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const checks = [
  { label: 'frontend', config: 'tsconfig.app.json' },
  { label: 'vite', config: 'tsconfig.node.json' },
];

let totalDiagnostics = 0;
let hasFailures = false;
let completedNormally = true;
const diagnosticFingerprints = [];

for (const check of checks) {
  const result = spawnSync(
    process.execPath,
    ['node_modules/typescript/bin/tsc', '-p', check.config, '--noEmit', '--pretty', 'false'],
    { encoding: 'utf8' }
  );
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  const diagnostics = output
    .split(/\r?\n/u)
    .filter((line) => /\([0-9]+,[0-9]+\): error TS\d+:/u.test(line))
    .map((line) => line.replaceAll(process.cwd(), '<project-root>'));
  const diagnosticCount = diagnostics.length;

  totalDiagnostics += diagnosticCount;
  hasFailures ||= result.status !== 0;
  completedNormally &&= result.error === undefined && result.status !== null;
  diagnosticFingerprints.push(...diagnostics.map((diagnostic) => `${check.config}:${diagnostic}`));

  console.log(`\n[${check.label}] ${check.config}: ${diagnosticCount} diagnostic(s), exit ${result.status ?? 'signal'}`);
  if (output) {
    process.stdout.write(output);
  }
}

const diagnosticFingerprint = createHash('sha256')
  .update(diagnosticFingerprints.sort().join('\n'))
  .digest('hex');

console.log(`\nTypeScript debt report: ${totalDiagnostics} diagnostic(s) across ${checks.length} checked project(s).`);
console.log(`TypeScript debt fingerprint: ${diagnosticFingerprint}`);
console.log(`TypeScript report execution: ${completedNormally ? 'complete' : 'incomplete'}`);
console.log('This report intentionally exits non-zero while diagnostics exist; it is not a passing substitute for typecheck:full.');

if (hasFailures) {
  process.exitCode = 1;
}
