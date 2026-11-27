#!/usr/bin/env python3
"""Local WeRead workspace. No third-party server dependencies."""
import copy
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import threading
import time
import urllib.error
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

ROOT = Path(__file__).resolve().parent
STORE = Path(os.getenv('READING_DESK_DATA', str(Path.home() / 'Library/Application Support/ReadingDesk')))
STORE.mkdir(parents=True, exist_ok=True, mode=0o700)
os.chmod(STORE, 0o700)
PORT = int(os.getenv('READING_DESK_PORT', '8792'))
VERSION = '1.0.6'
TZ = dt.timezone(dt.timedelta(hours=8))
LOCK = threading.RLock()
SYNC_LOCK = threading.Lock()
WAKE = threading.Event()
REVISION = 1
STATUS = {'phase': 'idle', 'message': '等待连接微信读书', 'completed': 0, 'total': 0, 'error': None}

def read_json(name, default):
    try:
        return json.loads((STORE / name).read_text())
    except (FileNotFoundError, ValueError):
        return copy.deepcopy(default)

def write_json(name, value):
    dest = STORE / name
    temp = dest.with_suffix('.tmp')
    with open(temp, 'w', encoding='utf-8') as f:
        os.chmod(temp, 0o600)
        json.dump(value, f, ensure_ascii=False)
    temp.replace(dest)

CONFIG = read_json('config.json', {'interval': 300})
if CONFIG.get('interval') not in (300, 3600, 86400):
    CONFIG['interval'] = 300
    write_json('config.json', CONFIG)
DATA = read_json('data.json', {'books': [], 'notebooks': [], 'notesByBook': {}, 'progress': {}, 'fingerprints': {}, 'localNotes': [], 'stats': {}, 'lastSync': None, 'lastFullSync': 0})
BOOK_TAGS = read_json('book-tags.json', {})

class UpgradeRequired(Exception):
    pass

def gateway(api, _api_key=None, **params):
    key = _api_key or CONFIG.get('apiKey') or os.getenv('WEREAD_API_KEY', '')
    if not key:
        raise ValueError('请先连接微信读书 API Key')
    body = json.dumps({'api_name': api, 'skill_version': VERSION, **params}).encode()
    req = urllib.request.Request('https://i.weread.qq.com/api/agent/gateway', data=body,
        headers={'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json', 'User-Agent': 'ReadingDesk/1.0'})
    try:
        with urllib.request.urlopen(req, timeout=35) as response:
            result = json.load(response)
    except urllib.error.HTTPError as e:
        if e.code in (401, 403):
            raise ValueError('微信读书连接失效，请在设置中更新 API Key') from None
        raise ValueError('微信读书服务暂时不可用（HTTP %s）' % e.code) from None
    if result.get('upgrade_info'):
        update_status(upgradeNotice=result['upgrade_info'].get('message', '微信读书接口有新版本'))
    if result.get('errcode', 0):
        raise ValueError(str(result.get('errmsg') or result.get('message') or '微信读书接口返回错误'))
    payload = result.get('data') if isinstance(result.get('data'), dict) else result
    if payload.get('upgrade_info'):
        update_status(upgradeNotice=payload['upgrade_info'].get('message', '微信读书接口有新版本'))
    return payload

def update_status(**kwargs):
    global REVISION
    with LOCK:
        STATUS.update(kwargs)
        REVISION += 1

def checkpoint():
    global REVISION
    with LOCK:
        write_json('data.json', DATA)
        REVISION += 1

def all_notebooks():
    books, seen = [], set()
    params = {'count': 100}
    total = None
    while True:
        page = gateway('/user/notebooks', **params)
        if total is None:
            total = page.get('totalNoteCount')
        rows = page.get('books', [])
        books.extend(rows)
        if not page.get('hasMore'):
            break
        cursor = rows[-1].get('sort') if rows else None
        if cursor is None or cursor in seen:
            raise ValueError('笔记分页游标异常，已保留本地数据，稍后重试')
        seen.add(cursor)
        params['lastSort'] = cursor
    return books, total

