import os
import pathlib
import subprocess
import unittest

class BackupRestoreSafetyGate(unittest.TestCase):
    def test_rejects_non_backup_paths_before_docker_or_file_access(self):
        script = pathlib.Path(__file__).resolve().parent / 'verify-server-backup.sh'
        for value in ['/etc/shadow', '/srv/simghef/backups/../private.sql.gz', '/tmp/input.sql.gz']:
            with self.subTest(value=value):
                result = subprocess.run(['bash', str(script), value], capture_output=True, text=True)
                self.assertEqual(result.returncode, 64)
                self.assertIn('unexpected backup location', result.stdout)

    def test_complete_recovery_requires_explicit_gate_and_restricted_source(self):
        script = pathlib.Path(__file__).resolve().parent / 'verify-server-recovery.sh'
        env = {key: value for key, value in os.environ.items() if key != 'ALLOW_SERVER_RECOVERY_TEST'}
        closed = subprocess.run(['bash', str(script), '/etc/shadow'], env=env, capture_output=True, text=True)
        self.assertEqual(closed.returncode, 64)
        self.assertIn('gate closed', closed.stdout)
        for value in ['/etc/shadow', '/srv/simghef/backups/../private.sql.gz']:
            rejected = subprocess.run(['bash', str(script), value], env={**env, 'ALLOW_SERVER_RECOVERY_TEST':'yes'}, capture_output=True, text=True)
            self.assertEqual(rejected.returncode, 64)
            self.assertIn('unexpected backup location', rejected.stdout)
