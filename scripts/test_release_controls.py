import datetime
import gzip
import hashlib
import importlib.util
import json
import os
import pathlib
import subprocess
import tempfile
import time
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("release_backup", ROOT / "scripts/verify-release-backup.py")
backup_module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(backup_module)

class BackupGates(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = pathlib.Path(self.temp.name)
        self.backup = self.root / "backup.sql.gz"
        self.backup.write_bytes(gzip.compress(b"-- synthetic fixture\n-- PostgreSQL database dump complete\n"))
        self.digest = hashlib.sha256(self.backup.read_bytes()).hexdigest()
        self.proof = self.root / "proof.json"
        self.evidence = {
            "backup_sha256": self.digest, "postgres_major": 16,
            "restoration": "passed", "logical_integrity": "passed",
            "recovery_bundle_verified": True,
            "verified_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        }
        self.proof.write_text(json.dumps(self.evidence))

    def verify(self):
        return backup_module.verify(str(self.backup), self.digest, str(self.proof))

    def test_valid_evidence_and_read_only_backup(self):
        original = self.backup.read_bytes()
        self.assertTrue(self.verify())
        self.assertEqual(original, self.backup.read_bytes())

    def test_old_backup_rejected(self):
        stamp = time.time() - 3601
        os.utime(self.backup, (stamp, stamp))
        with self.assertRaises(ValueError):
            self.verify()

    def test_digest_mismatch_rejected(self):
        self.digest = "0" * 64
        with self.assertRaises(ValueError):
            self.verify()

    def test_unrelated_or_unproved_restore_rejected(self):
        for field, value in [("backup_sha256", "0" * 64), ("restoration", "failed"),
                             ("logical_integrity", "unknown"), ("recovery_bundle_verified", False),
                             ("verified_at", "2020-01-01T00:00:00+00:00")]:
            with self.subTest(field=field):
                evidence = {**self.evidence, field: value}
                self.proof.write_text(json.dumps(evidence))
                with self.assertRaises(ValueError):
                    self.verify()

class WorkerGates(unittest.TestCase):
    def run_inventory(self, settings, mode):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            containers = {}
            for index, setting in enumerate(settings):
                name = "simghef-multisite-api" if index == 0 else "simghef-api"
                env = ["DATABASE_URL=postgresql://fixture:never-print@postgres:5432/simghef"]
                if setting is not None:
                    env.append("MAIL_WORKER_ENABLED=" + setting)
                containers[str(index)] = {"Name": "/" + name, "Config": {"Env": env, "Labels": {"org.simghef.mail-worker-control": "v1"} if setting is not None else {}}}
            (root / "containers.json").write_text(json.dumps(containers))
            docker = root / "docker"
            docker.write_text("""#!/usr/bin/env python3
import json, pathlib, sys
data=json.loads((pathlib.Path(__file__).parent/'containers.json').read_text())
if sys.argv[1]=='ps': print(' '.join(data))
elif sys.argv[1]=='inspect': print(json.dumps([data[sys.argv[2]]]))
else: sys.exit(99)
""")
            docker.chmod(0o700)
            return subprocess.run(["python3", str(ROOT / "scripts/inspect-release-workers.py"), mode],
                                  env={**os.environ, "PATH": directory + os.pathsep + os.environ["PATH"]},
                                  capture_output=True, text=True)

    def test_legacy_or_multiple_workers_blocked(self):
        for settings in [[None], ["true", "true"], ["false", None]]:
            result = self.run_inventory(settings, "--require-single-enabled")
            self.assertEqual(result.returncode, 65)
            self.assertNotIn("never-print", result.stdout + result.stderr)

    def test_single_new_worker_and_disabled_transition(self):
        self.assertEqual(self.run_inventory(["true"], "--require-single-enabled").returncode, 0)
        self.assertEqual(self.run_inventory(["false"], "--require-disabled").returncode, 0)
        self.assertEqual(self.run_inventory(["true"], "--require-disabled").returncode, 65)

class ExecutionGates(unittest.TestCase):
    def test_default_plan_never_calls_ssh_or_docker(self):
        with tempfile.TemporaryDirectory() as directory:
            for command in ["ssh", "scp", "docker"]:
                fake = pathlib.Path(directory) / command
                fake.write_text("#!/bin/sh\nexit 99\n")
                fake.chmod(0o700)
            result = subprocess.run(["bash", str(ROOT / "scripts/deploy-multisite-to-vm.sh")],
                                    env={**os.environ, "PATH": directory + os.pathsep + os.environ["PATH"]},
                                    capture_output=True, text=True)
            self.assertEqual(result.returncode, 0)
            self.assertIn("prepare:", result.stdout)

    def test_mutating_entrypoints_closed_without_explicit_authorization(self):
        for script, args in [("deploy-multisite-to-vm.sh", ["--prepare"]),
                             ("release-multisite-remote.sh", ["activate"]),
                             ("apply-release-migrations.sh", [])]:
            env = dict(os.environ)
            env.pop("ALLOW_RELEASE_EXECUTION", None)
            env.pop("ALLOW_RELEASE_MIGRATIONS", None)
            result = subprocess.run(["bash", str(ROOT / "scripts" / script), *args],
                                    env=env, capture_output=True, text=True)
            self.assertEqual(result.returncode, 64)

if __name__ == "__main__":
    unittest.main()