def book_notes(book_id):
    raw = gateway('/book/bookmarklist', bookId=book_id)
    chapters = {str(c['chapterUid']): c.get('title', '') for c in raw.get('chapters', [])}
    notes = []
    for n in raw.get('updated', []):
        if n.get('type') == 0:
            continue
        notes.append({'id': 'highlight:' + str(n['bookmarkId']), 'bookId': book_id, 'kind': 'highlight',
            'text': n.get('markText', ''), 'createdAt': n.get('createTime', 0),
            'chapter': chapters.get(str(n.get('chapterUid')), ''), 'chapterUid': n.get('chapterUid'), 'range': n.get('range')})
    params, seen = {'bookid': book_id, 'count': 100}, set()
    while True:
        page = gateway('/review/list/mine', **params)
        for entry in page.get('reviews', []):
            n = entry.get('review', entry)
            notes.append({'id': 'review:' + str(n.get('reviewId') or entry.get('reviewId')), 'bookId': book_id,
                'kind': 'review', 'text': n.get('content', ''), 'quote': n.get('abstract', ''),
                'createdAt': n.get('createTime', 0), 'chapter': n.get('chapterName', ''),
                'chapterUid': n.get('chapterUid'), 'range': n.get('range')})
        if not page.get('hasMore'):
            break
        cursor = page.get('synckey')
        if cursor is None or cursor in seen:
            raise ValueError('想法分页游标异常，稍后重试')
        seen.add(cursor)
        params['synckey'] = cursor
    return list({n['id']: n for n in notes}.values())

def normalize_shelf(shelf):
    rows = [{**b, 'bookId': str(b['bookId']), 'type': 'ebook'} for b in shelf.get('books', [])]
    for album in shelf.get('albums', []):
        a, extra = album.get('albumInfo', {}), album.get('albumInfoExtra', {})
        rows.append({'bookId': 'album:' + str(a['albumId']), 'title': a.get('name', ''),
            'author': a.get('authorName', ''), 'cover': a.get('cover', ''), 'type': 'audio',
            'readUpdateTime': extra.get('lectureReadUpdateTime', 0), 'isTop': extra.get('isTop', 0)})
    if shelf.get('mp'):
        rows.append({'bookId': 'mp', 'title': '文章收藏', 'author': '微信读书', 'type': 'articles'})
    return rows

def sync_once(force=False):
    update_status(phase='syncing', message='正在读取书架与笔记本', completed=0, total=0, error=None)
    shelf = gateway('/shelf/sync')
    notebooks, total = all_notebooks()
    books = normalize_shelf(shelf)
    previous = {str(b['bookId']): b for b in DATA['books']}
    shelf_ids = {b['bookId'] for b in books}
    for b in notebooks:
        bid = str(b['bookId'])
        if bid not in shelf_ids:
            books.append({**b.get('book', {}), 'bookId': bid, 'type': 'notebook', 'notebookOnly': True})
    with LOCK:
        DATA.update(books=books, notebooks=notebooks, shelfCount=len(shelf_ids), totalNoteCount=total)
    checkpoint()
    full = force or time.time() - DATA.get('lastFullSync', 0) > 86400
    failures, changed = [], 0
    note_map = {str(b['bookId']): b for b in notebooks}
    work = []
    for book in books:
        bid = book['bookId']
        if book['type'] in ('audio', 'articles'):
            continue
        nb = note_map.get(bid, {})
        fingerprint = [nb.get(k) for k in ('sort', 'noteCount', 'reviewCount', 'bookmarkCount')]
        notes_dirty = full or fingerprint != DATA['fingerprints'].get(bid) or bid not in DATA['notesByBook']
        progress_dirty = full or bid not in DATA['progress'] or book.get('readUpdateTime') != previous.get(bid, {}).get('readUpdateTime')
        if notes_dirty or progress_dirty:
            work.append((book, fingerprint, notes_dirty, progress_dirty))
    update_status(total=len(work), message='正在同步 %s 本书' % len(work))
    for i, (book, fingerprint, notes_dirty, progress_dirty) in enumerate(work):
        bid = book['bookId']
        update_status(completed=i, message='正在导入《%s》' % book.get('title', '未命名'))
        try:
            if notes_dirty:
                notes = book_notes(bid) if bid in note_map else []
                with LOCK:
                    old = {n['id'] for n in DATA['notesByBook'].get(bid, [])}
                    changed += sum(n['id'] not in old for n in notes)
                    DATA['notesByBook'][bid] = notes
                    DATA['fingerprints'][bid] = fingerprint
            if progress_dirty:
                progress = gateway('/book/getprogress', bookId=bid)
                with LOCK:
                    DATA['progress'][bid] = progress.get('book', {})
            checkpoint()
        except UpgradeRequired:
            raise
        except Exception as e:
            failures.append(book.get('title', bid))
            # Do not commit the read timestamp when progress failed; retry next cycle.
            with LOCK:
                DATA['fingerprints'].pop(bid, None)
                DATA['progress'].pop(bid, None)
            update_status(error=str(e))
        time.sleep(0.12)
    for mode in ('overall', 'monthly'):
        try:
            stats = gateway('/readdata/detail', mode=mode)
            with LOCK:
                DATA['stats'][mode] = stats
                if mode == 'monthly':
                    month = dt.datetime.now(TZ).strftime('%Y-%m')
                    DATA.setdefault('months', {})[month] = stats
        except UpgradeRequired:
            raise
        except Exception as e:
            failures.append('阅读统计（%s）' % mode)
            update_status(error=str(e))
    with LOCK:
        DATA['lastAttempt'] = time.time()
        DATA['newNotes'] = changed
        if not failures:
            valid_ids = {b['bookId'] for b in books}
            for mapping in ('notesByBook', 'progress', 'fingerprints'):
                DATA[mapping] = {k: v for k, v in DATA[mapping].items() if k in valid_ids}
            DATA['lastSync'] = time.time()
            if full:
                DATA['lastFullSync'] = time.time()
        DATA['failedItems'] = failures
    checkpoint()
    update_status(phase='partial' if failures else 'ready', completed=len(work),
        message=('部分导入失败，将自动重试：' + '、'.join(failures[:4])) if failures else '已同步，新增 %s 条笔记' % changed)

