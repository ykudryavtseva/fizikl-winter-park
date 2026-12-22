import json,sqlite3,tempfile,threading,unittest
from pathlib import Path
from http.server import ThreadingHTTPServer
from urllib.request import Request,urlopen
from urllib.error import HTTPError
from santa_bot import Store,handler

class SnowballsTest(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.store=Store(Path(self.tmp.name)/'db')
    def tearDown(self): self.tmp.cleanup()
    def test_best_score_and_one_row(self):
        self.assertEqual(self.store.snowballs_ranking()['leaders'],[])
        self.assertTrue(self.store.save_snowballs('a'*32,'Elf',100)['improved'])
        self.assertFalse(self.store.save_snowballs('a'*32,'Elf',50)['improved'])
        self.assertEqual(self.store.snowballs_ranking('a'*32)['mine']['score'],100)
        self.assertTrue(self.store.save_snowballs('a'*32,'Elf',150)['improved'])
        self.assertEqual(len(self.store.snowballs_ranking()['leaders']),1)
    def test_rank_and_stable_ties(self):
        self.store.save_snowballs('a'*32,'One',100);self.store.save_snowballs('b'*32,'Two',100)
        self.store.save_snowballs('a'*32,'One',90)
        self.assertEqual(self.store.snowballs_ranking('a'*32)['mine']['rank'],1)
        self.store.save_snowballs('b'*32,'Two',200)
        self.assertEqual(self.store.snowballs_ranking('b'*32)['mine']['rank'],1)
    def test_nickname_conflict_and_rename(self):
        self.store.save_snowballs('a'*32,'Elf',100)
        with self.assertRaises(FileExistsError):self.store.save_snowballs('b'*32,'  ELF ',200)
        self.store.save_snowballs('a'*32,'Renamed',20)
        mine=self.store.snowballs_ranking('a'*32)['mine'];self.assertEqual(mine['nickname'],'Renamed');self.assertEqual(mine['score'],100)
        self.assertEqual(len(self.store.snowballs_ranking()['leaders']),1)
    def test_validation(self):
        for score in [True,-1,10001,1.5,'100',None]:
            with self.assertRaises(ValueError):self.store.save_snowballs('a'*32,'Elf',score)
        for name in ['x','x'*25,'  ','a\x00b',None]:
            with self.assertRaises(ValueError):self.store.save_snowballs('a'*32,name,100)
        with self.assertRaises(ValueError):self.store.save_snowballs('bad','Elf',100)
        self.assertEqual(self.store.snowballs_ranking()['leaders'],[])
    def test_privacy_and_persistence(self):
        self.store.save_snowballs('a'*32,'Elf',100)
        data=Store(self.store.path).snowballs_ranking('a'*32)
        self.assertEqual(data['mine']['score'],100)
        self.assertNotIn('visitor',json.dumps(data));self.assertNotIn('a'*32,json.dumps(data))
    def test_existing_data_preserved(self):
        self.store.add_wish('a'*32,'b'*32,'Keep this wish','Author');self.store.save_bingo('c'*32,[1,3])
        wishes=self.store.public_wishes();bingo=self.store.bingo_stats()
        migrated=Store(self.store.path);migrated.save_snowballs('d'*32,'Elf',100)
        self.assertEqual(migrated.public_wishes(),wishes);self.assertEqual(migrated.bingo_stats(),bingo)
    def test_http_and_cors(self):
        origin='https://ykudryavtseva.github.io';server=ThreadingHTTPServer(('127.0.0.1',0),handler(self.store,Path(self.tmp.name),origin))
        thread=threading.Thread(target=server.serve_forever);thread.start();base='http://127.0.0.1:'+str(server.server_port)+'/api/santa/snowballs'
        try:
            with urlopen(base) as r:self.assertEqual(json.load(r)['leaders'],[]);self.assertEqual(r.headers['Access-Control-Allow-Origin'],origin)
            with urlopen(Request(base,method='OPTIONS',headers={'Origin':origin})) as r:self.assertEqual(r.status,204)
            data=json.dumps(dict(visitor='a'*32,nickname='Elf',score=100)).encode()
            with urlopen(Request(base,data,{'Content-Type':'application/json','Origin':origin})) as r:self.assertEqual(json.load(r)['mine']['score'],100)
            with self.assertRaises(HTTPError) as error:urlopen(Request(base,data,{'Content-Type':'application/json','Origin':'https://example.com'}))
            self.assertEqual(error.exception.code,403)
            data=json.dumps(dict(visitor='b'*32,nickname='ELF',score=200)).encode()
            with self.assertRaises(HTTPError) as error:urlopen(Request(base,data,{'Content-Type':'application/json','Origin':origin}))
            self.assertEqual(error.exception.code,409)
        finally:server.shutdown();server.server_close();thread.join()

if __name__=='__main__':unittest.main()
