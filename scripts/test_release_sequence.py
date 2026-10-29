"""Exercise the release state machine using disposable local Docker/SQL doubles."""
import json
import os
import pathlib
import shutil
import subprocess
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent

class ReleaseSequence(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = pathlib.Path(self.temp.name)
        self.stage = self.root / ("a" * 40)
        self.stage.mkdir()
        (self.stage / "scripts").mkdir()
        (self.stage / "ops/docker").mkdir(parents=True)
        (self.root / "bin").mkdir()
        self.state = self.root / "state.json"
        self.state.write_text(json.dumps({"legacy": True, "api": True, "worker": "legacy", "smoke": False}))
        (self.root / "api.env").write_text("MAIL_WORKER_ENABLED=false\n")
        self.audit = self.root / "audit"
        self.env = {
            **os.environ, "PATH": str(self.root / "bin") + os.pathsep + os.environ["PATH"],
            "FIXTURE_ROOT": str(self.root), "RELEASE_ROOT": str(self.root),
            "SIMGHEF_API_ENV_FILE": str(self.root / "api.env"), "ALLOW_RELEASE_EXECUTION": "yes",
            "RELEASE_MAINTENANCE_APPROVED": "yes", "RELEASE_FUNCTIONAL_APPROVAL": "yes",
        }
        shutil.copy(ROOT / "scripts/release-multisite-remote.sh", self.stage / "remote.sh")
        (self.stage / "scripts/release-schema-check.sql").write_text("SELECT 1;\n")
        (self.stage / "scripts/verify-release-backup.py").write_text("""
import os,pathlib,sys
p=pathlib.Path(os.environ['FIXTURE_ROOT'])
with (p/'audit').open('a') as f:f.write('backup-gate\\n')
sys.exit(65 if os.environ.get('FAIL_BACKUP') else 0)
""")
        (self.stage / "scripts/inspect-release-workers.py").write_text("""
import os,pathlib,json,sys
p=pathlib.Path(os.environ['FIXTURE_ROOT'])
s=json.loads((p/'state.json').read_text())
with (p/'audit').open('a') as f:f.write('worker-check '+sys.argv[1]+'\\n')
if sys.argv[1]=='--require-disabled':sys.exit(65 if s['legacy'] or (s['api'] and s['worker']!='false') else 0)
if sys.argv[1]=='--require-single-enabled':sys.exit(0 if not s['legacy'] and s['api'] and s['worker']=='true' else 65)
""")
        (self.stage / "scripts/apply-release-migrations.sh").write_text("""
#!/bin/bash
echo migration >> "$FIXTURE_ROOT/audit"
test "${FAIL_MIGRATION:-}" != yes
""")
        docker = self.root / "bin/docker"
        docker.write_text("""#!/usr/bin/env python3
import os,sys,json,pathlib
p=pathlib.Path(os.environ['FIXTURE_ROOT']); a=sys.argv[1:]
s=json.loads((p/'state.json').read_text())
with (p/'audit').open('a') as f:f.write('docker '+' '.join(a)+'\\n')
def save(): (p/'state.json').write_text(json.dumps(s))
if a[0]=='inspect':
 if '{{.State.Running}}' in a:
  print(str(s['legacy' if a[-1]=='simghef-api' else 'api']).lower())
 elif '--format' in a: print('/fixture sha256:previous')
elif a[0]=='compose':
 if 'build' in a and os.environ.get('FAIL_BUILD'):sys.exit(42)
 if 'up' in a:
  if os.environ.get('FAIL_START'):sys.exit(43)
  s['api']=True;s['worker']=os.environ['MAIL_WORKER_ENABLED'];save()
elif a[0]=='run' and '-d' in a:s['smoke']=True;save()
elif a[0]=='rm':s['smoke']=False;save()
elif a[0]=='stop':
 if 'simghef-api' in a:s['legacy']=False
 if 'simghef-multisite-api' in a:s['api']=False
 save()
elif a[0]=='exec':
 if 'simghef-postgres' in a:
  if '-i' in a:sys.stdin.read()
  if '-c' in a:print(1 if os.environ.get('PROCESSING_JOBS') else 0)
 elif any(x.startswith('simghef-release-smoke-') for x in a):
  sys.exit(0 if s['smoke'] else 1)
 else:
  expected='true' if 'mailWorkerEnabled!==true' in a[-1] else 'false'
  sys.exit(0 if s['api'] and s['worker']==expected else 1)
""")
        docker.chmod(0o700)
        curl = self.root / "bin/curl"
        curl.write_text("#!/bin/sh\nexit 0\n")
        curl.chmod(0o700)

    def phase(self, phase, **changes):
        args = ["bash", str(self.stage / "remote.sh"), phase, str(self.stage)]
        if phase == "prepare":
            args += ["/fixture/backup.gz", "0" * 64, "/fixture/proof.json"]
        return subprocess.run(args, env={**self.env, **changes}, capture_output=True, text=True)

    def test_order_and_single_worker_activation(self):
        for phase in ["prepare", "activate", "accept"]:
            result = self.phase(phase)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            state = json.loads(self.state.read_text())
            if phase == "prepare":
                self.assertTrue(state["legacy"])
            elif phase == "activate":
                self.assertFalse(state["legacy"])
                self.assertEqual(state["worker"], "false")
            else:
                self.assertEqual(state["worker"], "true")
        audit = self.audit.read_text()
        self.assertLess(audit.index(" build"), audit.index("backup-gate"))
        self.assertLess(audit.index("backup-gate"), audit.index("docker stop"))
        self.assertLess(audit.index("docker stop"), audit.index("\nmigration\n"))
        self.assertLess(audit.index("\nmigration\n"), audit.index(" up "))
        self.assertNotIn("restore", audit)
        self.assertEqual((self.stage / "release-state").read_text().strip(), "accepted")

    def test_failed_build_or_backup_never_stops_services(self):
        for flag in ["FAIL_BUILD", "FAIL_BACKUP"]:
            with self.subTest(flag=flag):
                result = self.phase("prepare", **{flag: "yes"})
                self.assertNotEqual(result.returncode, 0)
                self.assertNotIn("docker stop", self.audit.read_text())
                self.assertTrue(json.loads(self.state.read_text())["legacy"])
                self.assertFalse(json.loads(self.state.read_text())["smoke"])

    def test_failed_migration_leaves_apis_stopped_without_restore(self):
        self.assertEqual(self.phase("prepare").returncode, 0)
        result = self.phase("activate", FAIL_MIGRATION="yes")
        self.assertNotEqual(result.returncode, 0)
        state = json.loads(self.state.read_text())
        self.assertFalse(state["api"])
        self.assertFalse(state["legacy"])
        audit = self.audit.read_text()
        self.assertNotIn(" up ", audit)
        self.assertIn("no automatic restore", result.stderr)

    def test_explicit_abort_after_stop_also_leaves_apis_stopped(self):
        self.assertEqual(self.phase("prepare").returncode, 0)
        result = self.phase("activate", PROCESSING_JOBS="yes")
        self.assertNotEqual(result.returncode, 0)
        state = json.loads(self.state.read_text())
        self.assertFalse(state["api"])
        self.assertFalse(state["legacy"])
        self.assertEqual((self.stage / "release-state").read_text().strip(), "failed-activate")
        self.assertNotIn("\nmigration\n", self.audit.read_text())

    def test_accept_requires_explicit_functional_approval(self):
        self.assertEqual(self.phase("prepare").returncode, 0)
        self.assertEqual(self.phase("activate").returncode, 0)
        result = self.phase("accept", RELEASE_FUNCTIONAL_APPROVAL="no")
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(json.loads(self.state.read_text())["worker"], "false")

if __name__ == "__main__":
    unittest.main()
