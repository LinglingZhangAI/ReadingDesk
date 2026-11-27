import copy
import importlib.util
import os
from pathlib import Path
import tempfile
import threading
import json
import urllib.request
import urllib.error
import unittest
from unittest.mock import patch

TMP = tempfile.TemporaryDirectory()
os.environ['READING_DESK_DATA'] = TMP.name
spec = importlib.util.spec_from_file_location('desk', Path(__file__).parents[1] / 'server.py')
desk = importlib.util.module_from_spec(spec)
spec.loader.exec_module(desk)

class SyncTests(unittest.TestCase):
    def setUp(self):
        desk.DATA = {'books': [], 'notebooks': [], 'notesByBook': {}, 'progress': {}, 'fingerprints': {}, 'localNotes': [], 'stats': {}, 'lastSync': None, 'lastFullSync': 0}
        desk.STATUS = {'phase': 'idle'}
        desk.BOOK_TAGS = {}

    def test_notebook_pages_use_last_sort(self):
        with patch.object(desk, 'gateway', side_effect=[{'books':[{'bookId':'a','sort':30}], 'totalNoteCount':8, 'hasMore':1}, {'books':[{'bookId':'b','sort':20}], 'hasMore':0}]) as call:
            books,total=desk.all_notebooks()
            self.assertEqual([b['bookId'] for b in books],['a','b'])
            self.assertEqual(total,8)
            self.assertEqual(call.call_args_list[1].kwargs,{'count':100,'lastSort':30})

    def test_invalid_cursor_does_not_loop(self):
        with patch.object(desk, 'gateway', return_value={'books':[{'bookId':'a','sort':1}], 'hasMore':1}):
            with self.assertRaisesRegex(ValueError,'游标异常'):
                desk.all_notebooks()

    def test_both_note_types_and_review_pagination(self):
        pages=[{'updated':[{'bookmarkId':'h','markText':'原文','chapterUid':2,'type':1},{'bookmarkId':'bookmark','type':0}], 'chapters':[{'chapterUid':2,'title':'第一章'}]}, {'reviews':[{'review':{'reviewId':'r','content':'想法','abstract':'原文'}}], 'hasMore':1,'synckey':12}, {'reviews':[{'review':{'reviewId':'r','content':'想法'}},{'review':{'reviewId':'s','content':'书评'}}], 'hasMore':0}]
        with patch.object(desk,'gateway',side_effect=pages) as call:
            notes=desk.book_notes('a')
            self.assertEqual(len(notes),3)
            self.assertEqual(notes[0]['chapter'],'第一章')
            self.assertEqual(call.call_args_list[2].kwargs,{'bookid':'a','count':100,'synckey':12})

    def test_shelf_count_includes_audio_and_articles(self):
        rows=desk.normalize_shelf({'books':[{'bookId':123}], 'albums':[{'albumInfo':{'albumId':456,'name':'听书'}}], 'mp':{'entry':1}})
        self.assertEqual(len(rows),3)
        self.assertEqual([b['type'] for b in rows],['ebook','audio','articles'])

    def fixture_gateway(self,api,**params):
        if api=='/shelf/sync':
            return {'books':[{'bookId':'a','title':'测试书','readUpdateTime':1}]}
        if api=='/user/notebooks':
            return {'books':[{'bookId':'a','sort':9,'noteCount':1,'reviewCount':0,'bookmarkCount':2}], 'totalNoteCount':3}
        if api=='/book/bookmarklist':
            return {'updated':[{'bookmarkId':'h','type':1,'markText':'新的划线'}]}
        if api=='/review/list/mine':
            return {'reviews':[]}
        if api=='/book/getprogress':
            return {'book':{'progress':1}}
        return {'totalReadTime':3600,'readDays':1}

    def test_incremental_sync_and_deleted_notes(self):
        desk.DATA['notesByBook']['a']=[{'id':'old','text':'已删除'}]
        with patch.object(desk,'gateway',side_effect=self.fixture_gateway) as call, patch.object(desk.time,'sleep'):
            desk.sync_once()
            self.assertEqual([n['id'] for n in desk.DATA['notesByBook']['a']],['highlight:h'])
            self.assertEqual(desk.DATA['progress']['a']['progress'],1)
            self.assertEqual(desk.STATUS['phase'],'ready')
            call.reset_mock()
            desk.sync_once()
            self.assertNotIn('/book/bookmarklist',[c.args[0] for c in call.call_args_list])
            self.assertNotIn('/book/getprogress',[c.args[0] for c in call.call_args_list])
        self.assertEqual(desk.read_json('data.json',{})['notesByBook']['a'][0]['text'],'新的划线')

    def test_failed_book_preserves_content_and_retries(self):
        desk.DATA['notesByBook']['a']=[{'id':'saved','text':'上次成功内容'}]
        def failure(api,**params):
            if api=='/book/bookmarklist':
                raise ValueError('网络中断')
            return self.fixture_gateway(api,**params)
        with patch.object(desk,'gateway',side_effect=failure),patch.object(desk.time,'sleep'):
            desk.sync_once()
        self.assertEqual(desk.STATUS['phase'],'partial')
        self.assertIsNone(desk.DATA['lastSync'])
        self.assertEqual(desk.DATA['notesByBook']['a'][0]['id'],'saved')
        with patch.object(desk,'gateway',side_effect=self.fixture_gateway),patch.object(desk.time,'sleep'):
            desk.sync_once()
        self.assertEqual(desk.STATUS['phase'],'ready')
        self.assertIsNotNone(desk.DATA['lastSync'])

    def test_secret_is_not_returned(self):
        desk.CONFIG['apiKey']='wrk-TEST_SECRET'
        self.assertNotIn('TEST_SECRET',str(desk.public_state()))

    def test_book_tags_validate_and_persist(self):
        desk.DATA['books'] = [{'bookId': 'a'}]
        httpd = desk.ThreadingHTTPServer(('127.0.0.1', 0), desk.Handler)
        port = httpd.server_address[1]
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()
        try:
            with patch.object(desk, 'PORT', port):
                def send(payload):
                    request = urllib.request.Request('http://127.0.0.1:%s/api/book-tags' % port,
                        data=json.dumps(payload).encode(), headers={'X-Reading-Desk':'1','Content-Type':'application/json'})
                    return json.load(urllib.request.urlopen(request, timeout=3))
                self.assertTrue(send({'bookId':'a','tags':['#重读','重读','  个人成长  ']})['ok'])
                self.assertEqual(desk.read_json('book-tags.json', {}), {'a':['重读','个人成长']})
                self.assertEqual(desk.public_state()['bookTags']['a'], ['重读','个人成长'])
                with self.assertRaises(urllib.error.HTTPError) as e:
                    send({'bookId':'missing','tags':['测试']})
                self.assertEqual(e.exception.code,400)
                with self.assertRaises(urllib.error.HTTPError):
                    send({'bookId':'a','tags':['a'*41]})
        finally:
            httpd.shutdown()
            httpd.server_close()

    def test_ria_card_requires_three_steps_and_keeps_book_link(self):
        desk.DATA['books'] = [{'bookId':'a'}]
        httpd = desk.ThreadingHTTPServer(('127.0.0.1', 0), desk.Handler)
        port = httpd.server_address[1]
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        try:
            with patch.object(desk, 'PORT', port):
                def send(payload):
                    request = urllib.request.Request('http://127.0.0.1:%s/api/notes' % port,
                        data=json.dumps(payload).encode(),headers={'X-Reading-Desk':'1','Content-Type':'application/json'})
                    return json.load(urllib.request.urlopen(request,timeout=3))
                payload={'method':'ria','bookId':'a','excerpt':'精华原文','retelling':'自己的理解','practice':'明天进行一次实践'}
                self.assertTrue(send(payload)['ok'])
                note=desk.read_json('data.json',{})['localNotes'][0]
                self.assertEqual(note['method'],'ria')
                self.assertEqual(note['bookId'],'a')
                self.assertEqual(note['practice'],'明天进行一次实践')
                self.assertIn('自己的理解',note['text'])
                with self.assertRaises(urllib.error.HTTPError):
                    send({**payload,'practice':''})
                with self.assertRaises(urllib.error.HTTPError):
                    send({**payload,'bookId':'missing'})
                self.assertEqual(len(desk.DATA['localNotes']),1)
        finally:
            httpd.shutdown()
            httpd.server_close()

if __name__=='__main__':
    unittest.main()
