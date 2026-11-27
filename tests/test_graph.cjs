const test = require('node:test');
const assert = require('node:assert/strict');
const model = require('../static/graph-model.js');

const source = () => ({
  books: [{bookId:'a',title:'甲书',category:'文学-小说'}, {bookId:'b',title:'乙书',category:'文学-散文'}, {bookId:'c',title:'丙书',category:'科学-物理'}],
  notebooks: [], bookTags: {a:['重读','重读']},
  notesByBook: {a:[{id:'h1',bookId:'a',kind:'highlight',text:'原文 #阅读',chapter:'第一章',createdAt:1}]},
  localNotes: [{id:'l1',kind:'local',text:'随记 #阅读'}]
});

test('shared category tags join books without fabricating book-to-book edges', () => {
  const g=model.build(source());
  assert.equal(g.nodes.filter(n=>n.id==='tag:文学').length,1);
  assert.ok(g.edges.some(e=>e.source==='book:a'&&e.target==='tag:文学'));
  assert.ok(g.edges.some(e=>e.source==='book:b'&&e.target==='tag:文学'));
  assert.ok(!g.edges.some(e=>e.source==='book:a'&&e.target==='book:b'));
  assert.equal(g.nodes.find(n=>n.id==='book:a').noteCount,1);
  assert.deepEqual(g.nodes.find(n=>n.id==='book:a').localTags,['重读']);
});
test('all note types retain full content and real ownership', () => {
  const g=model.build(source());
  assert.ok(g.edges.some(e=>e.source==='book:a'&&e.target==='note:h1'));
  assert.equal(g.nodes.find(n=>n.id==='note:h1').text,'原文 #阅读');
  assert.equal(g.nodes.find(n=>n.id==='note:l1').parentTitle,'本地摘记');
  assert.equal(g.edges.filter(e=>e.target==='tag:阅读').length,2);
  assert.ok(g.edges.every(e=>g.nodes.some(n=>n.id===e.source)&&g.nodes.some(n=>n.id===e.target)));
});
test('tag search keeps related books, note search retains source and categories', () => {
  const g=model.build(source());
  const tag=model.subset(g,'文学');
  assert.ok(tag.nodes.some(n=>n.id==='book:a'));
  assert.ok(tag.nodes.some(n=>n.id==='book:b'));
  assert.ok(!tag.nodes.some(n=>n.id==='book:c'));
  const note=model.subset(g,'原文');
  assert.ok(note.nodes.some(n=>n.id==='note:h1'));
  assert.ok(note.nodes.some(n=>n.id==='book:a'));
  assert.ok(note.nodes.some(n=>n.id==='tag:小说'));
});
test('noted scope removes unread books and orphan category tags', () => {
  const g=model.subset(model.build(source()),'','noted');
  assert.deepEqual(g.nodes.filter(n=>n.kind==='book').map(n=>n.bookId),['a']);
  assert.ok(!g.nodes.some(n=>n.id==='tag:物理'));
  assert.ok(g.nodes.some(n=>n.id==='note:l1'));
});

test('RIA cards appear under their linked book with all three steps',()=>{
  const s=source();s.localNotes.push({id:'ria1',bookId:'b',kind:'local',method:'ria',text:'原文 理解 行动',excerpt:'原文',retelling:'理解',practice:'行动'});
  const g=model.build(s),note=g.nodes.find(n=>n.id==='note:ria1');
  assert.equal(note.method,'ria');
  assert.equal(note.excerpt,'原文');
  assert.equal(note.retelling,'理解');
  assert.equal(note.practice,'行动');
  assert.ok(g.edges.some(e=>e.source==='book:b'&&e.target==='note:ria1'));
});
