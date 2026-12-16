import tempfile, time, unittest
from pathlib import Path
from santa_bot import Store, Bot

class FakeAPI:
    def __init__(self): self.calls=[];self.downloads=[]
    def call(self, method, **kw): self.calls.append((method,kw));return True
    def download(self, fid, name): self.downloads.append((fid,name))

class SantaTest(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.store=Store(Path(self.tmp.name)/'db');self.api=FakeAPI();self.bot=Bot(self.store,self.api,{7})
    def tearDown(self): self.tmp.cleanup()
    def message(self, mid=1, **kw):
        return {'chat':{'id':7,'type':'private'},'from':{'id':7},'message_id':mid,'forward_origin':{'type':'hidden_user','sender_user_name':'Sender'},**kw}
    def age(self):
        with self.store.db() as db: db.execute('UPDATE posts SET updated=?',(time.time()-10,))
    def callback(self,pid,uid=7,action='pub'):
        self.bot.update({'callback_query':{'id':'c','from':{'id':uid},'message':{'chat':{'type':'private'}},'data':action+':'+pid}})
    def test_album_is_single_draft_then_public_and_hidden(self):
        self.bot.update({'message':self.message(media_group_id='a',caption='<b>Thanks</b>',photo=[{'file_id':'one'}])})
        self.bot.update({'message':self.message(2,media_group_id='a',photo=[{'file_id':'two'}])})
        self.assertEqual(self.store.public(),[])
        self.age();self.bot.flush()
        drafts=self.store.pending();self.assertEqual(drafts,[])
        with self.store.db() as db: rows=db.execute('SELECT * FROM posts').fetchall()
        self.assertEqual(len(rows),1);pid=rows[0]['id']
        self.assertEqual(self.api.calls[0][0],'sendMediaGroup')
        self.assertEqual([x['media'] for x in self.api.calls[0][1]['media']],['one','two'])
        self.callback(pid,uid=9);self.assertEqual(self.store.public(),[])
        self.callback(pid);post=self.store.public()[0]
        self.assertEqual(post['text'],'<b>Thanks</b>');self.assertEqual(post['author'],'Sender');self.assertEqual(len(post['photos']),2)
        self.assertTrue(self.store.visible_photo(post['photos'][0]))
        self.bot.update({'message':self.message(3,text='/hide '+pid)})
        self.assertEqual(self.store.public(),[]);self.assertFalse(self.store.visible_photo(post['photos'][0]))
    def test_duplicates_and_skip(self):
        msg=self.message(text='Hello')
        self.bot.update({'message':msg});self.bot.update({'message':msg});self.age()
        pid=self.store.pending()[0]['id'];self.callback(pid,action='skip');self.callback(pid)
        self.assertEqual(self.store.public(),[])
        with self.store.db() as db: self.assertEqual(db.execute('SELECT count(*) FROM posts').fetchone()[0],1)
    def test_reject_unknown_and_group_and_unforwarded(self):
        msg=self.message(text='Hi');msg['from']['id']=8
        self.bot.update({'message':msg});msg=self.message(text='Hi');msg['chat']['type']='supergroup'
        self.bot.update({'message':msg});msg=self.message(text='Hi');del msg['forward_origin']
        self.bot.update({'message':msg});self.age();self.assertEqual(self.store.pending(),[])
    def test_offset_survives_restart(self):
        self.store.offset(42);self.assertEqual(Store(self.store.path).offset(),42)
    def test_normal_author(self):
        self.bot.update({'message':self.message(text='Thanks',forward_origin={'type':'user','sender_user':{'first_name':'A','last_name':'B'}})})
        self.age();self.assertEqual(self.store.pending()[0]['author'],'A B')

if __name__=='__main__': unittest.main()
