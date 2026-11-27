(() => {
  const shell=document.querySelector('.app-shell'),right=document.querySelector('.right-panel'),composer=document.querySelector('.ria-composer');
  const storage='readingdesk-pane-layout';let saved={},drag=null;
  try{saved=JSON.parse(localStorage.getItem(storage)||'{}')||{};}catch{}
  const defaults=()=>{const width=innerWidth;return {rail:width>=1800?52:width>1400?48:width>1150?44:width>950?43:width>620?44:40,side:width>=1800?245:width>1400?208:width>1150?185:width>950?166:173,notes:width>=1800?380:width>1400?330:width>1150?300:275};};
  function limits(kind){const d=defaults(),rail=d.rail,side=0,notes=visible(right)&&!right.classList.contains('ria-open')?right.getBoundingClientRect().width:0;return kind==='side'?[145,Math.max(145,Math.min(360,shell.clientWidth-rail-notes-330))]:kind==='notes'?[245,Math.max(245,Math.min(560,shell.clientWidth-rail-side-330))]:[220,Math.max(220,Math.min(650,right.clientHeight-130))];}
  const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
  const visible=element=>getComputedStyle(element).display!=='none';
  const handles={};
  for(const [kind,name,orientation] of [['notes','调整笔记区域宽度','vertical'],['ria','调整 RIA 与时间线高度','horizontal']]){
    const handle=document.createElement('div');handle.className='pane-resizer '+(orientation==='horizontal'?'pane-resizer-horizontal':'');handle.dataset.pane=kind;handle.tabIndex=0;handle.setAttribute('role','separator');handle.setAttribute('aria-label',name);handle.setAttribute('aria-orientation',orientation);handle.title=name+'；双击恢复默认';shell.append(handle);handles[kind]=handle;
    handle.addEventListener('pointerdown',event=>{if(event.button!==0)return;event.preventDefault();const rect=kind==='notes'?right.getBoundingClientRect():composer.getBoundingClientRect();drag={kind,start:kind==='ria'?event.clientY:event.clientX,size:kind==='ria'?rect.height:rect.width};handle.setPointerCapture(event.pointerId);document.body.classList.add(kind==='ria'?'is-resizing-vertical':'is-resizing');});
    handle.addEventListener('pointermove',event=>{if(!drag||drag.kind!==kind)return;const delta=(kind==='ria'?event.clientY:event.clientX)-drag.start;setSize(kind,drag.size+(kind==='notes'?-delta:delta));});
    const finish=()=>{if(!drag)return;drag=null;document.body.classList.remove('is-resizing','is-resizing-vertical');persist();};
    handle.addEventListener('pointerup',finish);handle.addEventListener('pointercancel',finish);
    handle.addEventListener('dblclick',()=>{delete saved[kind];apply();persist();});
    handle.addEventListener('keydown',event=>{const keys=kind==='ria'?['ArrowUp','ArrowDown']:['ArrowLeft','ArrowRight'];if(!keys.includes(event.key)&&event.key!=='Home')return;event.preventDefault();if(event.key==='Home'){delete saved[kind];apply();}else{const current=kind==='notes'?right.getBoundingClientRect().width:composer.getBoundingClientRect().height;const dir=event.key===keys[0]?-1:1;setSize(kind,current+dir*(kind==='notes'?-1:1)*(event.shiftKey?40:10));}persist();});
  }
  function persist(){try{localStorage.setItem(storage,JSON.stringify(saved));}catch{}}
  function setSize(kind,value){const [min,max]=limits(kind);saved[kind]=clamp(Math.round(value),min,max);apply();}
  function apply(){const d=defaults();shell.style.setProperty('--rail-size',d.rail+'px');for(const kind of ['notes']){let value=Number(saved[kind]);if(!Number.isFinite(value)||value<=0)value=kind==='side'?d.side:d.notes;const [min,max]=limits(kind);value=clamp(value,min,max);shell.style.setProperty(kind==='side'?'--sidebar-width':'--notes-width',value+'px');}
    if(Number(saved.ria)>0){const [min,max]=limits('ria');composer.style.setProperty('--ria-height',clamp(Number(saved.ria),min,max)+'px');composer.classList.add('ria-sized');}else{composer.style.removeProperty('--ria-height');composer.classList.remove('ria-sized');}
    position();
  }
  function position(){const root=shell.getBoundingClientRect(),notes=right.getBoundingClientRect(),card=composer.getBoundingClientRect();const notesShown=innerWidth>950&&visible(right)&&!right.classList.contains('ria-open');handles.notes.hidden=!notesShown;handles.ria.hidden=!notesShown;
    if(notesShown){handles.notes.style.left=(notes.left-root.left-4)+'px';Object.assign(handles.ria.style,{left:(notes.left-root.left+7)+'px',top:(card.bottom-root.top+3)+'px',width:Math.max(0,notes.width-14)+'px'});}
    for(const kind of ['notes','ria']){const [min,max]=limits(kind);handles[kind].setAttribute('aria-valuemin',String(min));handles[kind].setAttribute('aria-valuemax',String(max));handles[kind].setAttribute('aria-valuenow',String(Math.round(kind==='notes'?notes.width:card.height)));}
  }
  const observer=new ResizeObserver(position);observer.observe(shell);observer.observe(right);observer.observe(composer);
  new MutationObserver(()=>{apply();}).observe(shell,{attributes:true,attributeFilter:['class']});
  document.querySelectorAll('.rail button[title]').forEach(button=>{const label=button.title;button.dataset.tooltip=label;button.setAttribute('aria-label',label);button.removeAttribute('title');});
  window.addEventListener('resize',apply);apply();
})();
