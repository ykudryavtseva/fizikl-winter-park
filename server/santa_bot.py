"""Curated Telegram forwards -> public Santa gallery. Python 3.10+, standard library."""
import json, os, re, sqlite3, threading, time, uuid, unicodedata, secrets
from pathlib import Path
from datetime import datetime, timezone, timedelta
from contextlib import contextmanager
from urllib.parse import urlsplit, parse_qs

BINGO_IDS = (1, 3, 4, 5, 6, 8, 10, 11, 13, 14, 16, 17, 20, 21, 23, 24, 26, 27, 29, 30, 31, 32, 33, 36, 40, 42, 43, 44, 45, 48, 49, 50, 51, 55, 60, 61, 62, 63, 64, 65, 66, 67, 68)

REACTIONS = ("❤️", "🎉", "😁", "🎄", "🥰", "😂", "🔥")
from urllib.request import Request, urlopen
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

class Store:
    def __init__(self, path):
        self.path = str(path)
        with self.db() as db:
            db.executescript("""CREATE TABLE IF NOT EXISTS posts(id TEXT PRIMARY KEY, source TEXT UNIQUE, author TEXT, text TEXT, status TEXT, updated REAL, notified INTEGER DEFAULT 0);
            CREATE TABLE IF NOT EXISTS photos(post TEXT, name TEXT UNIQUE, file_id TEXT);
            CREATE TABLE IF NOT EXISTS seen(key TEXT PRIMARY KEY);
            CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT);
            CREATE TABLE IF NOT EXISTS reactions(post TEXT,visitor TEXT,emoji TEXT,PRIMARY KEY(post,visitor,emoji));
            CREATE TABLE IF NOT EXISTS collections(chat TEXT PRIMARY KEY,source TEXT);
            CREATE TABLE IF NOT EXISTS bingo(visitor TEXT PRIMARY KEY,selected TEXT NOT NULL,updated REAL);
            CREATE TABLE IF NOT EXISTS wishes(id TEXT PRIMARY KEY,visitor TEXT NOT NULL,text TEXT NOT NULL,author TEXT NOT NULL,created REAL,status TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS snowballs_scores_v2(visitor TEXT PRIMARY KEY,nickname TEXT NOT NULL,nickkey TEXT UNIQUE NOT NULL,score INTEGER NOT NULL,best_at REAL NOT NULL);
            CREATE TABLE IF NOT EXISTS analytics_events(id TEXT PRIMARY KEY,visitor TEXT NOT NULL,session TEXT NOT NULL,kind TEXT NOT NULL,section TEXT NOT NULL,created REAL NOT NULL,day TEXT NOT NULL);
            CREATE INDEX IF NOT EXISTS analytics_day ON analytics_events(day);
            CREATE INDEX IF NOT EXISTS analytics_visitor_time ON analytics_events(visitor,created);""")
            db.execute("INSERT OR IGNORE INTO settings VALUES(?,?)",("park_analytics_started",str(time.time())))
    @contextmanager
    def db(self):
        db = sqlite3.connect(self.path)
        db.row_factory = sqlite3.Row
        try:
            with db:
                yield db
        finally:
            db.close()
    def ingest(self, message, download, collection=None):
        chat = str(message['chat']['id'])
        key = chat + ':' + str(message['message_id'])
        source = collection or chat + ':' + str(message.get('media_group_id', message['message_id']))
        origin = message.get('forward_origin', {})
        user = origin.get('sender_user', {})
        author = ' '.join(filter(None, [user.get('first_name'), user.get('last_name')])) or origin.get('sender_user_name') or 'Участник команды'
        text = message.get('caption', message.get('text', ''))[:12000]
        photos = message.get('photo', [])
        with self.db() as db:
            if db.execute('SELECT 1 FROM seen WHERE key=?', (key,)).fetchone(): return
            row = db.execute('SELECT * FROM posts WHERE source=?', (source,)).fetchone()
            if collection and row and row['author'] != author:
                raise ValueError('Different author')
            pid = row['id'] if row else uuid.uuid4().hex
            name = None
            if photos:
                photo = photos[-1]
                # One media asset may legitimately be forwarded in several reports.
                name = uuid.uuid4().hex + '.jpg'
                download(photo['file_id'], name)
            if row:
                combined = row['text']
                if text and text not in combined.split('\n\n'): combined = (combined + '\n\n' + text).strip()
                db.execute("UPDATE posts SET text=?,status='draft',updated=?,notified=0 WHERE id=?", (combined, time.time(), pid))
            else:
                db.execute("INSERT INTO posts VALUES(?,?,?,?,'draft',?,0)", (pid, source, author, text, time.time()))
            if name: db.execute('INSERT INTO photos VALUES(?,?,?)', (pid, name, photo['file_id']))
            if collection: db.execute("UPDATE posts SET status='collecting' WHERE id=?",(pid,))
            db.execute('INSERT INTO seen VALUES(?)', (key,))
    def collection(self, chat):
        with self.db() as db:
            row=db.execute('SELECT source FROM collections WHERE chat=?',(str(chat),)).fetchone()
            return row[0] if row else None
    def start_collection(self, chat):
        with self.db() as db:
            db.execute('INSERT OR IGNORE INTO collections VALUES(?,?)',(str(chat),str(chat)+':bundle:'+uuid.uuid4().hex))
    def finish_collection(self, chat, cancel=False):
        source=self.collection(chat)
        if not source: return False
        with self.db() as db:
            row=db.execute('SELECT id FROM posts WHERE source=?',(source,)).fetchone()
            if not row and not cancel: return False
            db.execute("UPDATE posts SET status=?,notified=0,updated=? WHERE source=?",('ignored' if cancel else 'draft',time.time()-3,source))
            db.execute('DELETE FROM collections WHERE chat=?',(str(chat),))
            return True
    def merge(self, ids):
        if len(ids)<2 or len(ids)>20 or len(set(ids))!=len(ids) or any(not re.fullmatch(r'[a-f0-9]{32}',x) for x in ids):
            raise ValueError('Invalid IDs')
        with self.db() as db:
            db.execute('BEGIN IMMEDIATE')
            rows=[db.execute('SELECT * FROM posts WHERE id=?',(pid,)).fetchone() for pid in ids]
            if any(not row or row['status']=='collecting' for row in rows) or len({row['author'] for row in rows})!=1:
                raise ValueError('Reports must have the same author')
            text='\n\n'.join(row['text'] for row in rows if row['text'])
            if len(text)>12000: raise ValueError('Report too long')
            target=ids[0]
            for pid in ids[1:]:
                db.execute('UPDATE photos SET post=? WHERE post=?',(target,pid))
                db.execute('INSERT OR IGNORE INTO reactions SELECT ?,visitor,emoji FROM reactions WHERE post=?',(target,pid))
                db.execute('DELETE FROM reactions WHERE post=?',(pid,))
                db.execute("UPDATE posts SET status='ignored' WHERE id=?",(pid,))
            db.execute("UPDATE posts SET text=?,status='draft',notified=0,updated=? WHERE id=?",(text,time.time()-3,target))
            return target
    def pending(self):
        with self.db() as db:
            return [dict(r) for r in db.execute("SELECT * FROM posts WHERE status='draft' AND notified=0 AND updated<?", (time.time()-2,))]
    def moderate(self, pid, status):
        with self.db() as db:
            return db.execute("UPDATE posts SET status=? WHERE id=? AND status='draft'", (status,pid)).rowcount > 0
    def reaction_state(self, db, pid, visitor):
        counts = {emoji: 0 for emoji in REACTIONS}
        for row in db.execute('SELECT emoji,count(*) FROM reactions WHERE post=? GROUP BY emoji', (pid,)):
            if row[0] in counts: counts[row[0]] = row[1]
        mine = [r[0] for r in db.execute('SELECT emoji FROM reactions WHERE post=? AND visitor=?', (pid,visitor))]
        return {'counts': counts, 'mine': mine}
    def react(self, pid, visitor, emoji, active):
        if not re.fullmatch(r'[a-f0-9]{32}', pid or '') or not re.fullmatch(r'[a-f0-9]{32}', visitor or '') or emoji not in REACTIONS or type(active) is not bool:
            raise ValueError('Invalid reaction')
        with self.db() as db:
            db.execute('BEGIN IMMEDIATE')
            if not db.execute("SELECT 1 FROM posts WHERE id=? AND status='published'", (pid,)).fetchone():
                raise LookupError('Post unavailable')
            if active: db.execute('INSERT OR IGNORE INTO reactions VALUES(?,?,?)', (pid,visitor,emoji))
            else: db.execute('DELETE FROM reactions WHERE post=? AND visitor=? AND emoji=?', (pid,visitor,emoji))
            return self.reaction_state(db,pid,visitor)
    def public(self, visitor=''):
        with self.db() as db:
            return [dict(id=r['id'],author=r['author'],text=r['text'],photos=[p[0] for p in db.execute('SELECT name FROM photos WHERE post=?', (r['id'],))],reactions=self.reaction_state(db,r['id'],visitor)) for r in db.execute("SELECT * FROM posts WHERE status='published' ORDER BY updated DESC")]
    def visible_photo(self, name):
        with self.db() as db:
            return bool(db.execute("SELECT 1 FROM photos JOIN posts ON posts.id=photos.post WHERE photos.name=? AND posts.status='published'", (name,)).fetchone())
    def bingo_stats(self):
        with self.db() as db:
            rows=db.execute('SELECT selected FROM bingo').fetchall()
        counts={str(i):0 for i in BINGO_IDS}
        for row in rows:
            for i in json.loads(row[0]): counts[str(i)]+=1
        final=datetime.now(timezone(timedelta(hours=3))).date().isoformat()>='2026-12-31'
        return {'participants':len(rows),'counts':counts,'final':final,'top':sorted(BINGO_IDS,key=lambda i:(-counts[str(i)],BINGO_IDS.index(i)))[:5] if final and rows else []}
    def save_bingo(self, visitor, selected):
        if not isinstance(visitor,str) or not re.fullmatch(r'[a-f0-9]{32}',visitor): raise ValueError('Invalid visitor')
        if not isinstance(selected,list) or len(selected)>len(BINGO_IDS) or any(type(i) is not int or i not in BINGO_IDS for i in selected) or len(set(selected))!=len(selected): raise ValueError('Invalid cards')
        with self.db() as db:
            db.execute('INSERT OR REPLACE INTO bingo VALUES(?,?,?)',(visitor,json.dumps(sorted(selected)),time.time()))
        return self.bingo_stats()
    def snowballs_ranking(self, visitor=''):
        with self.db() as db:
            rows=db.execute('SELECT visitor,nickname,score FROM snowballs_scores_v2 ORDER BY score DESC,best_at ASC,visitor ASC').fetchall()
        leaders=[dict(rank=i+1,nickname=r['nickname'],score=r['score']) for i,r in enumerate(rows)]
        mine=next((leaders[i] for i,r in enumerate(rows) if r['visitor']==visitor),None)
        return dict(leaders=leaders,mine=mine)
    def save_snowballs(self, visitor, nickname, score):
        if not isinstance(visitor,str) or not re.fullmatch(r'[a-f0-9]{32}',visitor): raise ValueError('Invalid identity')
        if not isinstance(nickname,str): raise ValueError('Invalid nickname')
        nickname=' '.join(unicodedata.normalize('NFKC',nickname).split())
        if not 2<=len(nickname)<=24 or any(unicodedata.category(c).startswith('C') for c in nickname): raise ValueError('Invalid nickname')
        if type(score) is not int or not 0<=score<=10000: raise ValueError('Invalid score')
        key=nickname.casefold()
        with self.db() as db:
            db.execute('BEGIN IMMEDIATE')
            old=db.execute('SELECT score FROM snowballs_scores_v2 WHERE visitor=?',(visitor,)).fetchone()
            other=db.execute('SELECT visitor FROM snowballs_scores_v2 WHERE nickkey=?',(key,)).fetchone()
            if other and other['visitor']!=visitor: raise FileExistsError('Nickname taken')
            improved=old is None or score>old['score']
            if old is None:
                db.execute('INSERT INTO snowballs_scores_v2 VALUES(?,?,?,?,?)',(visitor,nickname,key,score,time.time()))
            elif improved:
                db.execute('UPDATE snowballs_scores_v2 SET nickname=?,nickkey=?,score=?,best_at=? WHERE visitor=?',(nickname,key,score,time.time(),visitor))
            else:
                db.execute('UPDATE snowballs_scores_v2 SET nickname=?,nickkey=? WHERE visitor=?',(nickname,key,visitor))
        return dict(**self.snowballs_ranking(visitor),improved=improved)
    def record_visit(self, event_id, visitor, session, kind, section):
        if any(not isinstance(value,str) or not re.fullmatch(r'[a-f0-9]{32}',value) for value in (event_id,visitor,session)): raise ValueError('Invalid event')
        if kind not in ('pageview','activity') or section not in ('park','wish','bingo','santa','quest','snowballs') or (kind=='activity' and section=='park'): raise ValueError('Invalid event')
        now=time.time();day=datetime.fromtimestamp(now,timezone(timedelta(hours=3))).date().isoformat()
        with self.db() as db:
            db.execute('BEGIN IMMEDIATE')
            if db.execute('SELECT 1 FROM analytics_events WHERE id=?',(event_id,)).fetchone(): return {'accepted':False}
            if db.execute('SELECT count(*) FROM analytics_events WHERE visitor=? AND created>?',(visitor,now-60)).fetchone()[0]>=120: raise OverflowError('Event limit')
            db.execute('INSERT INTO analytics_events VALUES(?,?,?,?,?,?,?)',(event_id,visitor,session,kind,section,now,day))
        return {'accepted':True}
    def analytics_report(self, start=None, end=None):
        today=datetime.now(timezone(timedelta(hours=3))).date()
        try:
            end_day=datetime.strptime(end,'%Y-%m-%d').date() if end else today
            start_day=datetime.strptime(start,'%Y-%m-%d').date() if start else end_day-timedelta(days=6)
        except (ValueError,TypeError): raise ValueError('Invalid dates')
        if start_day>end_day or (end_day-start_day).days>365: raise ValueError('Invalid dates')
        start,end=start_day.isoformat(),end_day.isoformat()
        with self.db() as db:
            started=db.execute("SELECT value FROM settings WHERE key='park_analytics_started'").fetchone()[0]
            total=db.execute("SELECT count(DISTINCT visitor) AS browsers,count(DISTINCT session) AS sessions,sum(kind='pageview') AS views FROM analytics_events WHERE day BETWEEN ? AND ?",(start,end)).fetchone()
            rows=db.execute("SELECT day,count(DISTINCT visitor) AS browsers,count(DISTINCT session) AS sessions,sum(kind='pageview') AS views FROM analytics_events WHERE day BETWEEN ? AND ? GROUP BY day ORDER BY day",(start,end)).fetchall()
            activities={r['section']:r['n'] for r in db.execute("SELECT section,count(*) AS n FROM analytics_events WHERE day BETWEEN ? AND ? AND section!='park' GROUP BY section",(start,end))}
        daily={r['day']:dict(day=r['day'],browsers=r['browsers'],sessions=r['sessions'],pageviews=r['views'] or 0) for r in rows}
        days=[];current=start_day
        while current<=end_day:
            key=current.isoformat();days.append(daily.get(key,dict(day=key,browsers=0,sessions=0,pageviews=0)));current+=timedelta(days=1)
        return dict(start=start,end=end,timezone='Europe/Moscow',tracking_since=datetime.fromtimestamp(float(started),timezone(timedelta(hours=3))).isoformat(),browsers=total['browsers'],sessions=total['sessions'],pageviews=total['views'] or 0,daily=days,activities={key:activities.get(key,0) for key in ('wish','bingo','santa','quest','snowballs')})
    def public_wishes(self):
        with self.db() as db:
            return [dict(id=r['id'],text=r['text'],author=r['author'],createdAt=datetime.fromtimestamp(r['created'],timezone.utc).isoformat()) for r in db.execute("SELECT id,text,author,created FROM wishes WHERE status='published' ORDER BY created,id")]
    def add_wish(self, wid, visitor, text, author):
        if not isinstance(wid,str) or not re.fullmatch(r'[a-f0-9]{32}',wid) or not isinstance(visitor,str) or not re.fullmatch(r'[a-f0-9]{32}',visitor): raise ValueError('Invalid identity')
        if not isinstance(text,str) or not isinstance(author,str): raise ValueError('Invalid text')
        text=' '.join(text.split());author=' '.join(author.split()) or 'Анонимно'
        if not 3<=len(text)<=220 or len(author)>50: raise ValueError('Invalid length')
        with self.db() as db:
            db.execute('BEGIN IMMEDIATE')
            previous=db.execute('SELECT * FROM wishes WHERE id=?',(wid,)).fetchone()
            if previous:
                if previous['visitor']!=visitor or previous['text']!=text or previous['author']!=author: raise ValueError('Request changed')
                if previous['status']!='published': raise LookupError('Wish hidden')
            else:
                recent=db.execute('SELECT count(*) FROM wishes WHERE visitor=? AND created>?',(visitor,time.time()-600)).fetchone()[0]
                if recent>=10: raise OverflowError('Too many wishes')
                db.execute("INSERT INTO wishes VALUES(?,?,?,?,?,'published')",(wid,visitor,text,author,time.time()))
        return next(w for w in self.public_wishes() if w['id']==wid)
    def hide_wish(self, wid):
        with self.db() as db:
            return db.execute("UPDATE wishes SET status='hidden' WHERE id=? AND status='published'",(wid,)).rowcount>0
    def offset(self, value=None):
        with self.db() as db:
            if value is not None: db.execute("INSERT OR REPLACE INTO settings VALUES('offset',?)", (str(value),))
            row = db.execute("SELECT value FROM settings WHERE key='offset'").fetchone()
            return int(row[0]) if row else 0

