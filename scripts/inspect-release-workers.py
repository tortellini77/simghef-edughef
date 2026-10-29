#!/usr/bin/env python3
"""Read-only Docker worker inventory. Never print environment values or DSNs."""
import json
import subprocess
import sys
from urllib.parse import urlparse

def docker(*args):
    return subprocess.check_output(["docker", *args], text=True)

rows = []
for ident in docker("ps", "-q").split():
    container = json.loads(docker("inspect", ident))[0]
    env = dict(item.split("=", 1) for item in container["Config"].get("Env", []) if "=" in item)
    try:
        database = urlparse(env.get("DATABASE_URL", ""))
        # Conservatively include any same-named DB, even through an IP/other alias.
        target = database.path.rstrip("/") == "/simghef" or env.get("PGDATABASE") == "simghef"
    except ValueError:
        target = False
    if not target:
        continue
    capability = (container["Config"].get("Labels") or {}).get("org.simghef.mail-worker-control") == "v1"
    setting = env.get("MAIL_WORKER_ENABLED")
    state = setting if capability and setting in ("true", "false") else "legacy-or-unknown"
    rows.append({"container": container["Name"].lstrip("/"), "worker": state})
print(json.dumps(rows))
mode = sys.argv[1] if len(sys.argv) > 1 else "--inventory"
if mode == "--require-disabled":
    sys.exit(0 if all(row["worker"] == "false" for row in rows) else 65)
if mode == "--require-single-enabled":
    sys.exit(0 if len(rows) == 1 and rows[0] == {
        "container": "simghef-multisite-api", "worker": "true"
    } else 65)
if mode != "--inventory":
    sys.exit(64)
