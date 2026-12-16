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

class ReactionTest(SantaTest):
    def published(self):
        self.bot.update({'message':self.message(text='Gift')});self.age()
        pid=self.store.pending()[0]['id'];self.callback(pid);return pid
    def test_multiple_visitors_and_retries_and_remove(self):
        pid=self.published();one='a'*32;two='b'*32
        self.store.react(pid,one,'❤️',True)
        state=self.store.react(pid,one,'❤️',True)
        self.assertEqual(state['counts']['❤️'],1)
        self.store.react(pid,two,'❤️',True)
        state=self.store.react(pid,one,'🔥',True)
        self.assertEqual(state['counts']['❤️'],2);self.assertEqual(set(state['mine']),{'❤️','🔥'})
        state=self.store.react(pid,one,'❤️',False)
        self.assertEqual(state['counts']['❤️'],1);self.assertEqual(state['mine'],['🔥'])
        state=self.store.react(pid,one,'❤️',False);self.assertEqual(state['counts']['❤️'],1)
        reopened=Store(self.store.path).public(one)[0]['reactions']
        self.assertEqual(reopened['mine'],['🔥']);self.assertEqual(reopened['counts']['❤️'],1)
        self.assertEqual(self.store.public(two)[0]['reactions']['mine'],['❤️'])
    def test_hidden_and_invalid_reactions(self):
        pid=self.published()
        for emoji in ['😎','<script>','']:
            with self.assertRaises(ValueError): self.store.react(pid,'a'*32,emoji,True)
        with self.assertRaises(ValueError): self.store.react(pid,'bad','🔥',True)
        with self.assertRaises(ValueError): self.store.react(pid,'a'*32,'🔥',1)
        self.bot.update({'message':self.message(3,text='/hide '+pid)})
        with self.assertRaises(LookupError): self.store.react(pid,'a'*32,'🔥',True)

class CollectionTest(SantaTest):
    def command(self,text,mid=90):
        msg=self.message(mid,text=text);del msg['forward_origin'];self.bot.update({'message':msg})
    def test_collection_manual_done_restart_and_order(self):
        self.command('/collect')
        self.bot.update({'message':self.message(text='First')})
        self.bot.update({'message':self.message(2,photo=[{'file_id':'pic'}])})
        self.bot.update({'message':self.message(3,text='Last')})
        self.age();self.assertEqual(self.store.pending(),[])
        reopened=Store(self.store.path);self.assertIsNotNone(reopened.collection(7))
        self.command('/done');draft=self.store.pending()[0]
        self.assertEqual(draft['text'],'First\n\nLast')
        self.assertIsNone(self.store.collection(7));self.callback(draft['id'])
        self.assertEqual(len(self.store.public()),1);self.assertEqual(len(self.store.public()[0]['photos']),1)
    def test_reject_other_author_and_cancel(self):
        self.command('/collect');self.bot.update({'message':self.message(text='First')})
        self.bot.update({'message':self.message(2,text='Other',forward_origin={'sender_user_name':'Different'})})
        self.command('/cancel');self.age();self.assertEqual(self.store.pending(),[]);self.assertEqual(self.store.public(),[])
        self.assertIsNone(self.store.collection(7))
    def test_merge_existing_cards_keeps_photos_and_reactions(self):
        ids=[]
        for mid,kw in [(1,{'text':'First'}),(2,{'photo':[{'file_id':'pic'}]}),(3,{'text':'Last'})]:
            self.bot.update({'message':self.message(mid,**kw)})
        self.age();ids=[r['id'] for r in sorted(self.store.pending(),key=lambda r:r['source'])]
        for pid in ids: self.callback(pid)
        self.store.react(ids[0],'a'*32,'❤️',True);self.store.react(ids[1],'a'*32,'❤️',True)
        self.store.merge(ids);self.assertEqual(self.store.public(),[])
        draft=self.store.pending()[0];self.assertEqual(draft['text'],'First\n\nLast')
        self.callback(draft['id']);post=self.store.public()[0]
        self.assertEqual(len(post['photos']),1);self.assertEqual(post['reactions']['counts']['❤️'],1)
    def test_merge_invalid_is_atomic(self):
        self.bot.update({'message':self.message(text='First')});self.age();pid=self.store.pending()[0]['id']
        with self.assertRaises(ValueError): self.store.merge([pid,'a'*32])
        self.assertEqual(len(self.store.pending()),1)

if __name__=='__main__': unittest.main()