class Telegram:
    def __init__(self, token, media): self.token, self.media = token, media
    def call(self, method, **payload):
        try:
            req = Request('https://api.telegram.org/bot'+self.token+'/'+method, data=json.dumps(payload).encode(), headers={'Content-Type':'application/json'})
            with urlopen(req, timeout=40) as response: result = json.load(response)
            if not result.get('ok'): raise RuntimeError()
            return result['result']
        except Exception:
            # Never log urllib exceptions: their URL contains the bot token.
            raise RuntimeError('Telegram request failed') from None
    def download(self, file_id, name):
        info = self.call('getFile', file_id=file_id)
        try:
            with urlopen('https://api.telegram.org/file/bot'+self.token+'/'+info['file_path'], timeout=40) as response:
                data = response.read(20*1024*1024+1)
            if len(data)>20*1024*1024: raise ValueError()
            (self.media/name).write_bytes(data)
        except Exception: raise RuntimeError('Photo download failed') from None

class Bot:
    def __init__(self, store, api, admins): self.store,self.api,self.admins=store,api,set(admins)
    def update(self, update):
        callback = update.get('callback_query')
        if callback:
            if callback['from']['id'] not in self.admins or callback.get('message',{}).get('chat',{}).get('type')!='private': return
            match = re.fullmatch(r'(pub|skip):([a-f0-9]{32})', callback.get('data',''))
            if not match: return
            status = 'published' if match[1]=='pub' else 'ignored'
            changed = self.store.moderate(match[2],status)
            self.api.call('answerCallbackQuery', callback_query_id=callback['id'], text=('Опубликовано' if status=='published' else 'Не публикуем') if changed else 'Уже обработано')
            return
        message = update.get('message',{})
        if message.get('chat',{}).get('type')!='private': return
        uid = message.get('from',{}).get('id')
        if message.get('text')=='/whoami':
            self.api.call('sendMessage',chat_id=message['chat']['id'],text='Ваш Telegram ID: '+str(uid))
            return
        if uid not in self.admins: return
        chat=message['chat']['id']
        command=message.get('text','') if not message.get('forward_origin') else ''
        keyboard={'keyboard':[[{'text':'Собрать отчёт'}],[{'text':'Готово'},{'text':'Отмена'}]],'resize_keyboard':True}
        def reply(text): self.api.call('sendMessage',chat_id=chat,text=text,reply_markup=keyboard)
        if command.startswith('/start'):
            reply('Для одного сообщения просто перешли отчёт. Для нескольких нажми «Собрать отчёт», перешли текст, фото и дополнения одного участника, затем нажми «Готово». После проверки можно опубликовать общую карточку. /merge ID1 ID2 ID3 объединяет уже созданные карточки в указанном порядке. /hide ID скрывает отчёт.')
            return
        if command in ('/collect','Собрать отчёт'):
            self.store.start_collection(chat)
            reply('Собираю один отчёт. Перешли все сообщения одного участника, затем нажми «Готово». Публикации пока не будет.')
            return
        if command in ('/done','Готово'):
            if self.store.finish_collection(chat): reply('Отчёт собран. Сейчас покажу общий черновик.')
            else: reply('Пока нечего собирать. Нажми «Собрать отчёт» и перешли сообщения.')
            return
        if command in ('/cancel','Отмена'):
            self.store.finish_collection(chat,cancel=True);reply('Сборка отменена. Ничего не опубликовано.')
            return
        if command.startswith('/merge '):
            try:
                self.store.merge(command.split()[1:]);reply('Карточки объединены в черновик. Проверь его перед публикацией. Прежние карточки скрыты.')
            except ValueError: reply('Не получилось объединить. Нужны от 2 до 20 разных ID карточек одного автора в нужном порядке.')
            return
        if command=='/wishes':
            recent=self.store.public_wishes()[-10:]
            reply('Последние желания:\n\n'+'\n\n'.join(w['id']+'\n'+w['author']+': '+w['text'] for w in recent) if recent else 'Желаний пока нет.')
            return
        hidewish=re.fullmatch(r'/hidewish ([a-f0-9]{32})',command)
        if hidewish:
            reply('Желание скрыто.' if self.store.hide_wish(hidewish[1]) else 'Желание не найдено или уже скрыто.')
            return
        hide = re.fullmatch(r'/hide ([a-f0-9]{32})',message.get('text',''))
        if hide:
            with self.store.db() as db: db.execute("UPDATE posts SET status='ignored' WHERE id=?",(hide[1],))
            self.api.call('sendMessage',chat_id=message['chat']['id'],text='Карточка скрыта из галереи.')
            return
        if not message.get('forward_origin'):
            self.api.call('sendMessage',chat_id=message['chat']['id'],text='Перешли исходное сообщение через «Переслать», сохранив автора. Если Telegram скроет имя, укажу «Участник команды».')
            return
        if not message.get('photo') and not message.get('text'):
            self.api.call('sendMessage',chat_id=message['chat']['id'],text='Пока поддерживаю текст и фотографии. Видео и документы не публикуются.')
            return
        try:
            collection=self.store.collection(chat)
            self.store.ingest(message,self.api.download,collection)
            if collection: reply('Добавлено в отчёт. Перешли продолжение или нажми «Готово».')
        except ValueError:
            reply('Это сообщение другого автора. Заверши текущий отчёт кнопкой «Готово» или отмени сборку.')
    def flush(self):
        for post in self.store.pending():
            chat = int(post['source'].split(':')[0])
            with self.store.db() as db: names=[r[0] for r in db.execute('SELECT name FROM photos WHERE post=?',(post['id'],))]
            # Send a preview of the exact downloaded photos, not token-bearing URLs.
            for start in range(0,len(names),10):
                batch=[self.photo_file_id(post['id'],i) for i in range(start,min(start+10,len(names)))]
                if len(batch)>1: self.api.call('sendMediaGroup',chat_id=chat,media=[{'type':'photo','media':fid} for fid in batch])
                elif batch: self.api.call('sendPhoto',chat_id=chat,photo=batch[0])
            for start in range(0,len(post['text']),3500):
                self.api.call('sendMessage',chat_id=chat,text=post['text'][start:start+3500])
            self.api.call('sendMessage',chat_id=chat,text=('Черновик · '+post['author']+'\n\nФото: '+str(len(names))+'\nID: '+post['id']+'\nПосле подтверждения отчёт будет виден всем посетителям сайта.'),reply_markup={'inline_keyboard':[[{'text':'Опубликовать','callback_data':'pub:'+post['id']},{'text':'Не публиковать','callback_data':'skip:'+post['id']}]]})
            with self.store.db() as db: db.execute('UPDATE posts SET notified=1 WHERE id=? AND updated=?',(post['id'],post['updated']))
    def photo_file_id(self, pid, index):
        with self.store.db() as db: return db.execute('SELECT file_id FROM photos WHERE post=?',(pid,)).fetchall()[index][0]