def worker():
    while True:
        if (CONFIG.get('apiKey') or os.getenv('WEREAD_API_KEY')) and not STATUS.get('upgradeRequired'):
            try:
                with SYNC_LOCK:
                    force = STATUS.pop('forceFull', False)
                    sync_once(force)
            except UpgradeRequired as e:
                update_status(phase='error', error=str(e), message='接口要求升级，自动同步已暂停', upgradeRequired=True)
            except Exception as e:
                update_status(phase='error', error=str(e), message='同步未完成，已保留上次数据')
        WAKE.wait(CONFIG.get('interval', 300))
        WAKE.clear()

def public_state():
    with LOCK:
        result = copy.deepcopy(DATA)
        result['bookTags'] = copy.deepcopy(BOOK_TAGS)
        result.pop('fingerprints', None)
        result.update(status=copy.deepcopy(STATUS), revision=REVISION,
            connected=bool(CONFIG.get('apiKey') or os.getenv('WEREAD_API_KEY')), interval=CONFIG.get('interval', 300))
        return result

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT / 'static'), **kwargs)

    def log_message(self, fmt, *args):
        if args and str(args[0]).startswith(('POST', 'GET /api')):
            return
        super().log_message(fmt, *args)

    def valid_host(self):
        return self.headers.get('Host') in ('127.0.0.1:%s' % PORT, 'localhost:%s' % PORT)

    def json_response(self, data, status=200):
        body = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if not self.valid_host():
            return self.json_response({'error': 'Host not allowed'}, 403)
        path = urlparse(self.path).path
        if path == '/api/state':
            return self.json_response(public_state())
        if path == '/api/export':
            result = public_state()
            for k in ('status', 'revision', 'connected'):
                result.pop(k, None)
            return self.json_response(result)
        if path == '/api/month':
            month = parse_qs(urlparse(self.path).query).get('month', [''])[0]
            try:
                date = dt.datetime.strptime(month, '%Y-%m').replace(tzinfo=TZ)
                cached = DATA.get('months', {}).get(month)
                if cached is None:
                    cached = gateway('/readdata/detail', mode='monthly', baseTime=int(date.timestamp()))
                    with LOCK:
                        DATA.setdefault('months', {})[month] = cached
                    checkpoint()
                return self.json_response(cached)
            except Exception as e:
                return self.json_response({'error': str(e)}, 400)
        if path.startswith('/api/'):
            return self.json_response({'error': 'Not found'}, 404)
        return super().do_GET()

    def do_POST(self):
        origin = self.headers.get('Origin')
        if not self.valid_host() or self.headers.get('X-Reading-Desk') != '1' or (origin and origin not in ('http://127.0.0.1:%s' % PORT, 'http://localhost:%s' % PORT)):
            return self.json_response({'error': 'Request not allowed'}, 403)
        try:
            length = int(self.headers.get('Content-Length', '0'))
            if length > 100000:
                raise ValueError('内容过长')
            payload = json.loads(self.rfile.read(length) or '{}')
            path = urlparse(self.path).path
            if path == '/api/connect':
                key = payload.get('apiKey', '').strip()
                if not key.startswith('wrk-') or len(key) < 12:
                    raise ValueError('请输入以 wrk- 开头的微信读书 API Key')
                if not SYNC_LOCK.acquire(blocking=False):
                    raise ValueError('当前正在同步，请本轮完成后更新连接')
                try:
                    gateway('/shelf/sync', _api_key=key)
                    with LOCK:
                        old_key = CONFIG.get('apiKey') or os.getenv('WEREAD_API_KEY')
                        if old_key and old_key != key:
                            write_json('data-backup-%s.json' % time.time_ns(), DATA)
                            local_notes = DATA.get('localNotes', [])
                            DATA.clear()
                            DATA.update(books=[], notebooks=[], notesByBook={}, progress={}, fingerprints={},
                                localNotes=local_notes, stats={}, months={}, lastSync=None, lastFullSync=0)
                        CONFIG['apiKey'] = key
                        write_json('config.json', CONFIG)
                        STATUS.pop('upgradeRequired', None)
                        checkpoint()
                finally:
                    SYNC_LOCK.release()
                update_status(phase='waiting', message='已保存连接，正在验证账号', error=None)
                WAKE.set()
            elif path == '/api/sync':
                if STATUS.get('upgradeRequired'):
                    raise ValueError('请先升级微信读书技能')
                if not (CONFIG.get('apiKey') or os.getenv('WEREAD_API_KEY')):
                    raise ValueError('请先连接微信读书')
                if STATUS['phase'] != 'syncing':
                    STATUS['forceFull'] = bool(payload.get('full'))
                    WAKE.set()
            elif path == '/api/settings':
                interval = int(payload.get('interval', 300))
                if interval not in (300, 3600, 86400):
                    raise ValueError('不支持的同步频率')
                with LOCK:
                    CONFIG['interval'] = interval
                    write_json('config.json', CONFIG)
                checkpoint()
                WAKE.set()
            elif path == '/api/book-tags':
                book_id = str(payload.get('bookId', ''))
                tags = payload.get('tags')
                if not any(b['bookId'] == book_id for b in DATA['books']):
                    raise ValueError('没有找到这本书')
                if not isinstance(tags, list) or len(tags) > 20 or any(not isinstance(t, str) or len(t) > 40 for t in tags):
                    raise ValueError('每本书最多 20 个标签，每个标签最多 40 字')
                cleaned = list(dict.fromkeys(t.strip().lstrip('#').strip() for t in tags if t.strip().lstrip('#').strip()))
                with LOCK:
                    BOOK_TAGS[book_id] = cleaned
                    write_json('book-tags.json', BOOK_TAGS)
                checkpoint()
            elif path == '/api/notes':
                content = payload.get('text', '').strip()
                ria = payload.get('method') == 'ria'
                fields = {}
                if ria:
                    for field, label in (('excerpt', '精华摘抄'), ('retelling', '我的复述'), ('practice', '实践与下一步')):
                        value = payload.get(field, '')
                        if not isinstance(value, str) or not value.strip() or len(value) > 10000:
                            raise ValueError('请补充%s，每项最多 10000 字' % label)
                        fields[field] = value.strip()
                    fields['method'] = 'ria'
                    content = 'R · 精华摘抄\n%s\n\nI · 我的复述\n%s\n\nA · 实践与下一步\n%s' % (fields['excerpt'], fields['retelling'], fields['practice'])
                if not content:
                    raise ValueError('先写下一点想法吧')
                book_id = str(payload.get('bookId', ''))
                if book_id and not any(b['bookId'] == book_id for b in DATA['books']):
                    raise ValueError('没有找到关联书籍，请重新选择')
                with LOCK:
                    DATA['localNotes'].append({'id': 'local:' + str(time.time_ns()), 'kind': 'local', 'text': content, 'createdAt': time.time(), 'bookId': book_id, **fields})
                checkpoint()
            else:
                return self.json_response({'error': 'Not found'}, 404)
            return self.json_response({'ok': True})
        except Exception as e:
            return self.json_response({'error': str(e)}, 400)

if __name__ == '__main__':
    threading.Thread(target=worker, daemon=True, name='weread-sync').start()
    print('ReadingDesk listening on http://127.0.0.1:%s' % PORT, flush=True)
    ThreadingHTTPServer(('127.0.0.1', PORT), Handler).serve_forever()
