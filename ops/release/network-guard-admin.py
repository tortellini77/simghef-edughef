#!/usr/bin/env python3
"""Admin-only transactional guard for the three published SIMGHEF web ports."""
import json
import os
import pathlib
import re
import subprocess
import sys
import time

NFT = "/usr/sbin/nft"
TABLE = "simghef_ingress_guard"
ROOT = pathlib.Path("/var/lib/simghef-network-guard")
PORTS = {8081, 8082, 8083}
RULES = """table inet simghef_ingress_guard {
 chain docker_forward {
  type filter hook forward priority -10; policy accept;
  iifname "ens18" meta l4proto tcp ct status dnat ct original proto-dst { 8081, 8082, 8083 } ip saddr 192.168.0.3 counter accept
  iifname "ens18" meta l4proto tcp ct status dnat ct original proto-dst { 8081, 8082, 8083 } ct state established,related counter accept
  iifname "ens18" meta l4proto tcp ct status dnat ct original proto-dst { 8081, 8082, 8083 } counter drop
 }
 chain local_proxy_input {
  type filter hook input priority -10; policy accept;
  iifname "ens18" ip saddr 192.168.0.3 tcp dport { 8081, 8082, 8083 } counter accept
  iifname "ens18" meta l4proto tcp tcp dport { 8081, 8082, 8083 } ct state established,related counter accept
  iifname "ens18" meta l4proto tcp tcp dport { 8081, 8082, 8083 } counter drop
 }
}
"""

class PreflightRefusal(RuntimeError):
    """Refusal before any transaction, timer or network mutation."""


def run(*args, check=True):
    p = subprocess.run(args, capture_output=True, text=True)
    if check and p.returncode:
        raise RuntimeError("Command failed: " + args[0])  # Do not echo rule contents.
    return p

def write(path, content):
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w") as f:
        f.write(content)

def inspect():
    data = json.loads(run(NFT, "-j", "list", "ruleset").stdout)["nftables"]
    chains = [x["chain"] for x in data if "chain" in x]
    rules = [x["rule"] for x in data if "rule" in x]
    mappings = []
    for rule in rules:
        expressions = rule.get("expr", [])
        # iptables-nft can keep the xtables DNAT compatibility target opaque
        # in nft JSON. It is still DNAT, but not encoded as the native key.
        has_native_dnat = any("dnat" in x for x in expressions)
        has_xt_dnat = any(
            isinstance(x.get("xt"), dict)
            and x["xt"].get("type") == "target"
            and x["xt"].get("name") == "DNAT"
            for x in expressions
        )
        has_dnat = has_native_dnat or has_xt_dnat
        if not has_dnat:
            continue
        matched = set()
        for expr in expressions:
            m = expr.get("match", {})
            left = m.get("left", {}).get("payload", {}) if isinstance(m.get("left"), dict) else {}
            if m.get("op", "==") == "==" and left.get("protocol") == "tcp" and left.get("field") == "dport":
                right = m.get("right")
                values = right.get("set", []) if isinstance(right, dict) else [right]
                matched.update(x for x in values if isinstance(x, int) and x in PORTS)
        for port in matched:
            mappings.append({"family": rule["family"], "table": rule["table"],
                             "chain": rule["chain"], "published_port": port,
                             "encoding": "native-dnat" if has_native_dnat else "iptables-nft-xt-DNAT"})
    priorities = []
    for c in chains:
        if c.get("hook") == "prerouting" and c.get("type") == "nat":
            value = c.get("prio")
            if value == "dstnat":
                value = -100
            if not isinstance(value, int):
                raise RuntimeError("Unknown NAT priority; manual review required")
            priorities.append(value)
    if {x["published_port"] for x in mappings} != PORTS:
        raise RuntimeError("Cannot identify all three active Docker DNAT mappings")
    if not priorities:
        raise RuntimeError("Cannot identify active DNAT hooks")
    targets = {expr.get("jump", {}).get("target") for r in rules for expr in r.get("expr", [])}
    summary = {
        "dnat_mappings": mappings,
        "DOCKER_USER_chain_present": any(c["name"] == "DOCKER-USER" for c in chains),
        "DOCKER_USER_jump_present": "DOCKER-USER" in targets,
        "native_docker_tables_present": any(c.get("table") == "docker-bridges" for c in chains),
        "nat_prerouting_priorities": sorted(set(priorities)),
        "guard": "independent inet forward/input priority -10; original conntrack ports after DNAT; IPv4 and IPv6",
    }
    return summary, data