def handler(store, media, origin, analytics_token=None):
    analytics_token=analytics_token if analytics_token is not None else os.environ.get('PARK_ANALYTICS_READ_TOKEN','')
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            path = self.path.split('?')[0]
            if path=='/api/santa/analytics/report':
                supplied=self.headers.get('Authorization','').encode('utf-8')
                if not analytics_token or not secrets.compare_digest(supplied,('Bearer '+analytics_token).encode('utf-8')):
                    self.json_response(401,{'error':'Unauthorized'}); return
                query=parse_qs(urlsplit(self.path).query)
                try: result=store.analytics_report(query.get('from',[None])[0],query.get('to',[None])[0])
                except ValueError: self.json_response(400,{'error':'Invalid date range'}); return
                self.json_response(200,result); return
            if path=='/api/santa/posts':
                visitor=parse_qs(urlsplit(self.path).query).get('visitor',[''])[0]
                body=json.dumps({'posts':store.public(visitor)},ensure_ascii=False).encode(); kind='application/json; charset=utf-8'
            elif path=='/api/santa/snowballs':
                visitor=parse_qs(urlsplit(self.path).query).get('visitor',[''])[0]
                self.json_response(200,store.snowballs_ranking(visitor)); return
            elif path=='/api/santa/bingo':
                self.json_response(200,store.bingo_stats()); return
            elif path=='/api/santa/wishes':
                self.json_response(200,{'wishes':store.public_wishes()}); return
            elif re.fullmatch(r'/api/santa/media/[a-f0-9]{32}\.jpg',path) and store.visible_photo(path.rsplit('/',1)[1]):
                file=media/path.rsplit('/',1)[1]
                if not file.is_file(): self.send_error(404); return
                body=file.read_bytes();kind='image/jpeg'
            else: self.send_error(404); return
            self.send_response(200)
            self.send_header('Content-Type',kind)
            self.send_header('Access-Control-Allow-Origin',origin)
            self.send_header('X-Content-Type-Options','nosniff')
            self.send_header('Cache-Control','no-store')
            self.send_header('Content-Length',str(len(body)))
            self.end_headers();self.wfile.write(body)
        def json_response(self, status, data):
            body=json.dumps(data,ensure_ascii=False).encode()
            self.send_response(status)
            self.send_header('Content-Type','application/json; charset=utf-8')
            self.send_header('Access-Control-Allow-Origin',origin)
            self.send_header('Cache-Control','no-store')
            self.send_header('Content-Length',str(len(body)))
            self.end_headers();self.wfile.write(body)
        def do_OPTIONS(self):
            if self.path not in ('/api/santa/reactions','/api/santa/bingo','/api/santa/wishes','/api/santa/snowballs','/api/santa/analytics/events'): self.send_error(404); return
            self.send_response(204)
            self.send_header('Access-Control-Allow-Origin',origin)
            self.send_header('Access-Control-Allow-Methods','GET, POST, OPTIONS')
            self.send_header('Access-Control-Allow-Headers','Content-Type')
            self.send_header('Access-Control-Max-Age','600')
            self.end_headers()
        def do_POST(self):
            self.connection.settimeout(10)
            if self.path not in ('/api/santa/reactions','/api/santa/bingo','/api/santa/wishes','/api/santa/snowballs','/api/santa/analytics/events'): self.json_response(404,{'error':'Not found'}); return
            if self.headers.get('Origin')!=origin: self.json_response(403,{'error':'Origin rejected'}); return
            try:
                size=int(self.headers.get('Content-Length','0'))
                if not 0<size<=2048: raise ValueError()
                if self.headers.get('Content-Type','').split(';')[0]!='application/json': raise ValueError()
                data=json.loads(self.rfile.read(size))
                if not isinstance(data,dict): raise ValueError()
                if self.path=='/api/santa/analytics/events': result=store.record_visit(data.get('id'),data.get('visitor'),data.get('session'),data.get('kind'),data.get('section'))
                elif self.path=='/api/santa/snowballs': result=store.save_snowballs(data.get('visitor'),data.get('nickname'),data.get('score'))
                elif self.path=='/api/santa/bingo': result=store.save_bingo(data.get('visitor'),data.get('selected'))
                elif self.path=='/api/santa/wishes': result={'wish':store.add_wish(data.get('id'),data.get('visitor'),data.get('text'),data.get('author',''))}
                else: result=store.react(data.get('post'),data.get('visitor'),data.get('emoji'),data.get('active'))
                self.json_response(200,result)
            except FileExistsError: self.json_response(409,{'error':'Nickname taken'})
            except LookupError: self.json_response(404,{'error':'Not available'})
            except OverflowError: self.json_response(429,{'error':'Too many requests'})
            except (ValueError,TypeError): self.json_response(400,{'error':'Invalid reaction'})
        def log_message(self, *args): pass
    return Handler

