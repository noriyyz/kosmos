"""Servidor local do KOSMOS. Python 3 e SQLite da biblioteca padrão."""
from contextlib import closing
from datetime import date
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Lock
from urllib.parse import urlsplit
import json
import os
import re
import sqlite3

ROOT = Path(__file__).resolve().parent
DB = ROOT / 'kosmos.sqlite3'
BACKUPS = ROOT / 'backups'
LOCK = Lock()
FILES = {'/': ('index.html', 'text/html'), '/index.html': ('index.html', 'text/html'),
         '/assets/annual.js': ('assets/annual.js', 'text/javascript'),
         '/assets/annual.css': ('assets/annual.css', 'text/css'), '/historico.md': ('historico.md', 'text/plain')}
LIMIT = 64 * 1024 * 1024


def connection():
    db = sqlite3.connect(DB, timeout=15)
    db.execute('CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY, data TEXT NOT NULL)')
    if 'revision' not in {r[1] for r in db.execute('PRAGMA table_info(state)')}:
        db.execute('ALTER TABLE state ADD COLUMN revision INTEGER NOT NULL DEFAULT 0')
    db.commit()
    return db


def snapshot(db, raw):
    BACKUPS.mkdir(exist_ok=True)
    name = BACKUPS / (date.today().isoformat() + '.sqlite3')
    if name.exists():
        return
    temp = name.with_suffix('.tmp')
    with closing(sqlite3.connect(temp)) as copy:
        db.backup(copy)
        if not copy.execute('SELECT 1 FROM state WHERE id=1').fetchone():
            copy.execute('INSERT INTO state (id,data,revision) VALUES (1,?,1)', (raw,))
            copy.commit()
    os.replace(temp, name)
    for old in sorted(BACKUPS.glob('????-??-??.sqlite3'))[:-30]:
        old.unlink()


class Handler(BaseHTTPRequestHandler):
    def reply(self, status, content=b'', mime='application/json', rev=None):
        self.send_response(status)
        self.send_header('Content-Type', mime + '; charset=utf-8')
        self.send_header('Content-Length', str(len(content)))
        self.send_header('Cache-Control', 'no-store')
        if rev is not None:
            self.send_header('ETag', f'"{rev}"')
        self.end_headers()
        self.wfile.write(content)

    def do_GET(self):
        path = urlsplit(self.path).path
        if path in FILES:
            name, mime = FILES[path]
            self.reply(200, (ROOT/name).read_bytes(), mime)
        elif path == '/api/state':
            with LOCK, closing(connection()) as db:
                row = db.execute('SELECT data,revision FROM state WHERE id=1').fetchone()
            raw, rev = row or ('null', 0)
            self.reply(200, raw.encode(), rev=rev)
        elif path == '/api/backups':
            dates = sorted((p.stem for p in BACKUPS.glob('????-??-??.sqlite3')), reverse=True)
            self.reply(200, json.dumps(dates).encode())
        elif re.fullmatch(r'/api/backups/\d{4}-\d{2}-\d{2}', path):
            backup = BACKUPS / (path.rsplit('/',1)[1] + '.sqlite3')
            if not backup.is_file():
                self.reply(404)
                return
            with closing(sqlite3.connect(backup.as_uri()+'?mode=ro', uri=True)) as db:
                data = db.execute('SELECT data FROM state WHERE id=1').fetchone()
            self.reply(200, data[0].encode())
        else:
            self.reply(404)

    def do_POST(self):
        if self.path != '/api/state':
            self.reply(404)
            return
        origin = self.headers.get('Origin')
        if origin and origin != 'http://' + self.headers.get('Host',''):
            self.reply(403)
            return
        if self.headers.get_content_type() != 'application/json':
            self.reply(415)
            return
        try:
            length = int(self.headers.get('Content-Length', '0'))
            if not 0 < length <= LIMIT:
                self.reply(413)
                return
            raw = self.rfile.read(length).decode()
            value = json.loads(raw)
            if not isinstance(value, dict) or value.get('version') != 1 or not isinstance(value.get('sessions'),list):
                raise ValueError()
        except (ValueError, UnicodeError):
            self.reply(400)
            return
        try:
            with LOCK, closing(connection()) as db:
                row = db.execute('SELECT revision FROM state WHERE id=1').fetchone()
                rev = row[0] if row else 0
                if self.headers.get('If-Match') != f'"{rev}"':
                    self.reply(409)
                    return
                snapshot(db, raw)
                with db:
                    db.execute('INSERT OR REPLACE INTO state (id,data,revision) VALUES (1,?,?)',(raw,rev+1))
        except (sqlite3.Error, OSError):
            self.reply(503)
            return
        self.reply(200, b'{}', rev=rev+1)


if __name__ == '__main__':
    print('KOSMOS 2027 em http://127.0.0.1:8765', flush=True)
    ThreadingHTTPServer(('127.0.0.1', 8765), Handler).serve_forever()
