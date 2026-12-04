#!/usr/bin/env bash
set -eu
cd "$(dirname "$(realpath "$0")")"
if ! python3 -c 'import socket; socket.create_connection(("127.0.0.1",8765),.5).close()' 2>/dev/null; then
    nohup python3 app.py > kosmos.log 2>&1 < /dev/null &
fi
if ! python3 - <<'PY'
import sys,time,urllib.request
for _ in range(20):
    try:
        with urllib.request.urlopen('http://127.0.0.1:8765/api/state',timeout=1) as r:
            if r.headers.get('ETag'):
                sys.exit(0)
    except OSError:
        pass
    time.sleep(.15)
sys.exit(1)
PY
then
    echo "Confira kosmos.log e encerre a versão anterior que estiver usando a porta 8765." >&2
    exit 1
fi
xdg-open http://127.0.0.1:8765