def diagnose():
    # Read only. No state directory, timers, or nft mutations.
    data = json.loads(run(NFT, "-j", "list", "ruleset").stdout)["nftables"]
    tables = [x["table"] for x in data if "table" in x]
    guard_present = any(t.get("family") == "inet" and t.get("name") == TABLE for t in tables)
    candidates = []
    for x in data:
        rule = x.get("rule", {})
        if not rule:
            continue
        encoded = json.dumps(rule.get("expr", []))
        if any(str(port) in encoded for port in PORTS) and (
            rule.get("table") in ("nat", "docker-bridges") or rule.get("chain") == "DOCKER"):
            candidates.append({k: rule.get(k) for k in ("family", "table", "chain", "expr")})
    save = run("/usr/sbin/iptables-save", "-t", "nat", check=False)
    docker_rules = []
    import shlex
    for line in save.stdout.splitlines():
        if not line.startswith("-A ") or "DNAT" not in line:
            continue
        tokens = shlex.split(line)
        if "--dport" not in tokens:
            continue
        port = tokens[tokens.index("--dport") + 1]
        if port not in {str(p) for p in PORTS}:
            continue
        row = {"chain": tokens[1], "port": port}
        for option in ("-p", "-j", "--to-destination"):
            if option in tokens:
                row[option] = tokens[tokens.index(option) + 1]
        docker_rules.append(row)
    timers = run("systemctl", "list-timers", "--all", "--no-pager", check=False)
    print(json.dumps({"guard_table_present": guard_present,
                      "nft_target_rules": candidates,
                      "iptables_nat_exit": save.returncode,
                      "iptables_target_rules": docker_rules,
                      "guard_timers_present": any("simghef-netguard-" in l for l in timers.stdout.splitlines())}))

def table_present():
    # A permissions/query failure must never masquerade as an absent table.
    data = json.loads(run(NFT, "-j", "list", "tables").stdout)["nftables"]
    return any(item.get("table", {}).get("family") == "inet"
               and item.get("table", {}).get("name") == TABLE for item in data)

def transaction(identifier):
    if not re.fullmatch(r"[0-9TZ-]{12,50}", identifier):
        raise RuntimeError("Invalid transaction identifier")
    return ROOT / identifier

def timer_active(unit):
    return run("systemctl", "is-active", "--quiet", unit + ".timer", check=False).returncode == 0

