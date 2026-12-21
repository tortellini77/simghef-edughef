#!/usr/bin/env python3
"""Install boot persistence for an already confirmed guard; never restart Docker."""
import json
import os
from pathlib import Path
import subprocess
import sys
import time

NFT = '/usr/sbin/nft'
TABLE = 'simghef_ingress_guard'
BASE = Path('/var/lib/simghef-network-guard')
UNIT = Path('/etc/systemd/system/simghef-network-guard.service')
DROP = Path('/etc/systemd/system/docker.service.d/90-simghef-network-guard.conf')
HOME = BASE / 'persistence'


def run(*args):
    return subprocess.check_output(args, text=True)


def normalized(document):
    """Ignore only volatile kernel handles and packet/byte counters."""
    if isinstance(document, list):
        return [normalized(x) for x in document
                if not (isinstance(x, dict) and 'metainfo' in x)]
    if isinstance(document, dict):
        return {k: ({} if k == 'counter' else normalized(v))
                for k, v in document.items() if k not in ('handle', 'index')}
    return document



def rollback_content():
    return '''#!/bin/sh
set -eu
if [ "${1:-}" = --probe ]; then touch "''' + str(HOME / 'probe') + '''"; exit 0; fi
systemctl disable simghef-network-guard.service >/dev/null 2>&1 || true
rm -f /etc/systemd/system/simghef-network-guard.service /etc/systemd/system/docker.service.d/90-simghef-network-guard.conf
systemctl daemon-reload
# Preserve the previously confirmed runtime table and all Docker/app services.
touch "''' + str(HOME / 'rolled-back') + '''"
'''


def archive_partial(transaction):
    """Archive only the exact incomplete installation identified by diagnosis."""
    import stat
    if UNIT.exists() or UNIT.is_symlink() or DROP.exists() or DROP.is_symlink():
        raise RuntimeError('Existing systemd configuration; no automatic replacement')
    info = HOME.lstat()
    if not stat.S_ISDIR(info.st_mode) or info.st_uid != 0 or stat.S_IMODE(info.st_mode) != 0o700:
        raise RuntimeError('Unexpected persistence directory ownership/type/mode')
    if {p.name for p in HOME.iterdir()} != {'rollback.sh', 'probe', 'rolled-back'}:
        raise RuntimeError('Unknown persistence contents; nothing archived')
    for path in HOME.iterdir():
        info = path.lstat()
        if not stat.S_ISREG(info.st_mode) or info.st_uid != 0 or info.st_mode & 0o022:
            raise RuntimeError('Unsafe residual file; nothing archived')
    if (HOME / 'rollback.sh').read_text() != rollback_content():
        raise RuntimeError('Unknown rollback script; nothing archived')
    if (HOME / 'probe').stat().st_size or (HOME / 'rolled-back').stat().st_size:
        raise RuntimeError('Unexpected marker contents; nothing archived')
    if run('systemctl', 'list-timers', '--all', '--no-legend', '--no-pager',
           'simghef-guard-persist-*').strip():
        raise RuntimeError('Persistence timer still exists; nothing archived')
    for name in ('simghef-network-guard.service',
                 'simghef-guard-persist-' + transaction + '.service',
                 'simghef-guard-persist-' + transaction + '-probe.service'):
        state = run('systemctl', 'show', name, '-p', 'ActiveState', '--value').strip()
        if state not in ('inactive', 'failed'):
            raise RuntimeError('Persistence callback/service not quiescent')
    destination = BASE / ('persistence-archived-' + time.strftime('%Y%m%dT%H%M%SZ', time.gmtime()) + '-' + str(os.getpid()))
    if destination.exists():
        raise RuntimeError('Archive destination exists')
    HOME.rename(destination)
    print('Previous partial installation archived: ' + str(destination), flush=True)


