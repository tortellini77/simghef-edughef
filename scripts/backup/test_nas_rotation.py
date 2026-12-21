"""Exercise real rotation and reject unsafe transfers; no network or real backups."""
import datetime as dt
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import tarfile
import tempfile
import unittest

SCRIPT = Path(__file__).with_name('nas-pull.sh')

class NasRotation(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix='simghef-backup-test-')
        self.addCleanup(self.tmp.cleanup)
        self.base = Path(self.tmp.name)
        self.root = self.base / 'shared folder/periodic'
        self.control = self.base / 'shared folder/.automation'
        self.control.mkdir(parents=True)
        self.bin = self.base / 'bin'
        self.bin.mkdir()
        (self.bin / 'ssh').write_text('#!/bin/sh\ncat "$TEST_TRANSFER"\n')
        (self.bin / 'ssh').chmod(0o700)
        text = SCRIPT.read_text().replace(
            '/volume1/DOCUMENTS DE TRAVAIL/Simghef-backup', str(self.base / 'shared folder')
        ).replace('/tmp/simghef-nas-backup.lock', str(self.base / 'lock'))
        self.script = self.base / 'pull.sh'
        self.script.write_text(text)
        self.archive = self.base / 'transfer.tar'

    def transfer(self, *, corrupt=False, stale=False, symlink=False):
        now = dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=2 if stale else 0)
        files = {'recovery.tar.cms': b'synthetic encrypted bytes', 'manifest.json': json.dumps({
            'snapshot_id': now.strftime('%Y%m%dT%H%M%SZ')
        }, indent=2).encode()}
        files['SHA256SUMS'] = ''.join(f'{hashlib.sha256(v).hexdigest()}  {k}\n' for k,v in files.items()).encode()
        if corrupt:
            files['recovery.tar.cms'] += b'corruption'
        with tarfile.open(self.archive, 'w') as tar:
            for name, value in files.items():
                info = tarfile.TarInfo(name)
                info.size = len(value)
                if symlink and name == 'recovery.tar.cms':
                    info.type = tarfile.SYMTYPE
                    info.linkname = '/etc/passwd'
                    info.size = 0
                    tar.addfile(info)
                else:
                    tar.addfile(info, io.BytesIO(value))

    def run_copy(self):
        env = dict(os.environ, PATH=str(self.bin)+':'+os.environ['PATH'], TEST_TRANSFER=str(self.archive))
        return subprocess.run(['bash', str(self.script)], env=env, capture_output=True, text=True)

    def test_rotation_keeps_seven_days_four_weeks_and_quarantines(self):
        self.transfer()
        manual = self.base / 'shared folder/manual-recovery.cms'
        manual.write_text('manual version must survive')
        today = dt.datetime.now(dt.timezone.utc).date()
        for i in range(1, 11):
            p = self.root / 'daily' / (today-dt.timedelta(days=i)).strftime('%Y%m%d')
            p.mkdir(parents=True)
            (p/'recovery.tar.cms').write_text('historical')
            os.utime(p, (1, 1))
        for i in range(1, 7):
            year, week, _ = (today-dt.timedelta(weeks=i)).isocalendar()
            (self.root/'weekly'/f'{year}-W{week:02}').mkdir(parents=True)
        result = self.run_copy()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(len(list((self.root/'daily').iterdir())), 7)
        self.assertEqual(len(list((self.root/'weekly').iterdir())), 4)
        self.assertTrue(manual.exists())
        quarantined = list((self.root/'quarantine').iterdir())
        self.assertEqual(len(quarantined), 7)
        self.assertTrue(all(dt.datetime.now().timestamp()-p.stat().st_mtime < 20 for p in quarantined))
        self.assertTrue((self.root/'last-success.txt').exists())

    def test_corrupt_archive_never_publishes_or_rotates(self):
        self.transfer(corrupt=True)
        self.assertNotEqual(self.run_copy().returncode, 0)
        self.assertFalse((self.root/'last-success.txt').exists())
        self.assertEqual(list((self.root/'daily').iterdir()), [])

    def test_symlink_archive_is_rejected(self):
        self.transfer(symlink=True)
        self.assertNotEqual(self.run_copy().returncode, 0)
        self.assertFalse((self.root/'last-success.txt').exists())

    def test_old_snapshot_is_not_reported_as_today(self):
        self.transfer(stale=True)
        self.assertNotEqual(self.run_copy().returncode, 0)
        self.assertFalse((self.root/'last-success.txt').exists())

if __name__ == '__main__':
    unittest.main()
