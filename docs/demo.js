/* Standalone Pages demo. All sample books, authors and notes are fictional. */
(() => {
  const storageKey = 'readingdesk-public-demo-v1';
  const now = Math.floor(Date.now() / 1000);
  const month = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit'}).format(new Date());
  const day = Number(new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Shanghai',day:'numeric'}).format(new Date()));
  const stamp = d => Date.parse(`${month}-${String(d).padStart(2,'0')}T20:00:00+08:00`) / 1000;
  const titles = ['专注的练习','把想法写下来','重新理解学习','日常的设计','时间的形状','观察的艺术','慢慢建立习惯','提问与发现','与自己对话','信息的秩序','从问题出发','走进自然','阅读的回声','给生活留白','行动的小径','思考的纹理','看见连接','空间与记忆','城市漫步','创造的日常','有意识的选择','一页一世界','认识复杂性','记录与回望'];
  const categories = ['学习方法','写作表达','个人成长','设计观察','时间管理','自然人文'];
  const fragments = [
    ['把注意力交给一件具体的事，让每次练习都有清晰的起点和终点。','先减少切换，再延长专注的时间。把任务缩小到现在就能开始的程度。 #专注'],
    ['记录并不只是保存想法，也是给想法一个继续生长的地方。','每次读完一章，用三句话写下自己的理解，再补一个日常中的例子。 #写作'],
    ['知识之间的连接，往往发生在把问题放回真实情境的时候。','把书里的观点与最近一次工作复盘联系起来，寻找可以验证的步骤。 #实践'],
    ['观察从放慢判断开始：先描述自己看见了什么，再讨论它意味着什么。','这周散步时记录三个以前忽略的细节，试着用文字还原它们。 #观察'],
    ['给下一步行动一个明确的时间，会比一个很大的愿望更容易开始。','明晚八点，留出二十分钟整理本周的读书卡。 #习惯'],
    ['让问题引导阅读，让行动帮助检验理解。','本次阅读要回答的问题是：我能如何让下一次学习更有效？ #学习']
  ];
  const books = titles.map((title,i) => ({bookId:`demo-${i+1}`,title,author:`阅读工坊 · 示例作者 ${String(i+1).padStart(2,'0')}`,type:'ebook',category:categories[i%categories.length],cover:`./covers/${i+1}.svg`,finishReading:i%4===0?1:0,readUpdateTime:i>19?0:now-i*86400,isTop:i===0?1:0}));
  const notesByBook = Object.fromEntries(books.map((book,i) => [book.bookId,Array.from({length:i>19?0:3+i%3},(_,j) => ({id:`demo-note-${i}-${j}`,bookId:book.bookId,kind:j%3===2?'review':'highlight',text:fragments[(i+j)%fragments.length][j%3===2?1:0],quote:j%3===2?fragments[(i+j)%fragments.length][0]:'',chapter:['第一章 · 从一个问题开始','第二章 · 看见新的连接','第三章 · 把理解带进行动'][j%3],createdAt:now-i*86400-j*1800}))]));
  const notebooks = books.map(book => ({bookId:book.bookId,book:{...book,categories:[{title:book.category}]},noteCount:notesByBook[book.bookId].filter(n=>n.kind==='highlight').length,reviewCount:notesByBook[book.bookId].filter(n=>n.kind==='review').length,bookmarkCount:0,markedStatus:book.finishReading,sort:book.readUpdateTime}));
  const dailyReadTimes = Object.fromEntries(Array.from({length:day},(_,i)=>[stamp(i+1),i%5===2?0:900+(i*487)%3300]));
  const totalReadTime=Object.values(dailyReadTimes).reduce((sum,n)=>sum+n,0),readDays=Object.values(dailyReadTimes).filter(Boolean).length;
  const monthly={dailyReadTimes,totalReadTime,readDays,dayAverageReadTime:Math.floor(totalReadTime/day),compare:.18,readLongest:books.slice(0,5).map((book,i)=>({book,readTime:7200-i*950}))};
  const sampleCard={id:'demo-ria',kind:'local',method:'ria',bookId:books[0].bookId,createdAt:now-600,excerpt:fragments[0][0],retelling:'专注可以从一个小任务开始。减少任务切换，比单纯延长工作时间更有帮助。',practice:'明天早上 9 点，关闭通知，用 25 分钟完成一张读书卡，结束后记录完成情况。'};
  sampleCard.text=`R · 精华摘抄\n${sampleCard.excerpt}\n\nI · 我的复述\n${sampleCard.retelling}\n\nA · 实践与下一步\n${sampleCard.practice}`;
  const data={books,notebooks,notesByBook,progress:Object.fromEntries(books.map((b,i)=>[b.bookId,{progress:b.finishReading?100:i>19?0:18+(i*13)%79,recordReadingTime:i>19?0:1800+i*360,updateTime:b.readUpdateTime}])),bookTags:{'demo-1':['专注','实践'],'demo-3':['学习']},localNotes:[sampleCard],stats:{monthly,overall:{registTime:now-3*31557600,totalReadTime:1680000,readDays:186}},months:{[month]:monthly},shelfCount:books.length,totalNoteCount:Object.values(notesByBook).flat().length,lastSync:now,revision:1,connected:true,interval:300,status:{phase:'ready',message:'示例数据已就绪',completed:books.length,total:books.length,error:null}};
  try{const saved=JSON.parse(localStorage.getItem(storageKey)||'null');if(saved){if(Array.isArray(saved.localNotes))data.localNotes=saved.localNotes;if(saved.bookTags&&typeof saved.bookTags==='object')data.bookTags=saved.bookTags;if([300,3600,86400].includes(saved.interval))data.interval=saved.interval;}}catch{}
  const save=()=>{data.revision++;try{localStorage.setItem(storageKey,JSON.stringify({localNotes:data.localNotes,bookTags:data.bookTags,interval:data.interval}));}catch{}};
  const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
  const originalFetch=window.fetch.bind(window);
  window.fetch=async(input,options={})=>{
    const url=new URL(typeof input==='string'?input:input.url,location.href);
    if(!url.pathname.startsWith('/api/'))return originalFetch(input,options);
    if(url.origin!==location.origin)return json({error:'演示不支持跨站接口'},400);
    const path=url.pathname,post=(options.method||'GET').toUpperCase()==='POST';
    let payload={};try{if(options.body)payload=JSON.parse(options.body);}catch{return json({error:'无效的请求'},400);}
    if(!post){
      if(path==='/api/state')return json(data);
      if(path==='/api/export'){const exported={...data};delete exported.connected;delete exported.status;delete exported.revision;return json(exported);}
      if(path==='/api/month')return json(data.months[url.searchParams.get('month')]||{dailyReadTimes:{}});
      return json({error:'演示接口不存在'},404);
    }
    if(path==='/api/connect')return json({error:'在线演示使用虚构数据。请下载源码在本机连接微信读书。'},400);
    if(path==='/api/sync'){data.lastSync=now;save();return json({ok:true});}
    if(path==='/api/settings'){
      if(![300,3600,86400].includes(payload.interval))return json({error:'不支持的同步频率'},400);
      data.interval=payload.interval;save();return json({ok:true});
    }
    if(path==='/api/book-tags'){
      if(!books.some(b=>b.bookId===payload.bookId)||!Array.isArray(payload.tags)||payload.tags.length>20||payload.tags.some(t=>typeof t!=='string'||t.length>40))return json({error:'无效的书籍或标签'},400);
      data.bookTags[payload.bookId]=[...new Set(payload.tags.map(t=>t.trim().replace(/^#+/,'').trim()).filter(Boolean))];save();return json({ok:true});
    }
    if(path==='/api/notes'){
      if(payload.method!=='ria'||['excerpt','retelling','practice'].some(k=>typeof payload[k]!=='string'||!payload[k].trim()||payload[k].length>10000))return json({error:'请填写完整的 RIA 三个环节，每项最多 10000 字'},400);
      if(payload.bookId&&!books.some(b=>b.bookId===payload.bookId))return json({error:'没有找到关联书籍'},400);
      const fields=Object.fromEntries(['excerpt','retelling','practice'].map(k=>[k,payload[k].trim()]));
      data.localNotes.push({id:'local:'+Date.now()+':'+Math.random().toString(36).slice(2),kind:'local',method:'ria',bookId:payload.bookId||'',createdAt:Date.now()/1000,...fields,text:`R · 精华摘抄\n${fields.excerpt}\n\nI · 我的复述\n${fields.retelling}\n\nA · 实践与下一步\n${fields.practice}`});save();return json({ok:true});
    }
    return json({error:'演示接口不存在'},404);
  };
  const badge=document.createElement('span');badge.className='demo-badge';badge.textContent='互动演示 · 虚构数据';badge.title='书籍、作者、笔记和统计均为示例；读书卡仅保存在此浏览器。';document.querySelector('.active-tab').append(badge);
  const dialog=document.querySelector('#settings-dialog');
  for(const element of dialog.querySelectorAll('[for="api-key"],#api-key,[type="submit"],.field-help'))element.hidden=true;
  const explanation=document.createElement('p');explanation.className='demo-explanation';explanation.textContent='这是使用虚构数据的互动演示。读书卡和标签仅保存在当前浏览器；同步按钮用于体验界面。下载源码并在本机运行后，可连接自己的微信读书账号。';dialog.querySelector('.account-card').after(explanation);
})();