def diagnose(transaction):
    """Read bounded metadata and literal snapshots; never execute stored code."""
    import ast
    import stat
    report = {"paths": {}, "transaction_confirmed": False}
    for path in (HOME, UNIT, DROP, HOME / 'load.py', HOME / 'rollback.sh',
                 HOME / 'probe', HOME / 'rolled-back'):
        try:
            info = path.lstat()
            report['paths'][str(path)] = {
                'exists': True, 'uid': info.st_uid, 'gid': info.st_gid,
                'mode': oct(stat.S_IMODE(info.st_mode)),
                'symlink': stat.S_ISLNK(info.st_mode)}
        except FileNotFoundError:
            report['paths'][str(path)] = {'exists': False}
    state = BASE / transaction / 'state'
    if state.is_file() and not state.is_symlink():
        report['transaction_confirmed'] = state.read_text().strip() == 'confirmed'
    for name in ('simghef-network-guard.service', 'docker.service'):
        report[name] = run('systemctl', 'show', name, '-p', 'LoadState',
                          '-p', 'ActiveState', '-p', 'SubState', '-p', 'UnitFileState',
                          '-p', 'Requires', '-p', 'After', '-p', 'Before',
                          '-p', 'DropInPaths', '-p', 'Result').splitlines()
    report['timers'] = run('systemctl', 'list-timers', '--all', '--no-pager',
                           'simghef-guard-persist-*').splitlines()
    tables = json.loads(run(NFT, '-j', 'list', 'tables'))['nftables']
    present = any(x.get('table', {}).get('family') == 'inet' and
                  x.get('table', {}).get('name') == TABLE for x in tables)
    report['runtime_guard_present'] = present
    loader = HOME / 'load.py'
    if loader.is_file() and not loader.is_symlink():
        try:
            constants = {}
            for node in ast.parse(loader.read_text()).body:
                if isinstance(node, ast.Assign) and len(node.targets) == 1:
                    target = node.targets[0]
                    if isinstance(target, ast.Name) and target.id in ('RULES', 'BASELINE'):
                        constants[target.id] = ast.literal_eval(node.value)
            report['loader_snapshot_present'] = set(constants) == {'RULES', 'BASELINE'}
            if present and 'BASELINE' in constants:
                actual = json.loads(run(NFT, '-j', 'list', 'table', 'inet', TABLE))['nftables']
                report['runtime_matches_saved_baseline'] = normalized(actual) == constants['BASELINE']
        except (SyntaxError, ValueError, TypeError):
            report['loader_snapshot_parseable'] = False
    print(json.dumps(report))


