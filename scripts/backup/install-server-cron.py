"""Install only the SIMGHEF backup job; preserve unrelated cron entries."""
from pathlib import Path
import datetime
import subprocess

old = subprocess.run(['crontab', '-l'], capture_output=True, text=True, check=True).stdout
backup = Path('/srv/simghef/backups') / ('crontab-before-periodic-'+datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')+'.txt')
backup.write_text(old)
backup.chmod(0o600)
lines = [line for line in old.splitlines() if not (
    line.startswith('# SIMGHEF: complete encrypted backup') or
    line.strip().startswith('0 2 * * * /srv/simghef/backup-postgres.sh') or
    ' /srv/simghef/backup-automation/periodic-server.sh' in line
)]
lines += ['# SIMGHEF: complete encrypted backup, isolated restore, server Europe/Paris time',
          '10 2 * * * /bin/bash /srv/simghef/backup-automation/periodic-server.sh >> /srv/simghef/backups/periodic/cron.log 2>&1']
subprocess.run(['crontab', '-'], input='\n'.join(lines)+'\n', text=True, check=True)
new = subprocess.run(['crontab', '-l'], capture_output=True, text=True, check=True).stdout
assert new.count(' /srv/simghef/backup-automation/periodic-server.sh') == 1
print('COMPLETE_BACKUP_SCHEDULED_DAILY_02_10')
