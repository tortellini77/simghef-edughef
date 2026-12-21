#!/usr/bin/env python3
"""Admin-run passive observer: only synthetic requests containing a supplied nonce."""
import hashlib
import ipaddress
import json
import re
import socket
import struct
import sys
import time
from urllib.parse import parse_qs, urlsplit

nonce = sys.argv[1] if len(sys.argv) == 2 else ""
if not re.fullmatch(r"[a-zA-Z0-9-]{12,80}", nonce):
    sys.exit("Usage: sudo python3 observe-synology-headers.py <nonce-12-to-80-chars>")
try:
    capture = socket.socket(socket.AF_PACKET, socket.SOCK_RAW, socket.htons(0x0800))
    capture.bind(("ens18", 0))
    capture.settimeout(1)
except PermissionError:
    sys.exit("Administrator CAP_NET_RAW required; no automatic elevation attempted")
print(json.dumps({"capture_ready": True, "nonce": nonce}), flush=True)
records = {}
deadline = time.monotonic() + 30
while time.monotonic() < deadline:
    try:
        packet = capture.recv(65535)
    except socket.timeout:
        continue
    if len(packet) < 54 or packet[12:14] != b"\x08\x00":
        continue
    ip = packet[14:]
    ihl = (ip[0] & 15) * 4
    if ip[9] != 6 or socket.inet_ntoa(ip[12:16]) != "192.168.0.3" or socket.inet_ntoa(ip[16:20]) != "192.168.0.136":
        continue
    tcp = ip[ihl:]
    if len(tcp) < 20:
        continue
    port = struct.unpack("!H", tcp[2:4])[0]
    if port not in (8081, 8082, 8083):
        continue
    body = tcp[(tcp[12] >> 4) * 4:]
    # Never print or save raw packets, cookies, authorization, or unrelated traffic.
    if not body.startswith((b"GET ", b"HEAD ")) or b"\r\n\r\n" not in body:
        continue
    lines = body.split(b"\r\n\r\n", 1)[0].decode("iso-8859-1").split("\r\n")
    try:
        query = parse_qs(urlsplit(lines[0].split(" ")[1]).query)
    except (ValueError, IndexError):
        continue
    if query.get("ops_nonce") != [nonce]:
        continue
    case = query.get("case", [""])[0]
    if case not in ("normal", "spoof", "duplicate"):
        continue
    headers = {}
    for line in lines[1:]:
        if ":" in line:
            name, value = line.split(":", 1)
            name = name.lower()
            if name in ("host", "x-forwarded-host", "x-forwarded-proto", "x-forwarded-for"):
                headers.setdefault(name, []).append(value.strip())
    xff = headers.get("x-forwarded-for", [])
    single = len(xff) == 1 and "," not in xff[0]
    valid_ip = False
    if single:
        try:
            ipaddress.ip_address(xff[0])
            valid_ip = True
        except ValueError:
            pass
    row = {
        "port": port, "case": case,
        "Host": headers.get("host", []),
        "X-Forwarded-Host": headers.get("x-forwarded-host", []),
        "X-Forwarded-Proto": headers.get("x-forwarded-proto", []),
        "header_counts": {k: len(v) for k, v in headers.items()},
        "xff_single_valid_ip": single and valid_ip,
        "xff_contains_spoof_marker": any("203.0.113.8" in v or "198.51.100.9" in v for v in xff),
        "xff_fingerprint": hashlib.sha256(xff[0].encode()).hexdigest() if single else None,
    }
    records[(port, case)] = row
    if len(records) == 9:
        break
capture.close()
for key in sorted(records):
    print(json.dumps(records[key]))
print(json.dumps({"observed_cases": len(records), "expected_cases": 9,
                  "complete": len(records) == 9,
                  "note": "Compare three cases per port: same true-client fingerprint, no duplicates, correct public host and https"}))
