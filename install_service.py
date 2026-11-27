#!/usr/bin/env python3
"""Install/update this user's local ReadingDesk login service."""
import os
from pathlib import Path
import plistlib
import shutil
import subprocess
import time

ROOT = Path(__file__).resolve().parent
STORE = Path.home() / 'Library/Application Support/ReadingDesk'
APP = STORE / 'app'
LABEL = 'com.local.readingdesk'
PORT = '8792'
STORE.mkdir(parents=True, exist_ok=True, mode=0o700)
APP.mkdir(exist_ok=True)
shutil.copy2(ROOT / 'server.py', APP / 'server.py')
shutil.copytree(ROOT / 'static', APP / 'static', dirs_exist_ok=True)
agents = Path.home() / 'Library/LaunchAgents'
agents.mkdir(parents=True, exist_ok=True)
plist = agents / (LABEL + '.plist')
job = {
    'Label': LABEL,
    'ProgramArguments': ['/usr/bin/python3', str(APP / 'server.py')],
    'EnvironmentVariables': {'READING_DESK_PORT': PORT, 'PYTHONUNBUFFERED': '1'},
    'WorkingDirectory': str(APP),
    'RunAtLoad': True,
    'KeepAlive': True,
    'ThrottleInterval': 10,
    'StandardOutPath': str(STORE / 'service.log'),
    'StandardErrorPath': str(STORE / 'service-error.log'),
}
plist.write_bytes(plistlib.dumps(job))
os.chmod(plist, 0o600)
domain = 'gui/%s' % os.getuid()
subprocess.run(['launchctl', 'bootout', domain + '/' + LABEL], capture_output=True)
for attempt in range(4):
    result = subprocess.run(['launchctl', 'bootstrap', domain, str(plist)], capture_output=True)
    if result.returncode == 0:
        break
    if attempt == 3:
        raise RuntimeError(result.stderr.decode().strip())
    time.sleep(0.3)
print('后台服务已安装：http://127.0.0.1:' + PORT)