def main():
    if os.geteuid() != 0 or len(sys.argv) not in (2, 3):
        raise RuntimeError('Usage as administrator: network-guard-persist.py TRANSACTION')
    diagnostic = len(sys.argv) == 3 and sys.argv[1] == '--diagnose'
    resume = len(sys.argv) == 3 and sys.argv[1] == '--resume'
    if len(sys.argv) == 3 and not (diagnostic or resume):
        raise RuntimeError('Only --diagnose TRANSACTION is supported')
    transaction = sys.argv[-1]
    import re
    if not re.fullmatch(r'[0-9TZ-]{12,50}', transaction):
        raise RuntimeError('Invalid transaction')
    if diagnostic:
        diagnose(transaction)
        return
    folder = BASE / transaction
    if (folder / 'state').read_text().strip() != 'confirmed':
        raise RuntimeError('Runtime transaction not confirmed')
    # Refuse an existing installation rather than overwrite unrelated files.
    if UNIT.exists() or DROP.exists() or ((HOME.exists() or HOME.is_symlink()) and not resume):
        raise RuntimeError('Persistence paths already exist; inspect before changing')
    rules = run(NFT, '-s', 'list', 'table', 'inet', TABLE)
    baseline = json.loads(run(NFT, '-j', 'list', 'table', 'inet', TABLE))['nftables']
    # Check a replacement transaction without applying or resetting counters.
    subprocess.run([NFT, '--check', '--file', '-'], input=(
        'delete table inet ' + TABLE + '\n' + rules), text=True, check=True)
    run('systemctl', 'is-active', 'docker.service')
    os.umask(0o077)
    if resume:
        archive_partial(transaction)
    HOME.mkdir(mode=0o700)
    rollback = HOME / 'rollback.sh'
    rollback.write_text(rollback_content())
    timer = 'simghef-guard-persist-' + transaction
    # Exercise the callback and scheduler before any systemd configuration change.
    run('systemd-run', '--collect', '--unit=' + timer + '-probe', '--on-active=2s',
        '--timer-property=AccuracySec=1s', '/bin/sh', str(rollback), '--probe')
    for _ in range(16):
        if (HOME / 'probe').exists():
            break
        time.sleep(0.5)
    else:
        raise RuntimeError('Rollback scheduler probe failed; no unit installed')
    run('systemd-run', '--collect', '--unit=' + timer, '--on-active=300s',
        '--timer-property=AccuracySec=1s', '/bin/sh', str(rollback))
    run('systemctl', 'is-active', timer + '.timer')
    try:
        # Embedded immutable snapshot; no external config or production env read.
        loader = HOME / 'load.py'
        loader.write_text('''#!/usr/bin/env python3
import json, subprocess
NFT = '/usr/sbin/nft'
''' + 'RULES = ' + repr(rules) + '\nBASELINE = ' + repr(normalized(baseline)) + '\n' +
            __import__('inspect').getsource(normalized) + '''
tables = json.loads(subprocess.check_output([NFT, '-j', 'list', 'tables'], text=True))['nftables']
present = any(x.get('table', {}).get('family') == 'inet' and x.get('table', {}).get('name') == 'simghef_ingress_guard' for x in tables)
if present:
    actual = json.loads(subprocess.check_output([NFT, '-j', 'list', 'table', 'inet', 'simghef_ingress_guard'], text=True))['nftables']
    if normalized(actual) != BASELINE:
        raise SystemExit('Guard differs from approved snapshot; Docker start refused')
else:
    subprocess.run([NFT, '--check', '--file', '-'], input=RULES, text=True, check=True)
    subprocess.run([NFT, '--file', '-'], input=RULES, text=True, check=True)
''')
        UNIT.write_text('''[Unit]
Description=SIMGHEF approved ingress guard before Docker
After=nftables.service
Before=docker.service
StartLimitIntervalSec=60
StartLimitBurst=3
[Service]
Type=oneshot
ExecStart=/usr/bin/python3 /var/lib/simghef-network-guard/persistence/load.py
RemainAfterExit=yes
Restart=on-failure
RestartSec=5
[Install]
WantedBy=multi-user.target
''')
        DROP.parent.mkdir(exist_ok=True)
        DROP.write_text('''[Unit]
Requires=simghef-network-guard.service
After=simghef-network-guard.service
''')
        run('systemd-analyze', 'verify', str(UNIT))
        run('systemctl', 'daemon-reload')
        run('systemctl', 'enable', UNIT.name)
        # Existing equal table means this is a read-only/no-op loader execution.
        run('systemctl', 'start', UNIT.name)
        run('systemctl', 'is-active', UNIT.name)
        run('systemctl', 'is-enabled', UNIT.name)
        dependencies = run('systemctl', 'show', 'docker.service', '-p', 'Requires', '-p', 'After')
        if dependencies.count(UNIT.name) != 2:
            raise RuntimeError('Docker dependencies not installed')
        print('Validation locale réussie. Vérifier maintenant HTTPS des trois sites et refus TCP direct des trois ports.', flush=True)
        if input('Saisir CONSERVER après ces six contrôles (avant 300 s) : ') != 'CONSERVER':
            raise RuntimeError('Operator did not confirm')
        run('systemctl', 'is-active', timer + '.timer')
        run('systemctl', 'stop', timer + '.timer')
        subprocess.run(['systemctl', 'stop', timer + '.service'], check=False)
        if (HOME / 'rolled-back').exists() or not UNIT.exists() or not DROP.exists():
            raise RuntimeError('Rollback already ran; installation not retained')
        print('Persistance installée et validée sans reboot ; test de démarrage réel non effectué. Aucun service applicatif redémarré.')
    except BaseException:
        subprocess.run(['/bin/sh', str(rollback)], check=False)
        raise


if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        sys.exit('STOP: ' + str(error))