def main():
    token=os.environ.get('SANTA_BOT_TOKEN','')
    admins={int(x.strip()) for x in os.environ.get('SANTA_ADMIN_IDS','').split(',') if x.strip()}
    if not token or not admins: raise SystemExit('Set SANTA_BOT_TOKEN and SANTA_ADMIN_IDS first.')
    data=Path(os.environ.get('SANTA_DATA_DIR','./data')).resolve();data.mkdir(parents=True,exist_ok=True)
    media=data/'media';media.mkdir(exist_ok=True)
    store=Store(data/'santa.sqlite3');api=Telegram(token,media);bot=Bot(store,api,admins)
    http=ThreadingHTTPServer((os.environ.get('SANTA_HOST','127.0.0.1'),int(os.environ.get('SANTA_PORT','8091'))),handler(store,media,os.environ.get('SANTA_ALLOW_ORIGIN','https://ykudryavtseva.github.io')))
    threading.Thread(target=http.serve_forever,daemon=True).start()
    print('Santa service started',flush=True)
    while True:
        try:
            for update in api.call('getUpdates',offset=store.offset(),timeout=2,allowed_updates=['message','callback_query']):
                bot.update(update);store.offset(update['update_id']+1)
            bot.flush()
        except Exception:
            print('Telegram temporarily unavailable; retrying',flush=True);time.sleep(5)

if __name__=='__main__': main()
