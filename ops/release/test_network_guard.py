import contextlib
import importlib.util
import io
import json
import copy
import hashlib
import os
import sys
import pathlib
import subprocess
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('guard', pathlib.Path(__file__).with_name('network-guard-admin.py'))
guard = importlib.util.module_from_spec(spec)
spec.loader.exec_module(guard)

class GuardTests(unittest.TestCase):
    def setUp(self):
        self.data = [
            {'chain': {'family': 'ip', 'table': 'nat', 'name': 'PREROUTING', 'type': 'nat', 'hook': 'prerouting', 'prio': -100}},
            {'chain': {'family': 'ip', 'table': 'filter', 'name': 'DOCKER-USER'}},
            {'rule': {'family': 'ip', 'table': 'filter', 'chain': 'FORWARD', 'expr': [{'jump': {'target': 'DOCKER-USER'}}]}}
        ]
        for port in (8081, 8082, 8083):
            self.data.append({'rule': {'family': 'ip', 'table': 'nat', 'chain': 'DOCKER', 'expr': [
                {'match': {'left': {'payload': {'protocol': 'tcp', 'field': 'dport'}}, 'right': port}},
                {'dnat': {'addr': '172.19.0.3', 'port': 80}}]}})

    def inspect(self, data):
        with patch.object(guard, 'run', return_value=subprocess.CompletedProcess([], 0, json.dumps({'nftables': data}), '')):
            return guard.inspect()[0]

    def test_identifies_actual_mappings_and_user_jump(self):
        result = self.inspect(self.data)
        self.assertEqual(len(result['dnat_mappings']), 3)
        self.assertTrue(result['DOCKER_USER_jump_present'])

    def test_missing_mapping_or_unknown_priority_refused(self):
        for data in [self.data[:-1], [{'chain': {'type': 'nat', 'hook': 'prerouting', 'prio': 'unknown'}}] + self.data]:
            with self.assertRaises(RuntimeError):
                self.inspect(data)

    def test_rollback_is_probed_and_armed_before_rule_application(self):
        with tempfile.TemporaryDirectory() as directory:
            events = []
            root = pathlib.Path(directory)
            identifier = '20261101T220000Z-123'
            def fake(*args, **_kwargs):
                events.append(args)
                if args[0] == 'systemd-run' and args[-1] == '--probe':
                    (root / identifier / 'timer-probe.ok').write_text('verified')
                return subprocess.CompletedProcess(args, 0, 'table inet previous {}', '')
            with patch.object(guard, 'ROOT', root), patch.object(guard, 'inspect', return_value=({}, self.data)), patch.object(guard, 'table_present', return_value=False), patch.object(guard, 'run', side_effect=fake), patch.object(guard, 'timer_active', return_value=True), contextlib.redirect_stdout(io.StringIO()):
                guard.apply(identifier)
            applied = next(i for i, a in enumerate(events) if a[:2] == (guard.NFT, '--file'))
            probe = next(i for i, a in enumerate(events) if a[0] == 'systemd-run' and a[-1] == '--probe')
            armed = next(i for i, a in enumerate(events) if a[0] == 'systemd-run' and '--on-active=300s' in a)
            self.assertLess(probe, armed)
            self.assertLess(armed, applied)
            rollback = (root / identifier / 'rollback.sh').read_text()
            self.assertIn('delete table inet simghef_ingress_guard', rollback)
            self.assertNotIn('flush ruleset', rollback)
            self.assertEqual(subprocess.run(['/bin/sh', '-n'], input=rollback, text=True).returncode, 0)

    def test_scope_preserves_ssh_internal_network_and_established_flows(self):
        self.assertIn('hook forward priority -10', guard.RULES)
        self.assertIn('hook input priority -10', guard.RULES)
        self.assertIn('iifname "ens18"', guard.RULES)
        self.assertIn('ct original proto-dst', guard.RULES)
        self.assertIn('ct status dnat', guard.RULES)
        self.assertIn('ct state established,related', guard.RULES)
        self.assertNotIn('22', guard.RULES)
        self.assertIn('table inet', guard.RULES)

    def test_actual_iptables_nft_opaque_DNAT_representation(self):
        data = copy.deepcopy(self.data)
        for item in data:
            rule = item.get('rule', {})
            if rule.get('chain') == 'DOCKER':
                rule['expr'] = [
                    {'match': {'op': '!=', 'left': {'meta': {'key': 'iifname'}}, 'right': 'br-68dadaa8b95e'}},
                    {'match': {'op': '==', **rule['expr'][0]['match']}},
                    {'counter': {'packets': 100, 'bytes': 1000}},
                    {'xt': {'type': 'target', 'name': 'DNAT'}}]
        result = self.inspect(data)
        self.assertEqual({m['published_port'] for m in result['dnat_mappings']}, {8081, 8082, 8083})
        self.assertTrue(all(m['encoding'] == 'iptables-nft-xt-DNAT' for m in result['dnat_mappings']))

    def test_other_xt_target_or_match_is_not_DNAT(self):
        for target in [{'type': 'target', 'name': 'MASQUERADE'}, {'type': 'match', 'name': 'DNAT'}]:
            data = copy.deepcopy(self.data)
            data[-1]['rule']['expr'][-1] = {'xt': target}
            with self.assertRaises(RuntimeError):
                self.inspect(data)

    def test_negated_port_cannot_satisfy_detection(self):
        data = copy.deepcopy(self.data)
        data[-1]['rule']['expr'][0]['match']['op'] = '!='
        with self.assertRaises(RuntimeError):
            self.inspect(data)

    def test_detection_failure_precedes_any_timer_or_rule(self):
        with patch.object(guard, 'inspect', side_effect=RuntimeError('missing mapping')), patch.object(guard, 'run') as calls:
            with self.assertRaises(guard.PreflightRefusal):
                guard.apply('20261101T220000Z-123')
            calls.assert_not_called()

    def test_table_query_failure_is_not_reported_as_absence(self):
        with patch.object(guard, 'run', side_effect=RuntimeError('read denied')):
            with self.assertRaises(RuntimeError):
                guard.table_present()

    def test_controller_preflight_refusal_does_not_request_rollback(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            helper = pathlib.Path(__file__).with_name('network-guard-admin.py')
            digest = hashlib.sha256(helper.read_bytes()).hexdigest()
            common = '#!' + sys.executable + '\n'
            (root / 'scp').write_text(common + 'import sys;sys.exit(0)\n')
            (root / 'curl').write_text(common + '''import sys,json
print("200" if "--write-out" in sys.argv else json.dumps({"ok":True,"service":"simghef-api"}))
''')
            (root / 'ssh').write_text(common + """import sys,os,json
args=' '.join(sys.argv[1:])
with open(os.environ['FAKE_SSH_LOG'],'a') as f:f.write(json.dumps(args)+'\\n')
if 'sha256sum' in args: print(os.environ['FAKE_DIGEST']+'  helper')
elif ' apply ' in args: sys.exit(65)
""")
            for name in ['scp', 'curl', 'ssh']:
                (root / name).chmod(0o700)
            env = {**os.environ, 'PATH': str(root)+os.pathsep+os.environ['PATH'],
                   'FAKE_DIGEST': digest, 'FAKE_SSH_LOG': str(root/'calls')}
            script = pathlib.Path(__file__).with_name('network-guard.sh')
            result = subprocess.run(['/bin/bash', str(script), '--apply'], env=env, capture_output=True, text=True)
            self.assertEqual(result.returncode, 65, result.stderr)
            self.assertIn('no rollback requested', result.stderr)
            self.assertNotIn(' rollback ', (root/'calls').read_text())
            self.assertNotIn('Not confirmed', result.stderr)

    def test_default_plan_is_offline(self):
        result = subprocess.run(['/bin/bash', str(pathlib.Path(__file__).with_name('network-guard.sh'))], capture_output=True, text=True)
        self.assertEqual(result.returncode, 0)
        self.assertIn('No action', result.stdout)

if __name__ == '__main__':
    unittest.main()
