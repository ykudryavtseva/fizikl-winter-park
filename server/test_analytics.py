import json,tempfile,threading,unittest
from datetime import datetime,timezone
from pathlib import Path
from unittest.mock import patch
from http.server import ThreadingHTTPServer
from urllib.request import Request,urlopen
from urllib.error import HTTPError
from santa_bot import Store,handler

class AnalyticsTest(unittest.TestCase):
 def setUp(self):self.tmp=tempfile.TemporaryDirectory();self.store=Store(Path(self.tmp.name)/'db')
 def tearDown(self):self.tmp.cleanup()
 def event(self,n,visitor='a',session='b',kind='pageview',section='park'):
  return self.store.record_visit(format(n,'032x'),visitor*32,session*32,kind,section)
 def test_counts_dates_and_dedup(self):
  first=datetime(2026,12,20,20,0,tzinfo=timezone.utc).timestamp()
  with patch('santa_bot.time.time',return_value=first):
   self.assertTrue(self.event(1)['accepted']);self.assertFalse(self.event(1)['accepted'])
   self.event(2,kind='activity',section='wish');self.event(3,kind='activity',section='bingo')
   self.event(4,visitor='c',session='d',section='wish')
  with patch('santa_bot.time.time',return_value=first+4*3600):self.event(5,session='e')
  data=self.store.analytics_report('2026-12-19','2026-12-21')
  self.assertEqual((data['browsers'],data['sessions'],data['pageviews']),(2,3,3))
  self.assertEqual(data['daily'][0]['pageviews'],0);self.assertEqual(data['daily'][1]['browsers'],2);self.assertEqual(data['daily'][2]['sessions'],1)
  self.assertEqual(data['activities']['wish'],2);self.assertEqual(data['activities']['bingo'],1)
  self.assertNotIn('a'*32,json.dumps(data));self.assertNotIn('visitor',json.dumps(data));self.assertNotIn('id',data)
 def test_validation(self):
  for args in [('bad','a'*32,'b'*32,'pageview','park'),('1'*32,'a'*32,'b'*32,'other','park'),('1'*32,'a'*32,'b'*32,'activity','park'),('1'*32,'a'*32,'b'*32,'activity','unknown')]:
   with self.assertRaises(ValueError):self.store.record_visit(*args)
  for start,end in [('bad',None),('2026-12-22','2026-12-20'),('2024-01-01','2026-12-20')]:
   with self.assertRaises(ValueError):self.store.analytics_report(start,end)
 def test_rate_limit(self):
  for i in range(120):self.event(i)
  with self.assertRaises(OverflowError):self.event(120)
  self.assertFalse(self.event(0)['accepted'])
 def test_existing_data_unchanged(self):
  self.store.add_wish('a'*32,'b'*32,'Keep this wish','Author');self.store.save_bingo('c'*32,[1,3]);self.store.save_snowballs('d'*32,'Elf',100)
  wishes=self.store.public_wishes();bingo=self.store.bingo_stats();ranking=self.store.snowballs_ranking()
  self.event(1);migrated=Store(self.store.path)
  self.assertEqual(wishes,migrated.public_wishes());self.assertEqual(bingo,migrated.bingo_stats());self.assertEqual(ranking,migrated.snowballs_ranking())
  with migrated.db() as db:columns=[r[1] for r in db.execute('PRAGMA table_info(analytics_events)')]
  self.assertEqual(columns,['id','visitor','session','kind','section','created','day'])
 def test_http_report_is_private(self):
  token='private-test-key';origin='https://ykudryavtseva.github.io'
  server=ThreadingHTTPServer(('127.0.0.1',0),handler(self.store,Path(self.tmp.name),origin,analytics_token=token));thread=threading.Thread(target=server.serve_forever);thread.start();base='http://127.0.0.1:'+str(server.server_port)+'/api/santa/analytics/'
  try:
   for header in [{},{'Authorization':'Bearer wrong'}]:
    with self.assertRaises(HTTPError) as error:urlopen(Request(base+'report',headers=header))
    self.assertEqual(error.exception.code,401)
   event=dict(id='1'*32,visitor='a'*32,session='b'*32,kind='pageview',section='park')
   with urlopen(Request(base+'events',json.dumps(event).encode(),{'Origin':origin,'Content-Type':'application/json'})) as r:self.assertTrue(json.load(r)['accepted'])
   with urlopen(Request(base+'report',headers={'Authorization':'Bearer '+token})) as r:
    self.assertEqual(r.headers['Cache-Control'],'no-store');self.assertEqual(json.load(r)['pageviews'],1)
   with urlopen(Request(base+'events',method='OPTIONS',headers={'Origin':origin})) as r:self.assertEqual(r.status,204)
   with self.assertRaises(HTTPError) as error:urlopen(Request(base+'events',json.dumps(event).encode(),{'Origin':'https://example.com','Content-Type':'application/json'}))
   self.assertEqual(error.exception.code,403)
  finally:server.shutdown();server.server_close();thread.join()

if __name__=='__main__':unittest.main()
