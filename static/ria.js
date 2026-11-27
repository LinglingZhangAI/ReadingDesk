(() => {
  const composer=document.querySelector('.ria-composer');
  const fields={excerpt:document.querySelector('#ria-excerpt'),retelling:document.querySelector('#ria-retelling'),practice:document.querySelector('#ria-practice')};
  const picker=document.querySelector('#ria-book-search'),results=document.querySelector('#ria-book-results'),clear=document.querySelector('#ria-clear-book');
  const key='readingdesk-ria-draft';let selectedBook='',data={books:[],localNotes:[]};
  function draft(){try{localStorage.setItem(key,JSON.stringify({bookId:selectedBook,bookTitle:picker.value,heights:Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,parseFloat(v.style.height)||0])),...Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value]))}));}catch{}}
  function open(){const right=document.querySelector('.right-panel');if(getComputedStyle(right).display==='none')right.classList.add('ria-open');fields.excerpt.focus();}
  function choose(id){selectedBook=id;picker.value=data.books.find(b=>b.bookId===id)?.title||'';clear.hidden=!id;results.hidden=true;draft();}
  function searchBooks(){const q=picker.value.trim().toLocaleLowerCase();const rows=data.books.filter(b=>!q||`${b.title} ${b.author||''}`.toLocaleLowerCase().includes(q)).sort((a,b)=>(b.readUpdateTime||0)-(a.readUpdateTime||0)).slice(0,8);results.innerHTML=rows.map(b=>`<button type="button" role="option" data-ria-book="${esc(b.bookId)}"><span>${esc(b.title)}</span><small>${esc(b.author||'')}</small></button>`).join('')||'<p>没有找到相关书籍</p>';results.hidden=false;}
  picker.addEventListener('focus',searchBooks);
  picker.addEventListener('input',()=>{selectedBook='';clear.hidden=!picker.value;searchBooks();draft();});
  picker.addEventListener('keydown',e=>{if(e.key==='Escape'){results.hidden=true;e.stopPropagation();}if(e.key==='ArrowDown'){e.preventDefault();results.querySelector('button')?.focus();}});
  results.addEventListener('keydown',e=>{const buttons=[...results.querySelectorAll('button')],index=buttons.indexOf(document.activeElement);if(['ArrowDown','ArrowUp','Escape'].includes(e.key)){e.preventDefault();if(e.key==='Escape'){results.hidden=true;picker.focus();}else buttons[Math.max(0,Math.min(buttons.length-1,index+(e.key==='ArrowDown'?1:-1)))]?.focus();}});
  results.addEventListener('click',e=>{const row=e.target.closest('[data-ria-book]');if(row){choose(row.dataset.riaBook);fields.excerpt.focus();}});
  clear.addEventListener('click',()=>{choose('');picker.focus();});
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('.ria-book-picker'))results.hidden=true;});
  Object.values(fields).forEach(field=>field.addEventListener('input',draft));
  for(const [name,field] of Object.entries(fields)){
    const handle=document.createElement('div');handle.className='ria-field-resizer';handle.tabIndex=0;handle.setAttribute('role','separator');handle.setAttribute('aria-orientation','horizontal');handle.setAttribute('aria-label','调整'+({excerpt:'精华摘抄',retelling:'我的复述',practice:'实践计划'}[name])+'高度');handle.title='拖动调整输入框高度；双击恢复默认';field.after(handle);let drag=null;
    function resize(value){const height=Math.max(54,Math.min(Math.max(260,innerHeight*.8),value));field.style.maxHeight='none';field.style.height=Math.round(height)+'px';handle.setAttribute('aria-valuenow',String(Math.round(height)));if(drag){const right=document.querySelector('.right-panel'),room=Math.max(300,right.clientHeight-110);composer.style.setProperty('--ria-height',Math.min(room,Math.max(300,drag.cardHeight+height-drag.height))+'px');composer.classList.add('ria-sized');}}
    handle.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();drag={y:e.clientY,height:field.getBoundingClientRect().height,cardHeight:composer.getBoundingClientRect().height};handle.setPointerCapture(e.pointerId);document.body.classList.add('is-resizing-vertical');});
    handle.addEventListener('pointermove',e=>{if(drag)resize(drag.height+e.clientY-drag.y);});
    const finish=()=>{if(!drag)return;drag=null;document.body.classList.remove('is-resizing-vertical');draft();};handle.addEventListener('pointerup',finish);handle.addEventListener('pointercancel',finish);
    handle.addEventListener('dblclick',()=>{field.style.removeProperty('height');field.style.removeProperty('max-height');draft();});
    handle.addEventListener('keydown',e=>{if(!['ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();resize(field.getBoundingClientRect().height+(e.key==='ArrowDown'?20:-20));draft();});
  }

  document.addEventListener('keydown',e=>{if(e.key==='Escape')document.querySelector('.right-panel').classList.remove('ria-open');});
  document.addEventListener('click',e=>{const button=e.target.closest('[data-ria-note]');if(!button)return;const note=[...Object.values(state.notesByBook).flat(),...state.localNotes].find(n=>n.id===button.dataset.riaNote);if(!note)return;fields.excerpt.value=note.quote||note.text;choose(note.bookId||'');open();fields.retelling.focus();draft();});

  function refreshData(next){data=next;if(selectedBook){const book=data.books.find(b=>b.bookId===selectedBook);if(book)picker.value=book.title;}clear.hidden=!picker.value;}
  async function save(){
    const labels={excerpt:'精华摘抄',retelling:'我的复述',practice:'实践与下一步'};
    for(const [name,field] of Object.entries(fields))if(!field.value.trim()){toast('先写下'+labels[name]+'，再保存读书卡');field.focus();return;}
    if(picker.value.trim()&&!selectedBook){const matches=data.books.filter(b=>b.title===picker.value.trim());if(matches.length===1)selectedBook=matches[0].bookId;else{toast('请从列表中选择书籍，或清空书名');picker.focus();return;}}
    const button=document.querySelector('#save-note');button.disabled=true;
    try{
      await api('/api/notes',{method:'ria',bookId:selectedBook,...Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value.trim()]))});
      Object.values(fields).forEach(field=>field.value='');selectedBook='';picker.value='';clear.hidden=true;localStorage.removeItem(key);
      toast('RIA 读书卡已保存到本地摘记');await refresh();
    }catch(e){toast(e.message);}finally{button.disabled=false;}
  }
  function card(note,wide=false){const book=data.books.find(b=>b.bookId===note.bookId);return `<article class="note-card ria-saved-card${wide?' wide-note':''}"><div class="ria-saved-title">RIA 读书卡 <span>拆为己用</span></div>${[['R','精华摘抄','excerpt'],['I','我的复述','retelling'],['A','实践与下一步','practice']].map(([step,label,key])=>`<section class="ria-saved-step"><h4><b>${step}</b>${label}</h4><p>${esc(note[key]||'')}</p></section>`).join('')}<div class="note-source"><button ${book?`data-book="${esc(book.bookId)}"`:''}>${esc(book?.title||'我的阅读实践')}</button><span>${dateLabel(note.createdAt)}</span></div></article>`;}
  window.readingRIA={open,save,refresh:refreshData,card};
  try{const saved=JSON.parse(localStorage.getItem(key)||'null');if(saved){for(const [name,field] of Object.entries(fields))field.value=typeof saved[name]==='string'?saved[name]:'';for(const [name,field] of Object.entries(fields)){const height=Number(saved.heights?.[name]);if(height>=54){field.style.height=Math.min(height,Math.max(260,innerHeight*.8))+'px';field.style.maxHeight='none';}}selectedBook=typeof saved.bookId==='string'?saved.bookId:'';picker.value=typeof saved.bookTitle==='string'?saved.bookTitle:'';}}catch{}
  refreshData(state);renderTimeline();if(['notes','journal'].includes(view))renderNotes();
})();
