(() => {
  const button=document.querySelector('#time-filter-trigger'),input=document.querySelector('#time-filter'),panel=document.querySelector('#reading-date-popover');
  const labels={all:'全部时间',today:'今天',week:'最近7天',month:'最近30天',thismonth:'本月',year:'今年'};
  function place(){if(panel.hidden)return;const r=button.getBoundingClientRect(),width=Math.min(308,innerWidth-24);panel.style.width=width+'px';panel.style.left=Math.max(12,Math.min(r.left,innerWidth-width-12))+'px';const height=Math.min(panel.scrollHeight,innerHeight-24),below=innerHeight-r.bottom-10;panel.style.maxHeight=(innerHeight-24)+'px';panel.style.top=(below>=height?r.bottom+6:Math.max(12,r.top-height-6))+'px';}
  function close(){panel.hidden=true;button.setAttribute('aria-expanded','false');}
  function sync(){button.disabled=input.disabled;button.querySelector('.select-value').textContent=labels[input.value]||input.value.slice(5).replace('-',' / ');panel.querySelectorAll('[data-time-range]').forEach(b=>b.classList.toggle('is-selected',b.dataset.timeRange===input.value));if(button.disabled)close();}
  function open(){if(button.disabled)return;panel.hidden=false;button.setAttribute('aria-expanded','true');renderCalendar();sync();place();}
  function setRange(value){input.value=value;selectedDate=/^\d{4}-\d{2}-\d{2}$/.test(value)?value:'';if(selectedDate)calendarMonth=selectedDate.slice(0,7);pageSize=72;timelineSize=35;notePageSize=50;close();render();sync();}
  function selectDate(value){setRange(selectedDate===value?'all':value);}
  button.addEventListener('click',()=>panel.hidden?open():close());
  button.addEventListener('keydown',e=>{if(e.key==='ArrowDown'){e.preventDefault();open();panel.querySelector('[data-time-range]')?.focus();}if(e.key==='Escape')close();});
  panel.addEventListener('click',e=>{const preset=e.target.closest('[data-time-range]');if(preset)setRange(preset.dataset.timeRange);if(e.target.closest('[data-date-close]'))close();});
  panel.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();button.focus();}});
  document.addEventListener('pointerdown',e=>{if(!panel.contains(e.target)&&!button.contains(e.target))close();});
  document.addEventListener('focusin',e=>{if(!panel.hidden&&e.target!==button&&!panel.contains(e.target))close();});
  window.addEventListener('resize',place);document.addEventListener('scroll',e=>{if(!panel.contains(e.target))place();},true);
  window.readingDatePicker={open,close,sync,setRange,selectDate};sync();
})();
