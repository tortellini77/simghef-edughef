#!/usr/bin/env python3
"""Verify existing backup and operator-reviewed restore evidence, never data."""
import datetime
import gzip
import hashlib
import json
import pathlib
import re
import sys
import time

def verify(backup_name, expected, proof_name, now=None):
    now = time.time() if now is None else now
    backup = pathlib.Path(backup_name)
    if not re.fullmatch(r"[a-f0-9]{64}", expected):
        raise ValueError("Invalid backup digest")
    if not backup.is_file() or backup.stat().st_size == 0:
        raise ValueError("Backup missing or empty")
    age = now - backup.stat().st_mtime
    if age < 0 or age > 3600:
        raise ValueError("Backup must be less than one hour old")
    digest = hashlib.sha256()
    with backup.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    if digest.hexdigest() != expected:
        raise ValueError("Backup digest mismatch")
    tail = b""
    with gzip.open(backup, "rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            tail = (tail + chunk)[-4096:]
    if b"PostgreSQL database dump complete" not in tail:
        raise ValueError("SQL completion marker missing")
    proof = json.loads(pathlib.Path(proof_name).read_text())
    if proof.get("backup_sha256") != expected or proof.get("postgres_major") != 16:
        raise ValueError("Restore evidence does not match this backup/PostgreSQL")
    if proof.get("restoration") != "passed" or proof.get("logical_integrity") != "passed":
        raise ValueError("Successful restore and logical checks required")
    if proof.get("recovery_bundle_verified") is not True:
        raise ValueError("Previous images/configuration/document recovery bundle not verified")
    stamp = datetime.datetime.fromisoformat(proof["verified_at"])
    if stamp.tzinfo is None or not 0 <= now - stamp.timestamp() <= 3600:
        raise ValueError("Restore evidence must have a recent timezone-aware timestamp")
    return True

if __name__ == "__main__":
    try:
        if len(sys.argv) != 4:
            raise ValueError("Expected backup, digest and reviewed evidence paths")
        verify(*sys.argv[1:])
    except Exception:
        # Exception text from gzip/JSON may contain input content or filenames.
        print("Backup/recovery evidence rejected; no service stopped", file=sys.stderr)
        sys.exit(65)
    print("Recent backup integrity and matching operator-reviewed restore evidence verified")
