import { spawnSync } from 'node:child_process';

const checks = [
  { label: 'frontend', config: 'tsconfig.app.json' },
  { label: 'vite', config: 'tsconfig.node.json' },
];

let totalDiagnostics = 0;
let hasFailures = false;

for (const check of checks) {
  const result = spawnSync(
    process.execPath,
    ['node_modules/typescript/bin/tsc', '-p', check.config, '--noEmit', '--pretty', 'false'],
    { encoding: 'utf8' }
  );
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  const diagnosticCount = (output.match(/error TS\d+:/g) ?? []).length;

  totalDiagnostics += diagnosticCount;
  hasFailures ||= result.status !== 0;

  console.log(`\n[${check.label}] ${check.config}: ${diagnosticCount} diagnostic(s), exit ${result.status ?? 'signal'}`);
  if (output) {
    process.stdout.write(output);
  }
}

console.log(`\nTypeScript debt report: ${totalDiagnostics} diagnostic(s) across ${checks.length} checked project(s).`);
console.log('This report intentionally exits non-zero while diagnostics exist; it is not a passing substitute for typecheck:full.');

if (hasFailures) {
  process.exitCode = 1;
}
