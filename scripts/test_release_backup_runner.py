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
