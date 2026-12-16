import json, tempfile, threading, unittest
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from http.server import ThreadingHTTPServer
from santa_bot import Store,handler

class SharedStoreTest(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.store=Store(Path(self.tmp.name)/'db')
    def tearDown(self): self.tmp.cleanup()
    def test_bingo_empty_update_and_aggregate(self):
        self.assertEqual(self.store.bingo_stats()['participants'],0)
        self.store.save_bingo('a'*32,[1,3]);self.store.save_bingo('b'*32,[3])
        stats=self.store.bingo_stats();self.assertEqual(stats['participants'],2);self.assertEqual(stats['counts']['1'],1);self.assertEqual(stats['counts']['3'],2)
        self.store.save_bingo('a'*32,[4]);stats=self.store.bingo_stats();self.assertEqual(stats['participants'],2);self.assertEqual(stats['counts']['1'],0);self.assertEqual(stats['counts']['3'],1)
        self.store.save_bingo('c'*32,[]);self.assertEqual(self.store.bingo_stats()['participants'],3)
        self.assertNotIn('visitor',json.dumps(stats));self.assertNotIn('selected',json.dumps(stats))
        self.assertEqual(Store(self.store.path).bingo_stats()['participants'],3)
    def test_bingo_invalid(self):
        for cards in [[True],[999],[1,1],'1',None]:
            with self.assertRaises(ValueError): self.store.save_bingo('a'*32,cards)
        with self.assertRaises(ValueError): self.store.save_bingo('bad',[1])
        self.assertEqual(self.store.bingo_stats()['participants'],0)
    def test_wish_immediate_idempotent_anonymous_hidden(self):
        wish=self.store.add_wish('a'*32,'b'*32,'  More   joy  ','')
        self.assertEqual(wish['author'],'Анонимно');self.assertEqual(wish['text'],'More joy')
        self.store.add_wish('a'*32,'b'*32,'More joy','');self.assertEqual(len(self.store.public_wishes()),1)
        with self.assertRaises(ValueError): self.store.add_wish('a'*32,'b'*32,'Different','')
        self.assertNotIn('visitor',self.store.public_wishes()[0]);self.assertEqual(len(Store(self.store.path).public_wishes()),1)
        self.assertTrue(self.store.hide_wish('a'*32));self.assertEqual(self.store.public_wishes(),[])
        with self.assertRaises(LookupError): self.store.add_wish('a'*32,'b'*32,'More joy','')
    def test_wish_bounds_and_rate(self):
        for text in ['x','x'*221,'   ',None]:
            with self.assertRaises(ValueError): self.store.add_wish('a'*32,'b'*32,text,'Name')
        for i in range(10): self.store.add_wish(format(i,'032x'),'b'*32,'Wish '+str(i),'Name')
        with self.assertRaises(OverflowError): self.store.add_wish('f'*32,'b'*32,'Too much','Name')

class SharedHTTPTest(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.store=Store(Path(self.tmp.name)/'db');self.origin='https://ykudryavtseva.github.io'
        self.server=ThreadingHTTPServer(('127.0.0.1',0),handler(self.store,Path(self.tmp.name),self.origin));self.thread=threading.Thread(target=self.server.serve_forever);self.thread.start()
        self.base='http://127.0.0.1:'+str(self.server.server_address[1])+'/api/santa/'
    def tearDown(self): self.server.shutdown();self.thread.join();self.server.server_close();self.tmp.cleanup()
    def call(self,path,data=None,origin=None,method=None):
        headers={'Origin':origin or self.origin}
        if data is not None: headers['Content-Type']='application/json'
        request=Request(self.base+path,data=None if data is None else json.dumps(data).encode(),headers=headers,method=method)
        with urlopen(request) as response: return response.status,response.headers,response.read()
    def test_http_new_routes_and_preflight(self):
        status,headers,_=self.call('wishes',method='OPTIONS');self.assertEqual(status,204);self.assertEqual(headers['Access-Control-Allow-Origin'],self.origin)
        payload={'id':'a'*32,'visitor':'b'*32,'text':'Wish for peace','author':'Alice'}
        self.call('wishes',payload);self.assertEqual(len(json.loads(self.call('wishes')[2])['wishes']),1)
        self.call('bingo',{'visitor':'a'*32,'selected':[1]});self.assertEqual(json.loads(self.call('bingo')[2])['participants'],1)
        with self.assertRaises(HTTPError) as err: self.call('bingo',{'visitor':'a'*32,'selected':[1]},origin='https://bad.example')
        self.assertEqual(err.exception.code,403)
        with self.assertRaises(HTTPError) as err: self.call('bingo',{'visitor':'a'*32,'selected':[999]})
        self.assertEqual(err.exception.code,400)

if __name__=='__main__': unittest.main()
