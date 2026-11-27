const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../demo/demo.js'),'utf8');
function demo(store=new Map()){
  let networkCalls=0;
  const element=()=>({append(){},after(){},className:'',textContent:'',title:''});
  const dialog={querySelectorAll(){return[];},querySelector(){return element();}};
  const context={Response,URL,Intl,Date,Math,JSON,localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)},location:{href:'https://example.github.io/ReadingDesk/',origin:'https://example.github.io'},document:{createElement:element,querySelector:s=>s==='#settings-dialog'?dialog:element()},window:{fetch:async()=>{networkCalls++;throw Error('unexpected network request');}}};
  vm.runInNewContext(source,context);
  const call=(path,body)=>context.window.fetch(path,body?{method:'POST',body:JSON.stringify(body)}:{});
  return{call,networkCalls:()=>networkCalls,store};
}
test('public demo is self-contained and rejects connection credentials without network access',async()=>{
  const d=demo();const data=await(await d.call('/api/state')).json();
  assert.equal(data.books.length,24);assert.ok(data.books.every(b=>b.bookId.startsWith('demo-')));
  assert.ok(data.books.every(b=>b.cover.startsWith('./covers/')));
  assert.equal((await d.call('/api/connect',{apiKey:'wrk-DEMO_ONLY'})).status,400);
  assert.equal(d.networkCalls(),0);assert.equal(JSON.stringify(data).includes('apiKey'),false);
});
test('demo RIA validation and browser persistence preserve all three steps',async()=>{
  const d=demo();assert.equal((await d.call('/api/notes',{method:'ria',excerpt:'only R'})).status,400);
  const body={method:'ria',bookId:'demo-1',excerpt:'a passage',retelling:'my understanding',practice:'tomorrow at nine'};
  assert.equal((await d.call('/api/notes',body)).status,200);
  const reloaded=demo(d.store);const data=await(await reloaded.call('/api/state')).json();
  const note=data.localNotes.at(-1);for(const key of ['excerpt','retelling','practice'])assert.equal(note[key],body[key]);
  assert.equal(note.bookId,'demo-1');assert.equal(d.networkCalls(),0);
});
test('demo rejects invalid tags and keeps valid tags after reload',async()=>{
  const d=demo();assert.equal((await d.call('/api/book-tags',{bookId:'not-a-book',tags:['tag']})).status,400);
  await d.call('/api/book-tags',{bookId:'demo-1',tags:[' #学习 ','学习','实践']});
  const data=await(await demo(d.store).call('/api/state')).json();assert.deepEqual(data.bookTags['demo-1'],['学习','实践']);
});