def apply(identifier):
    try:
        summary, data = inspect()
        if table_present():
            raise RuntimeError("Guard table already exists; refusing to replace it")
    except RuntimeError as error:
        raise PreflightRefusal(str(error)) from error
    print(json.dumps(summary), flush=True)
    ROOT.mkdir(mode=0o700, exist_ok=True)
    if ROOT.stat().st_uid != os.geteuid() or ROOT.stat().st_mode & 0o077:
        raise RuntimeError("Unsafe state directory")
    folder = transaction(identifier)
    folder.mkdir(mode=0o700)
    write(folder / "previous-rules.json", json.dumps({"nftables": data}))
    write(folder / "previous-rules.nft", run(NFT, "list", "ruleset").stdout)
    write(folder / "candidate.nft", RULES)
    run(NFT, "--check", "--file", str(folder / "candidate.nft"))
    rollback = folder / "rollback.sh"
    write(rollback, f"""#!/bin/sh
set -eu
if [ "${{1:-}}" = --probe ]; then
 printf 'verified\\n' > '{folder}/timer-probe.ok'
 exit 0
fi
if {NFT} list table inet {TABLE} >/dev/null 2>&1; then
 {NFT} delete table inet {TABLE}
fi
printf 'rolled-back\\n' > '{folder}/state'
""")
    unit = "simghef-netguard-" + identifier.lower()
    # Verify the scheduler and exact callback path before adding any network rule.
    run("systemd-run", "--quiet", "--collect", "--unit=" + unit + "-probe",
        "--on-active=2s", "--timer-property=AccuracySec=1s", "/bin/sh", str(rollback), "--probe")
    for _ in range(12):
        if (folder / "timer-probe.ok").exists():
            break
        time.sleep(0.5)
    else:
        raise RuntimeError("Rollback scheduler probe failed; no rule applied")
    run("systemd-run", "--quiet", "--collect", "--unit=" + unit,
        "--on-active=300s", "--timer-property=AccuracySec=1s", "/bin/sh", str(rollback))
    if not timer_active(unit):
        raise RuntimeError("Rollback timer not armed; no rule applied")
    write(folder / "unit", unit)
    try:
        run(NFT, "--file", str(folder / "candidate.nft"))
        write(folder / "state", "applied\n")
    except Exception:
        run("/bin/sh", str(rollback))
        raise
    print(json.dumps({"applied": True, "transaction": identifier,
                      "rollback_seconds": 300, "rollback_timer_verified": True}), flush=True)

def rollback(identifier):
    folder = transaction(identifier)
    if not (folder / "rollback.sh").is_file():
        raise RuntimeError("No transaction callback found")
    run("/bin/sh", str(folder / "rollback.sh"))
    print("ROLLBACK_COMPLETE")

def confirm(identifier):
    folder = transaction(identifier)
    unit = (folder / "unit").read_text().strip()
    if (folder / "state").read_text().strip() != "applied" or not timer_active(unit) or not table_present():
        raise RuntimeError("Rollback expired or state inconsistent; cannot confirm")
    rules = json.loads(run(NFT, "-j", "list", "table", "inet", TABLE).stdout)["nftables"]
    counters = []
    for item in rules:
        if "rule" in item:
            counters.extend(x["counter"]["packets"] for x in item["rule"].get("expr", []) if "counter" in x)
    if len(counters) != 6 or counters[0] + counters[3] < 3 or counters[2] + counters[5] < 3:
        raise RuntimeError("Expected NAS and denied-direct packets did not traverse this guard")
    # Only the controller calls confirm after external success and explicit acceptance.
    run("systemctl", "stop", unit + ".timer")
    # Wait for a potentially racing rollback callback before declaring success.
    run("systemctl", "stop", unit + ".service", check=False)
    if not table_present():
        raise RuntimeError("Rollback raced with confirmation; guard not retained")
    (folder / "state").write_text("confirmed\n")
    print(json.dumps({"confirmed": True, "NAS_and_denied_direct_counters_verified": True,
                      "persistence": "runtime only; no boot service modified"}))

def main():
    if os.geteuid() != 0:
        raise RuntimeError("Administrator required; this script never elevates itself")
    if len(sys.argv) == 2 and sys.argv[1] == "diagnose":
        diagnose()
    elif len(sys.argv) == 2 and sys.argv[1] == "inspect":
        print(json.dumps(inspect()[0]))
    elif len(sys.argv) == 3 and sys.argv[1] in ("apply", "confirm", "rollback"):
        {"apply": apply, "confirm": confirm, "rollback": rollback}[sys.argv[1]](sys.argv[2])
    else:
        raise RuntimeError("Usage: diagnose | inspect | apply ID | confirm ID | rollback ID")

if __name__ == "__main__":
    os.umask(0o077)
    try:
        main()
    except PreflightRefusal as error:
        print("STOP (preflight; no rule or timer created): " + str(error), file=sys.stderr)
        sys.exit(65)
    except Exception as error:
        print("STOP: " + str(error), file=sys.stderr)
        sys.exit(1)
