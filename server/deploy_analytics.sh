#!/usr/bin/env bash
set -euo pipefail
umask 077
if [ "$(id -u)" != 0 ]; then echo 'Run as root.' >&2; exit 1; fi
source_ref="${1:-main}"
if [[ ! "${PARK_ANALYTICS_READ_TOKEN:-}" =~ ^[a-zA-Z0-9_-]{40,128}$ ]]; then echo 'Missing private analytics key. No changes made.' >&2; exit 1; fi
if [[ ! "$source_ref" =~ ^[a-zA-Z0-9._/-]+$ ]]; then echo 'Invalid version.' >&2; exit 1; fi
code=/opt/fizikl-santa/santa_bot.py
database=/var/lib/fizikl-santa/santa.sqlite3
if [ ! -f "$code" ] || [ ! -f "$database" ]; then
 echo 'Expected Santa code or database was not found. No changes made.' >&2; exit 1
fi
release_dir=$(mktemp -d /tmp/fizikl-analytics.XXXXXX)
trap 'rm -f "$release_dir/santa_bot.py"; rmdir "$release_dir"' EXIT
curl --fail --silent --show-error --location --max-time 45 "https://raw.githubusercontent.com/ykudryavtseva/fizikl-winter-park/$source_ref/server/santa_bot.py" -o "$release_dir/santa_bot.py"
python3 - "$release_dir/santa_bot.py" <<'PYCODE'
import hashlib,sys
from pathlib import Path
p=Path(sys.argv[1]);data=p.read_bytes().replace(b'\r\n',b'\n')
if hashlib.sha256(data).hexdigest()!='7c2687bfbe374318bc43deb52eaba489c02506a640b7563c76f4e0a288b722b0':raise SystemExit('Version checksum mismatch. No changes made.')
compile(data,str(p),'exec');p.write_bytes(data)
PYCODE
stamp=$(date -u +%Y%m%dT%H%M%SZ)
backup_dir="/var/backups/fizikl-santa/analytics-$stamp-$$"
install -d -m 700 "$backup_dir"
cp -p "$code" "$backup_dir/santa_bot.py"
cp -p /etc/fizikl-santa.env "$backup_dir/service.env"
python3 - "$database" "$backup_dir/santa.sqlite3" <<'PYBACKUP'
import sqlite3,sys
from contextlib import closing
with closing(sqlite3.connect(sys.argv[1],timeout=30)) as source,closing(sqlite3.connect(sys.argv[2])) as target:
 source.backup(target)
PYBACKUP
python3 - <<'PYENV'
import os,re
from pathlib import Path
p=Path('/etc/fizikl-santa.env');text=p.read_text();line='PARK_ANALYTICS_READ_TOKEN='+os.environ['PARK_ANALYTICS_READ_TOKEN']
text=re.sub(r'^PARK_ANALYTICS_READ_TOKEN=.*$',line,text,flags=re.M) if re.search(r'^PARK_ANALYTICS_READ_TOKEN=',text,re.M) else text.rstrip()+'\n'+line+'\n'
tmp=p.with_suffix('.env.next');tmp.write_text(text);os.chmod(tmp,0o600);os.chown(tmp,p.stat().st_uid,p.stat().st_gid);tmp.replace(p)
PYENV
install -m 644 "$release_dir/santa_bot.py" "$code.next"
mv -f "$code.next" "$code"
healthy=false
if systemctl restart fizikl-santa; then
 for attempt in 1 2 3 4 5; do
  if python3 - <<'PYHEALTH'
import json,sys,os
from urllib.request import urlopen,Request
try:
 for route,key in [('snowballs','leaders'),('posts','posts'),('wishes','wishes'),('bingo','participants')]:
  with urlopen('http://127.0.0.1:8091/api/santa/'+route,timeout=5) as response:data=json.load(response)
  if key not in data:raise ValueError('API validation failed')
 request=Request('http://127.0.0.1:8091/api/santa/analytics/report',headers={'Authorization':'Bearer '+os.environ['PARK_ANALYTICS_READ_TOKEN']})
 with urlopen(request,timeout=5) as response:report=json.load(response)
 if 'daily' not in report:raise ValueError('Analytics report validation failed')
except Exception:sys.exit(1)
PYHEALTH
  then healthy=true; break; fi
  sleep 1
 done
fi
if [ "$healthy" != true ]; then
 install -m 644 "$backup_dir/santa_bot.py" "$code"
 install -m 600 "$backup_dir/service.env" /etc/fizikl-santa.env
 systemctl restart fizikl-santa
 echo "Update failed; previous code restored. Database was not replaced. Backup: $backup_dir" >&2
 exit 1
fi
echo 'READY: private park analytics is running.'
echo "Existing wishes, bingo and Santa reports kept. Backup: $backup_dir"
