(function () {
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const svg = path => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
  const date = value => value ? new Intl.DateTimeFormat('zh-CN', {timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(Number(value)*1000)).replace(/\//g,'-') : '日期未提供';
  const font = '"Songti SC",STSong,SimSun,serif';
  let instance;

  class Graph {
    constructor(container, props) {
      this.container = container;
      this.mode = 'network'; this.scope = 'all'; this.selected = ''; this.focusBook = '';
      this.camera = {x:0,y:0,k:1,yaw:-.4,pitch:.25,distance:2100}; this.hover = ''; this.frameId = 0;
      this.autoRotate=false;this.depthFocus=false;this.projected=[];
      this.dirty = true; this.energy = 0; this.nodes = []; this.edges = []; this.positions = new Map();
      container.className = 'graph-host';
      container.innerHTML = `<section class="graph-workspace" aria-label="书籍知识图谱">
        <div class="graph-toolbar"><div class="graph-search-slot"></div><div class="graph-modes"><button data-graph-mode="network" class="is-current">3D 图谱</button><button data-graph-mode="map">思维导图</button></div><div class="graph-tools"><button class="graph-space-tool" data-graph-action="rotate" title="自动旋转三维空间">自动旋转</button><button class="graph-space-tool" data-graph-action="depth" title="突出靠近视点的节点">聚焦近景</button><button data-graph-action="scope" title="只显示有笔记的书籍">仅有笔记</button><button data-graph-action="overview" title="返回全部关系图谱">全部图谱</button><button class="graph-help-button" data-graph-action="help" title="操作说明">?</button></div></div>
        <div class="graph-stage"><canvas class="graph-canvas" tabindex="0" role="img" aria-label="3D 书籍、标签与笔记关系图。拖动旋转，Shift 加拖动平移，滚轮缩放，点击查看节点；双击书籍展开思维导图。"></canvas>
          <div class="graph-summary"></div><div class="graph-book-controls" hidden><button data-graph-action="prev-book" title="上一本书" aria-label="上一本书">‹</button><button class="graph-book-trigger" data-graph-action="pick-book" aria-haspopup="listbox" aria-expanded="false"><span>切换书籍</span>${svg('m6 9 6 6 6-6')}</button><button data-graph-action="next-book" title="下一本书" aria-label="下一本书">›</button></div><div class="graph-book-picker" hidden><input type="search" aria-label="搜索要切换的书籍" placeholder="搜索书名或作者…"><div class="graph-book-options" role="listbox" aria-label="切换书籍"></div></div><div class="graph-hover" hidden></div><div class="graph-empty" hidden></div>
          <div class="graph-minimap"><canvas aria-hidden="true"></canvas><span>全局视野</span></div>
          <div class="graph-zoom"><button data-graph-action="zoom-in" title="放大">+</button><button data-graph-action="fit" title="适合画布">${svg('M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5')}</button><button data-graph-action="zoom-out" title="缩小">−</button><span class="graph-scale">100%</span></div>
          <div class="graph-legend"><span><i class="legend-book"></i>书籍</span><span><i class="legend-tag"></i>标签</span><span><i class="legend-note"></i>笔记</span></div>
          <aside class="graph-detail" aria-label="节点详情" hidden></aside>
          <div class="graph-depth-key"><span>近</span><i></i><span>远</span></div>
          <div class="graph-help" hidden><strong>在阅读的空间中穿行。</strong><p>拖动画布旋转 · Shift + 拖动平移<br>滚轮缩放 · 点击节点查看内容<br>双击书籍展开导图 · 拖动节点整理位置<br>按 Esc 收起详情 · 按 0 复位视角</p><p>前景节点更清晰，远景逐渐淡出；文字自动避让。<br>关联来自书籍分类、本地标签与笔记中的 #标签。</p></div>
        </div><div class="graph-footer"><span class="graph-caption">从一本书，走向更多连接。</span><span class="graph-live">随阅读数据同步</span></div></section>`;
      this.root = container.firstElementChild; this.stage = this.root.querySelector('.graph-stage');
      this.searchBox=document.querySelector('.toolbar .search-box');this.syncButton=document.querySelector('.toolbar .sync-button');
      this.searchAnchor=document.createComment('reading-search');this.syncAnchor=document.createComment('reading-sync');
      this.searchBox.before(this.searchAnchor);this.syncButton.before(this.syncAnchor);
      this.root.querySelector('.graph-search-slot').append(this.searchBox);this.root.querySelector('.graph-tools').append(this.syncButton);
      this.canvas = this.root.querySelector('.graph-canvas'); this.ctx = this.canvas.getContext('2d');
      this.detail = this.root.querySelector('.graph-detail'); this.mini = this.root.querySelector('.graph-minimap canvas');
      this.abort = new AbortController(); const signal = this.abort.signal;
      this.root.addEventListener('click', e => this.click(e), {signal});
      this.root.addEventListener('submit', e => this.submitTags(e), {signal});
      const picker=this.root.querySelector('.graph-book-picker');
      picker.querySelector('input').addEventListener('input',()=>this.renderBookOptions(),{signal});
      document.addEventListener('pointerdown',e=>{if(!e.target.closest('.graph-book-picker,.graph-book-controls'))this.closeBookPicker();},{signal});
      this.root.addEventListener('keydown',e=>{
        if(!e.target.closest('.graph-book-picker'))return;
        const rows=[...picker.querySelectorAll('[data-switch-book]')],i=rows.indexOf(document.activeElement);
        if(e.key==='Escape'){e.preventDefault();e.stopPropagation();this.closeBookPicker();this.root.querySelector('.graph-book-trigger').focus();}
        if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();rows[Math.max(0,Math.min(rows.length-1,i+(e.key==='ArrowDown'?1:-1)))]?.focus();}
        if(e.key==='Enter'&&e.target.matches('input')){e.preventDefault();rows[0]?.click();}
      },{signal});
      this.canvas.addEventListener('pointerdown', e => this.pointerDown(e), {signal});
      this.canvas.addEventListener('contextmenu', e => e.preventDefault(), {signal});
      this.canvas.addEventListener('pointermove', e => this.pointerMove(e), {signal});
      this.canvas.addEventListener('pointerup', e => this.pointerUp(e), {signal});
      this.canvas.addEventListener('pointercancel', () => {this.drag=null;}, {signal});
      this.canvas.addEventListener('pointerleave', () => {if(!this.drag){this.hover='';this.root.querySelector('.graph-hover').hidden=true;this.dirty=true;}}, {signal});
      this.canvas.addEventListener('dblclick', e => {const n=this.hit(e);if(n?.kind==='book')this.showMap(n.bookId);}, {signal});
      this.canvas.addEventListener('wheel', e => {e.preventDefault();const p=this.pointer(e);this.zoom(Math.exp(-e.deltaY*.0012),p.x,p.y);}, {signal,passive:false});
      this.canvas.addEventListener('keydown', e => {if(e.key==='Escape'){this.select('');e.preventDefault();}if(['+','=','-','0'].includes(e.key)){e.preventDefault();if(e.key==='0')this.resetView();else this.zoom(e.key==='-'?.8:1.25);}}, {signal});
      this.resizeObserver = new ResizeObserver(() => this.resize()); this.resizeObserver.observe(this.stage);
      this.update(props); this.resize(); this.animate();
    }

    update(props) {
      this.props=props;
      const model=ReadingGraphModel.build(props.state);
      const signature=JSON.stringify([props.query,this.scope,model.nodes.map(n=>[n.id,n.label,n.autoTags,n.localTags,n.tags]),model.edges]);
      if(signature===this.signature)return;
      this.signature=signature; this.model=model; this.filtered=ReadingGraphModel.subset(model,props.query,this.scope);
      if(this.selected&&!model.nodes.some(n=>n.id===this.selected)){this.selected='';this.detail.hidden=true;}
      this.buildScene();
      if(this.selected&&!this.detail.querySelector('input:focus'))this.renderDetail();
    }

    buildScene() {
      const source=this.filtered;
      if(this.mode==='map')this.mapScene(source);else this.networkScene(source);
      this.nodeMap=new Map(this.nodes.map(n=>[n.id,n]));
      this.edges=this.edges.filter(e=>this.nodeMap.has(e.source)&&this.nodeMap.has(e.target));
      const totals={book:0,tag:0,note:0}; for(const n of (this.mode==='map'?this.nodes:source.nodes))if(n.kind in totals)totals[n.kind]++;
      this.root.querySelector('.graph-summary').innerHTML=`<strong>${this.mode==='map'?'一本书的阅读脉络':'我的阅读宇宙 · 3D'}</strong><span>${totals.book.toLocaleString()} 本书 · ${totals.tag} 个标签 · ${totals.note} 条笔记</span>`;
      this.root.querySelectorAll('[data-graph-mode]').forEach(b=>b.classList.toggle('is-current',b.dataset.graphMode===this.mode));
      this.root.querySelector('[data-graph-action="scope"]').classList.toggle('is-current',this.scope==='noted');
      const empty=this.root.querySelector('.graph-empty');empty.hidden=!!this.nodes.length;empty.textContent='没有找到相关书籍、标签或笔记，试试其他关键词。';
      this.root.querySelector('.graph-caption').textContent=this.mode==='map'?'拖动卡片整理脉络 · 点击阅读完整笔记':'拖动旋转 · Shift + 拖动平移 · 滚轮缩放';
      this.root.querySelectorAll('.graph-space-tool,.graph-depth-key').forEach(e=>e.hidden=this.mode==='map');
      this.updateBookControls();this.dirty=true;this.fit();
    }

    networkScene(source) {
      const tags=source.nodes.filter(n=>n.kind==='tag').sort((a,b)=>b.degree-a.degree);
      const anchors=new Map(tags.map((n,i)=>{const y=1-2*(i+.5)/Math.max(1,tags.length),a=i*2.3999632297,r=Math.sqrt(1-y*y)*540;return[n.id,{x:Math.cos(a)*r,y:y*540,z:Math.sin(a)*r}];}));
      const firstTag=new Map();for(const e of source.edges)if(e.kind==='tag'&&!firstTag.has(e.source))firstTag.set(e.source,e.target);
      const hash=id=>{let h=0;for(const c of id)h=(Math.imul(h,31)+c.charCodeAt(0))|0;return Math.abs(h);};
      this.nodes=source.nodes.map(n=>{
        let p=this.positions.get(n.id);
        if(!p){const a=hash(n.id)%628/100,r=45+(hash(n.id+'r')%140),anchor=anchors.get(firstTag.get(n.id))||{x:0,y:0,z:0};p={x:anchor.x+Math.cos(a)*r,y:anchor.y+Math.sin(a)*r,z:anchor.z+(hash(n.id+'z')%300-150),vx:0,vy:0,vz:0};}
        const anchor=anchors.get(n.id);
        const node={...n,...p,z:p.z||0,anchor,showLabel:n.kind==='tag'&&tags.indexOf(n)<12,r:n.kind==='tag'?Math.min(15,6+Math.sqrt(n.degree)*.6):n.kind==='book'?Math.min(8,3.5+Math.sqrt(n.noteCount)*.65):2.8};
        this.positions.set(n.id,node);return node;
      });
      const byId=new Map(this.nodes.map(n=>[n.id,n]));
      for(const n of this.nodes)if(n.kind==='note'&&!this.positions.has('placed:'+n.id)){const parent=byId.get('book:'+n.bookId);if(parent){const a=hash(n.id)%628/100;n.x=parent.x+Math.cos(a)*40;n.y=parent.y+Math.sin(a)*40;n.z=parent.z+(hash(n.id+'z')%100-50);}this.positions.set('placed:'+n.id,true);}
      this.edges=source.edges;this.energy=125;
    }

    mapScene(source) {
      let book=source.nodes.find(n=>n.kind==='book'&&n.bookId===this.focusBook);
      if(!book){const id=this.props.state.notebooks.find(n=>(this.props.state.notesByBook[String(n.bookId)]||[]).length)?.bookId;book=source.nodes.find(n=>n.kind==='book'&&n.bookId===String(id))||source.nodes.find(n=>n.kind==='book');}
      if(!book){this.nodes=[];this.edges=[];return;}
      this.focusBook=book.bookId;
      const related=new Set(this.model.edges.filter(e=>e.source===book.id).map(e=>e.target));
      const tags=this.model.nodes.filter(n=>n.kind==='tag'&&related.has(n.id));
      const notes=this.model.nodes.filter(n=>n.kind==='note'&&n.bookId===book.bookId).sort((a,b)=>a.createdAt-b.createdAt);
      const groups=new Map();for(const n of notes){const key=n.chapter||'阅读笔记';if(!groups.has(key))groups.set(key,[]);groups.get(key).push(n);}
      this.nodes=[{...book,x:0,y:0,w:220,h:110,r:14}];this.edges=[];
      tags.forEach((n,i)=>{this.nodes.push({...n,x:-330,y:(i-(tags.length-1)/2)*92,w:160,h:58,r:8});this.edges.push({source:book.id,target:n.id,kind:'tag'});});
      let cursor=-Math.max(0,(notes.length*134+groups.size*38-38)/2);
      for(const [chapter,items] of groups){const height=items.length*134,mid=cursor+height/2;const id='chapter:'+book.bookId+':'+chapter;
        this.nodes.push({id,kind:'chapter',label:chapter,x:310,y:mid,w:172,h:60,r:10});this.edges.push({source:book.id,target:id,kind:'chapter'});
        items.forEach((n,i)=>{this.nodes.push({...n,x:625,y:cursor+i*134+67,w:246,h:112,r:8});this.edges.push({source:id,target:n.id,kind:'note'});});cursor+=height+38;
      }
      this.energy=0;
    }

    resize() {
      const r=this.stage.getBoundingClientRect();if(!r.width||!r.height)return;
      this.width=r.width;this.height=r.height;const dpr=Math.min(devicePixelRatio||1,2);
      this.canvas.width=Math.round(r.width*dpr);this.canvas.height=Math.round(r.height*dpr);this.ctx.setTransform(dpr,0,0,dpr,0,0);
      if(!this.didFit){this.fit();this.didFit=true;}this.dirty=true;
    }
    bounds() {
      if(!this.nodes.length)return{x:0,y:0,w:100,h:100};
      const points=this.mode==='network'?this.nodes.map(n=>({...ReadingGraphSpace.project(n,{...this.camera,k:1,x:0,y:0}),r:n.r})):this.nodes;
      const x=Math.min(...points.map(n=>n.x-(n.w||n.r*2)/2)),y=Math.min(...points.map(n=>n.y-(n.h||n.r*2)/2));
      return{x,y,w:Math.max(...points.map(n=>n.x+(n.w||n.r*2)/2))-x,h:Math.max(...points.map(n=>n.y+(n.h||n.r*2)/2))-y};
    }
    fit() {if(!this.width||!this.nodes.length)return;const b=this.bounds();const available=this.width-(this.detail.hidden?0:Math.min(280,this.width*.42));this.camera.k=Math.min(this.mode==='map'?1.05:1.7,Math.max(.08,Math.min((available-70)/Math.max(b.w,1),(this.height-130)/Math.max(b.h,1))));this.camera.x=available/2-(b.x+b.w/2)*this.camera.k;this.camera.y=this.height/2+15-(b.y+b.h/2)*this.camera.k;this.dirty=true;}
    resetView(){this.camera.yaw=-.4;this.camera.pitch=.25;this.fit();}
    zoom(factor,x=this.width/2,y=this.height/2){this.userMoved=true;const old=this.camera.k,next=Math.min(6,Math.max(.05,old*factor));this.camera.x=x-(x-this.camera.x)*next/old;this.camera.y=y-(y-this.camera.y)*next/old;this.camera.k=next;this.dirty=true;}
    pointer(e){const r=this.canvas.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top};}
    world(p){return{x:(p.x-this.camera.x)/this.camera.k,y:(p.y-this.camera.y)/this.camera.k};}
    hit(e){
      const screen=this.pointer(e);
      if(this.mode==='network'){
        const hits=this.projected.filter(p=>p.opacity>.12&&Math.hypot(screen.x-p.x,screen.y-p.y)<Math.max(p.radius+3,7));
        hits.sort((a,b)=>a.depth-b.depth||Math.hypot(screen.x-a.x,screen.y-a.y)-Math.hypot(screen.x-b.x,screen.y-b.y));
        return hits[0]?.node||null;
      }
      const p=this.world(screen);return this.nodes.find(n=>Math.abs(p.x-n.x)<n.w/2&&Math.abs(p.y-n.y)<n.h/2)||null;
    }
    pointerDown(e){if(e.button!==0&&e.button!==2)return;this.canvas.focus();const p=this.pointer(e),node=e.shiftKey||e.button===2?null:this.hit(e);this.userMoved=true;this.drag={start:p,last:p,node,moved:false,pan:e.shiftKey||e.button===2};this.canvas.setPointerCapture(e.pointerId);this.root.querySelector('.graph-hover').hidden=true;}
    pointerMove(e){
      const p=this.pointer(e);
      if(this.drag){const d=this.drag,dx=p.x-d.last.x,dy=p.y-d.last.y;d.moved||=Math.hypot(p.x-d.start.x,p.y-d.start.y)>4;
        if(d.moved){
          if(d.node){
            if(this.mode==='network'){const projected=ReadingGraphSpace.project(d.node,this.camera),delta=ReadingGraphSpace.dragDelta(dx,dy,this.camera,projected.perspective);d.node.x+=delta.x;d.node.y+=delta.y;d.node.z+=delta.z;d.node.vx=d.node.vy=d.node.vz=0;}
            else{d.node.x+=dx/this.camera.k;d.node.y+=dy/this.camera.k;}
          }else if(this.mode==='network'&&!d.pan){this.camera.yaw+=dx*.007;this.camera.pitch=Math.max(-1.45,Math.min(1.45,this.camera.pitch+dy*.007));}
          else{this.camera.x+=dx;this.camera.y+=dy;}
        }d.last=p;this.dirty=true;this.canvas.style.cursor='grabbing';return;
      }
      const n=this.hit(e);this.hover=n?.id||'';this.canvas.style.cursor=n?'pointer':'grab';const tooltip=this.root.querySelector('.graph-hover');tooltip.hidden=!n;
      if(n){tooltip.textContent=n.label.slice(0,80);tooltip.style.left=Math.min(this.width-220,Math.max(8,p.x+14))+'px';tooltip.style.top=Math.max(8,p.y-35)+'px';}this.dirty=true;
    }
    pointerUp(e){if(!this.drag)return;const d=this.drag;this.drag=null;if(!d.moved&&!d.pan)this.select(d.node?.id||'');if(this.canvas.hasPointerCapture(e.pointerId))this.canvas.releasePointerCapture(e.pointerId);this.canvas.style.cursor='grab';}

    simulate(){
      if(this.mode!=='network'||this.energy<=0||this.drag)return;this.energy--;
      const cells=new Map(),size=85;
      for(const n of this.nodes){const key=[Math.floor(n.x/size),Math.floor(n.y/size),Math.floor(n.z/size)].join(',');if(!cells.has(key))cells.set(key,[]);cells.get(key).push(n);n.vx=(n.vx||0)*.78;n.vy=(n.vy||0)*.78;n.vz=(n.vz||0)*.78;}
      for(const n of this.nodes){const cx=Math.floor(n.x/size),cy=Math.floor(n.y/size),cz=Math.floor(n.z/size);
        for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=1;dz++){
          const neighbors=cells.get([cx+dx,cy+dy,cz+dz].join(','))||[];
          for(let i=0;i<Math.min(18,neighbors.length);i++){const m=neighbors[i];if(m===n)continue;let x=n.x-m.x,y=n.y-m.y,z=n.z-m.z,d2=x*x+y*y+z*z;if(d2<.1){x=.1;y=.1;z=.1;d2=.1;}const f=Math.min(.65,65/d2)/Math.sqrt(d2);n.vx+=x*f;n.vy+=y*f;n.vz+=z*f;}
        }
        if(n.anchor){n.vx+=(n.anchor.x-n.x)*.012;n.vy+=(n.anchor.y-n.y)*.012;n.vz+=(n.anchor.z-n.z)*.012;}
      }
      for(const e of this.edges){const a=this.nodeMap.get(e.source),b=this.nodeMap.get(e.target),dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,d=Math.max(1,Math.hypot(dx,dy,dz)),rest=e.kind==='note'?42:120,f=(d-rest)*.0018/d;const x=dx*f,y=dy*f,z=dz*f;a.vx+=x;a.vy+=y;a.vz+=z;b.vx-=x;b.vy-=y;b.vz-=z;}
      for(const n of this.nodes){n.x+=Math.max(-3,Math.min(3,n.vx));n.y+=Math.max(-3,Math.min(3,n.vy));n.z+=Math.max(-3,Math.min(3,n.vz));}
      this.dirty=true;if(this.energy===0&&!this.userMoved)this.fit();
    }
    animate(){
      if(!this.container.isConnected){this.destroy();return;}this.simulate();
      if(this.autoRotate&&this.mode==='network'&&!this.drag){this.camera.yaw+=.0025;this.dirty=true;}
      if(this.dirty){this.draw();this.dirty=false;}this.frameId=requestAnimationFrame(()=>this.animate());
    }
    lines(text,maxWidth,maxLines){const c=this.ctx,chars=Array.from(text),out=[];let line='';for(const ch of chars){if(c.measureText(line+ch).width>maxWidth&&line){out.push(line);line=ch;if(out.length===maxLines){out[maxLines-1]=out[maxLines-1].replace(/.$/,'')+'…';return out;}}else line+=ch;}if(line)out.push(line);return out.slice(0,maxLines);}
    rounded(x,y,w,h,r){const c=this.ctx;c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();}
    draw(){
      if(this.mode==='network'){this.drawNetwork();return;}
      if(!this.width)return;const c=this.ctx,k=this.camera.k;c.clearRect(0,0,this.width,this.height);c.save();c.translate(this.camera.x,this.camera.y);c.scale(k,k);
      const focus=this.selected||this.hover,near=new Set(focus?[focus]:[]);if(focus)for(const e of this.edges)if(e.source===focus||e.target===focus){near.add(e.source);near.add(e.target);}
      for(const e of this.edges){const a=this.nodeMap.get(e.source),b=this.nodeMap.get(e.target);const lit=!focus||(near.has(a.id)&&near.has(b.id));c.strokeStyle=lit?(focus?'#777':'#d7d7d7'):'#eeeeee';c.lineWidth=(focus&&lit?1.1:.65)/k;c.beginPath();if(this.mode==='map'){const from=a.x<b.x?1:-1,x1=a.x+from*a.w/2,x2=b.x-from*b.w/2;c.moveTo(x1,a.y);c.bezierCurveTo((x1+x2)/2,a.y,(x1+x2)/2,b.y,x2,b.y);}else{c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);}c.stroke();}
      const sorted=[...this.nodes].sort((a,b)=>(a.id===focus?2:a.kind==='tag'?1:0)-(b.id===focus?2:b.kind==='tag'?1:0));
      for(const n of sorted){const lit=!focus||near.has(n.id);c.globalAlpha=lit?1:.16;
        if(this.mode==='map'){const x=n.x-n.w/2,y=n.y-n.h/2;this.rounded(x,y,n.w,n.h,5);c.fillStyle=n.id===focus?'#f0f0f0':'#fff';c.fill();c.strokeStyle=n.id===focus?'#333':n.kind==='book'?'#888':'#d6d6d6';c.lineWidth=n.id===focus?1.7:1;c.stroke();c.fillStyle='#999';c.font=`9px ${font}`;c.textAlign='left';c.fillText(n.kind==='book'?'书籍':n.kind==='tag'?'# 标签':n.kind==='chapter'?'章节':n.noteKind==='review'?'想法':'划线',x+13,y+18);c.fillStyle='#333';c.font=`${n.kind==='book'?14:12}px ${font}`;const lines=this.lines(n.label,n.w-26,n.kind==='note'?3:n.kind==='book'?2:1);lines.forEach((line,i)=>c.fillText(line,x+13,y+39+i*19));if(n.kind==='book'){c.font=`10px ${font}`;c.fillStyle='#888';c.fillText((n.author||'').slice(0,23),x+13,y+n.h-16);}}
        else{c.beginPath();if(n.kind==='tag'){c.moveTo(n.x,n.y-n.r);c.lineTo(n.x+n.r,n.y);c.lineTo(n.x,n.y+n.r);c.lineTo(n.x-n.r,n.y);c.closePath();}else c.arc(n.x,n.y,n.id===focus?n.r+2:n.r,0,Math.PI*2);c.fillStyle=n.kind==='note'?'#fff':n.kind==='tag'?'#9a9a9a':'#383838';c.fill();c.strokeStyle=n.id===focus?'#111':n.kind==='note'?'#9b9b9b':'#fff';c.lineWidth=(n.id===focus?1.6:.65)/k;c.stroke();
          if(n.id===focus||n.showLabel||(k>1.2&&n.kind==='book')||(focus&&near.has(n.id)&&k>.65)){c.font=`${Math.max(9,10/k)}px ${font}`;c.fillStyle=n.kind==='tag'?'#777':'#555';c.textAlign='center';const title=(n.kind==='tag'?'#':'')+n.label.slice(0,n.kind==='tag'?13:18);c.fillText(title,n.x,n.y+n.r+13/k);}}
      }c.globalAlpha=1;c.restore();this.root.querySelector('.graph-scale').textContent=Math.round(k*100)+'%';this.drawMini();
    }
    drawNetwork(){
      if(!this.width)return;const c=this.ctx;c.clearRect(0,0,this.width,this.height);
      const focus=this.selected||this.hover,near=new Set(focus?[focus]:[]);
      if(focus)for(const e of this.edges)if(e.source===focus||e.target===focus){near.add(e.source);near.add(e.target);}
      const projected=this.nodes.map(node=>({...ReadingGraphSpace.project(node,this.camera),node}));
      const min=Math.min(...projected.map(p=>p.depth),-1),max=Math.max(...projected.map(p=>p.depth),1),span=Math.max(1,max-min);
      for(const p of projected){p.layer=(p.depth-min)/span;p.radius=Math.max(1.1,Math.min(19,p.node.r*p.scale));p.opacity=(.2+.8*Math.pow(1-p.layer,.7))*(this.depthFocus&&p.layer>.55?.15:1);}
      projected.sort((a,b)=>b.depth-a.depth);this.projected=projected;
      const byId=new Map(projected.map(p=>[p.node.id,p]));
      for(const e of this.edges){const a=byId.get(e.source),b=byId.get(e.target);const lit=!focus||(near.has(e.source)&&near.has(e.target));if(a.x<0&&b.x<0||a.x>this.width&&b.x>this.width||a.y<0&&b.y<0||a.y>this.height&&b.y>this.height)continue;c.globalAlpha=lit?(focus?.6:.26)*Math.min(a.opacity,b.opacity):.035;c.strokeStyle=focus&&lit?'#555':'#b9b9b9';c.lineWidth=focus&&lit?1:.6;c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke();}
      const candidates=[];
      for(const p of projected){const n=p.node;if(p.x<-25||p.y<-25||p.x>this.width+25||p.y>this.height+25)continue;
        const lit=!focus||near.has(n.id);c.globalAlpha=p.opacity*(lit?1:.12);c.beginPath();
        if(n.kind==='tag'){c.moveTo(p.x,p.y-p.radius);c.lineTo(p.x+p.radius,p.y);c.lineTo(p.x,p.y+p.radius);c.lineTo(p.x-p.radius,p.y);c.closePath();}else c.arc(p.x,p.y,p.radius+(n.id===focus?2:0),0,Math.PI*2);
        c.fillStyle=n.kind==='note'?'#fff':n.kind==='tag'?'#888':'#333';c.fill();c.strokeStyle=n.id===focus?'#111':n.kind==='note'?'#888':'#fff';c.lineWidth=n.id===focus?1.7:.7;c.stroke();
        const important=n.id===focus||focus&&near.has(n.id);
        const eligible=important||!focus&&(n.kind==='tag'||n.kind==='book'&&(this.camera.k>.65||n.noteCount>4))&&p.layer<.82;
        if(eligible&&p.opacity>.16){const text=(n.kind==='tag'?'# ':'')+n.label.slice(0,n.kind==='tag'?14:18)+(n.label.length>18&&n.kind!=='tag'?'…':'');candidates.push({id:n.id,text,x:p.x,y:p.y,radius:p.radius,fontSize:n.id===focus?13:Math.max(10,Math.min(12,11.3-p.layer*2)),opacity:p.opacity,priority:(n.id===focus?10000:important?7000:n.kind==='tag'?2000:0)+(1-p.layer)*600+Math.min(100,n.degree)});}
      }
      candidates.sort((a,b)=>b.priority-a.priority);
      const labels=ReadingGraphSpace.labelLayout(candidates,this.width,this.height,(text,size)=>{c.font=`${size}px ${font}`;return c.measureText(text).width;},Math.max(12,Math.min(70,Math.floor(this.width*this.height/7800))));
      for(const label of labels){c.globalAlpha=Math.max(.45,label.opacity);c.fillStyle='#ffffffed';this.rounded(label.x,label.y,label.w,label.h,3);c.fill();c.fillStyle=label.id===focus?'#111':'#555';c.font=`${label.fontSize}px ${font}`;c.textAlign='left';c.textBaseline='top';c.fillText(label.text,label.x+4,label.y+4);}
      c.textBaseline='alphabetic';c.globalAlpha=1;this.visibleLabels=labels;
      this.root.querySelector('.graph-scale').textContent=Math.round(this.camera.k*100)+'%';this.drawMini();
    }
    drawMini(){const canvas=this.mini,w=120,h=80;if(canvas.width!==w){canvas.width=w;canvas.height=h;}const c=canvas.getContext('2d'),b=this.bounds(),k=Math.min((w-10)/Math.max(b.w,1),(h-10)/Math.max(b.h,1)),ox=(w-b.w*k)/2-b.x*k,oy=(h-b.h*k)/2-b.y*k;c.clearRect(0,0,w,h);for(const n of this.nodes){const p=this.mode==='network'?ReadingGraphSpace.project(n,{...this.camera,k:1,x:0,y:0}):n;c.fillStyle=n.kind==='book'?'#555':'#bbb';c.fillRect(p.x*k+ox,p.y*k+oy,n.kind==='tag'?2:1.2,n.kind==='tag'?2:1.2);}c.strokeStyle='#888';c.lineWidth=.7;c.strokeRect(-this.camera.x/this.camera.k*k+ox,-this.camera.y/this.camera.k*k+oy,this.width/this.camera.k*k,this.height/this.camera.k*k);}

    select(id){this.selected=id;this.renderDetail();this.dirty=true;}
    renderDetail(){
      const n=this.model.nodes.find(n=>n.id===this.selected)||this.nodeMap?.get(this.selected);this.detail.hidden=!n;if(!n)return;
      const type={book:'书籍',tag:'标签',note:'笔记',chapter:'章节'}[n.kind];
      let html=`<button class="graph-detail-close" data-graph-action="close-detail" title="关闭节点详情">×</button><span class="graph-detail-kind">${type}</span><h2>${escape(n.kind==='note'?n.parentTitle:n.label)}</h2>`;
      if(n.kind==='book'){
        const notes=this.model.nodes.filter(v=>v.kind==='note'&&v.bookId===n.bookId).sort((a,b)=>b.createdAt-a.createdAt);
        html+=`<p class="graph-detail-meta">${escape(n.author)} · ${notes.length} 条笔记</p><div class="graph-detail-actions"><button data-graph-book="${escape(n.bookId)}">打开书籍</button><button data-graph-map="${escape(n.bookId)}">展开思维导图</button></div><h3>书籍标签</h3><div class="graph-tag-chips">${n.autoTags.map(t=>`<button data-graph-tag="${escape(t)}" title="来自书籍分类"># ${escape(t)}</button>`).join('')}${n.localTags.map(t=>`<span><button data-graph-tag="${escape(t)}"># ${escape(t)}</button><button data-remove-tag="${escape(t)}" data-tag-book="${escape(n.bookId)}" title="移除此本地标签">×</button></span>`).join('')||(!n.autoTags.length?'<small>还没有标签</small>':'')}</div><form class="graph-tag-form" data-book-id="${escape(n.bookId)}"><input aria-label="添加书籍标签" placeholder="添加本地标签…" maxlength="40"><button type="submit" title="添加标签">+</button></form><p class="graph-detail-hint">分类标签来自微信读书；补充标签保存在本机。</p><h3>划线与想法 <span>${notes.length}</span></h3>${notes.slice(0,40).map(v=>`<button class="graph-note-preview" data-graph-node="${escape(v.id)}"><small>${date(v.createdAt)} · ${v.noteKind==='review'?'想法':'划线'}</small><span>${escape(v.label.slice(0,120))}</span></button>`).join('')||'<p class="graph-detail-hint">这本书还没有划线与想法。</p>'}${notes.length>40?'<p class="graph-detail-hint">更多内容可在书籍详情中阅读。</p>':''}`;
      } else if(n.kind==='tag'){
        const related=new Set(this.model.edges.filter(e=>e.source===n.id||e.target===n.id).flatMap(e=>[e.source,e.target]));const items=this.model.nodes.filter(v=>v.id!==n.id&&related.has(v.id));
        html+=`<p class="graph-detail-meta">${escape(n.sources.join(' · '))}</p><p class="graph-detail-hint">${items.filter(v=>v.kind==='book').length} 本书 · ${items.filter(v=>v.kind==='note').length} 条笔记与这个标签相连。</p>${items.map(v=>`<button class="graph-related-node" data-graph-node="${escape(v.id)}"><small>${v.kind==='book'?'书籍':'笔记'}</small><span>${escape(v.label.slice(0,65))}</span></button>`).join('')}`;
      } else if(n.kind==='note'){
        html+=`<p class="graph-detail-meta">${date(n.createdAt)} · ${n.method==='ria'?'RIA 读书卡':n.noteKind==='review'?'个人想法':n.noteKind==='local'?'本地摘记':'划线原文'}</p>${n.chapter?`<p class="graph-detail-hint">${escape(n.chapter)}</p>`:''}${n.method==='ria'&&window.readingRIA?window.readingRIA.card(n):`${n.quote?`<blockquote>${escape(n.quote)}</blockquote>`:''}<p class="graph-note-full">${escape(n.text)}</p>`}<div class="graph-tag-chips">${n.tags.map(t=>`<button data-graph-tag="${escape(t)}"># ${escape(t)}</button>`).join('')}</div>${n.bookId?`<button class="graph-back-book" data-graph-node="${escape('book:'+n.bookId)}">← 回到书籍与标签</button>`:''}`;
      } else html+='<p class="graph-detail-hint">此节点按笔记中的原始章节组织。</p>';
      this.detail.innerHTML=html;
    }
    availableBooks(){return this.filtered.nodes.filter(n=>n.kind==='book');}
    updateBookControls(){
      const controls=this.root.querySelector('.graph-book-controls'),books=this.availableBooks();
      controls.hidden=this.mode!=='map';
      const book=books.find(n=>n.bookId===this.focusBook),trigger=controls.querySelector('.graph-book-trigger');
      trigger.querySelector('span').textContent=book?.label||'切换书籍';trigger.title=book?`${book.label} · 切换书籍`:'切换书籍';
      trigger.disabled=!books.length;
      controls.querySelectorAll('[data-graph-action="prev-book"],[data-graph-action="next-book"]').forEach(b=>b.disabled=books.length<2);
      if(this.mode!=='map')this.closeBookPicker();
      if(!this.root.querySelector('.graph-book-picker').hidden)this.renderBookOptions();
    }
    renderBookOptions(){
      const picker=this.root.querySelector('.graph-book-picker'),q=picker.querySelector('input').value.trim().toLocaleLowerCase();
      const books=this.availableBooks().filter(n=>!q||`${n.label} ${n.author}`.toLocaleLowerCase().includes(q));
      picker.querySelector('.graph-book-options').innerHTML=books.map(n=>`<button type="button" role="option" aria-selected="${n.bookId===this.focusBook}" data-switch-book="${escape(n.bookId)}"><span>${escape(n.label)}</span><small>${escape(n.author||'作者未提供')} · ${n.noteCount} 条笔记</small></button>`).join('')||'<p>没有找到相关书籍</p>';
    }
    closeBookPicker(){this.root.querySelector('.graph-book-picker').hidden=true;this.root.querySelector('.graph-book-trigger').setAttribute('aria-expanded','false');}
    toggleBookPicker(){
      const picker=this.root.querySelector('.graph-book-picker');if(!picker.hidden){this.closeBookPicker();return;}
      picker.hidden=false;picker.querySelector('input').value='';this.renderBookOptions();
      this.root.querySelector('.graph-book-trigger').setAttribute('aria-expanded','true');picker.querySelector('input').focus();
      picker.querySelector('[aria-selected="true"]')?.scrollIntoView({block:'nearest'});
    }
    stepBook(delta){const books=this.availableBooks();if(!books.length)return;const i=books.findIndex(n=>n.bookId===this.focusBook);this.showMap(books[(Math.max(0,i)+delta+books.length)%books.length].bookId);}
    showMap(bookId){this.closeBookPicker();this.mode='map';this.focusBook=bookId;this.selected='';this.detail.hidden=true;this.buildScene();}
    async saveTags(bookId,tags){const hint=this.detail.querySelector('.graph-detail-hint');try{await this.props.onTagsChanged(bookId,tags);if(hint?.isConnected)hint.textContent='本地标签已保存';}catch(e){if(hint)hint.textContent=e.message;}}
    submitTags(e){if(!e.target.matches('.graph-tag-form'))return;e.preventDefault();const id=e.target.dataset.bookId,input=e.target.querySelector('input'),name=ReadingGraphModel.cleanTag(input.value);if(!name)return;const tags=[...new Set([...(this.props.state.bookTags?.[id]||[]),name])];input.value='';this.saveTags(id,tags);}
    click(e){
      const button=e.target.closest('button');if(!button)return;
      if(button.dataset.switchBook){this.showMap(button.dataset.switchBook);this.root.querySelector('.graph-book-trigger').focus();return;}
      if(button.dataset.graphMode){if(button.dataset.graphMode==='map'){const node=this.model.nodes.find(n=>n.id===this.selected);this.showMap(node?.kind==='book'?node.bookId:node?.bookId||this.focusBook);}else{this.mode='network';this.selected='';this.detail.hidden=true;this.buildScene();}return;}
      if(button.dataset.graphNode){this.select(button.dataset.graphNode);return;}
      if(button.dataset.graphTag){this.select('tag:'+button.dataset.graphTag);return;}
      if(button.dataset.graphMap){this.showMap(button.dataset.graphMap);return;}
      if(button.dataset.graphBook){this.props.onOpenBook(button.dataset.graphBook);return;}
      if(button.dataset.removeTag){const id=button.dataset.tagBook;this.saveTags(id,(this.props.state.bookTags?.[id]||[]).filter(t=>t!==button.dataset.removeTag));return;}
      switch(button.dataset.graphAction){case'pick-book':this.toggleBookPicker();break;case'prev-book':this.stepBook(-1);break;case'next-book':this.stepBook(1);break;case'zoom-in':this.zoom(1.25);break;case'zoom-out':this.zoom(.8);break;case'fit':this.resetView();break;case'rotate':this.autoRotate=!this.autoRotate;button.classList.toggle('is-current',this.autoRotate);button.setAttribute('aria-pressed',String(this.autoRotate));break;case'depth':this.depthFocus=!this.depthFocus;button.classList.toggle('is-current',this.depthFocus);button.setAttribute('aria-pressed',String(this.depthFocus));this.dirty=true;break;case'close-detail':this.select('');break;case'overview':this.mode='network';this.scope='all';this.selected='';this.detail.hidden=true;this.signature='';this.update(this.props);break;case'scope':this.scope=this.scope==='all'?'noted':'all';this.signature='';this.update(this.props);break;case'help':{const help=this.root.querySelector('.graph-help');help.hidden=!help.hidden;break;}}
    }
    destroy(){cancelAnimationFrame(this.frameId);this.resizeObserver.disconnect();this.abort.abort();if(this.searchAnchor?.isConnected)this.searchAnchor.replaceWith(this.searchBox);if(this.syncAnchor?.isConnected)this.syncAnchor.replaceWith(this.syncButton);}
  }

  window.readingGraph={
    render(container,props){if(!instance||instance.container!==container||!instance.root.isConnected){instance?.destroy();instance=new Graph(container,props);}else instance.update(props);},
    destroy(){instance?.destroy();instance=null;}
  };
})();
