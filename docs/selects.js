/* Styled single-select menus backed by the original form controls. */
(() => {
  const controls = [];
  const chevron = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m4 6 4 4 4-4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const check = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m3.5 8 3 3 6-6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  let opened = null;

  function place(control) {
    const rect = control.button.getBoundingClientRect();
    const menu = control.menu;
    const width = Math.min(Math.max(rect.width, control.wide ? 220 : 156), innerWidth - 24);
    menu.style.width = width + 'px';
    menu.style.left = Math.max(12, Math.min(rect.left, innerWidth - width - 12)) + 'px';
    const below = innerHeight - rect.bottom - 14;
    const above = rect.top - 14;
    const height = Math.min(menu.scrollHeight, 280);
    const up = below < height && above > below;
    menu.style.maxHeight = Math.max(48, Math.min(280, up ? above : below)) + 'px';
    menu.style.top = (up ? Math.max(12, rect.top - Math.min(height, above) - 6) : rect.bottom + 6) + 'px';
    menu.dataset.placement = up ? 'above' : 'below';
  }

  function close(restoreFocus = false) {
    if (!opened) return;
    const control = opened;
    opened = null;
    control.menu.hidden = true;
    control.button.setAttribute('aria-expanded', 'false');
    control.button.removeAttribute('aria-activedescendant');
    if (restoreFocus && !control.button.disabled) control.button.focus();
  }

  function focusOption(control, index) {
    const enabled = control.items.map((item, i) => item.disabled ? -1 : i).filter(i => i >= 0);
    if (!enabled.includes(index)) index = enabled[0];
    if (index === undefined) return;
    control.active = index;
    control.items.forEach((item, i) => item.element.classList.toggle('is-active', i === index));
    control.button.setAttribute('aria-activedescendant', control.items[index].element.id);
    control.items[index].element.scrollIntoView({ block: 'nearest' });
  }

  function sync() {
    for (const control of controls) {
      const select = control.select;
      control.label.textContent = select.selectedOptions[0]?.textContent || '';
      control.button.disabled = select.disabled;
      control.items.forEach((item, i) => {
        const selected = select.selectedIndex === i;
        item.element.setAttribute('aria-selected', String(selected));
        item.element.classList.toggle('is-selected', selected);
      });
      if (select.disabled && opened === control) close();
    }
  }

  function open(control, last = false) {
    if (control.button.disabled) return;
    if (opened === control) return close();
    close();
    sync();
    opened = control;
    const dialog = control.button.closest('dialog');
    (dialog || document.body).append(control.menu);
    control.menu.hidden = false;
    control.button.setAttribute('aria-expanded', 'true');
    place(control);
    const initial = last ? control.items.length - 1 : Math.max(0, control.select.selectedIndex);
    focusOption(control, initial);
  }

  function choose(control, index) {
    const item = control.items[index];
    if (!item || item.disabled) return;
    control.select.selectedIndex = index;
    close(true);
    sync();
    control.select.dispatchEvent(new Event('change', { bubbles: true }));
  }

  document.querySelectorAll('select').forEach(select => {
    const width = select.getBoundingClientRect().width || parseFloat(getComputedStyle(select).width);
    const wrapper = document.createElement('span');
    wrapper.className = 'custom-select';
    wrapper.dataset.selectId = select.id;
    if (select.id === 'sync-interval') wrapper.classList.add('custom-select-wide');
    else if (width) wrapper.style.width = Math.ceil(width) + 'px';
    const button = document.createElement('button');
    button.type = 'button';
    button.id = select.id + '-trigger';
    button.className = 'select-control';
    button.setAttribute('role', 'combobox');
    button.setAttribute('aria-haspopup', 'listbox');
    button.setAttribute('aria-expanded', 'false');
    const name = select.getAttribute('aria-label') || document.querySelector(`label[for="${select.id}"]`)?.textContent || '选择选项';
    button.setAttribute('aria-label', name);
    const label = document.createElement('span');
    label.className = 'select-value';
    const arrow = document.createElement('span');
    arrow.className = 'select-chevron';
    arrow.innerHTML = chevron;
    const icons={
      'status-filter':'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-4 9 3 3 5-6',
      'sort-filter':'M4 6h11M4 12h8M4 18h5m9-13v14m-3-3 3 3 3-3',
      'note-filter':'m15 4 5 5M4 20l5-1L21 7a2 2 0 0 0-5-5L4 14Z',
      'sync-interval':'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v5l4 2'
    };
    if(icons[select.id]){const leading=document.createElement('span');leading.className='select-leading';leading.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[select.id]}"/></svg>`;button.append(leading);if(width&&select.id!=='sync-interval')wrapper.style.width=Math.ceil(width+18)+'px';}
    button.append(label, arrow);
    const menu = document.createElement('div');
    menu.className = 'select-menu';
    menu.id = select.id + '-menu';
    menu.hidden = true;
    menu.setAttribute('role', 'listbox');
    menu.setAttribute('aria-label', name);
    button.setAttribute('aria-controls', menu.id);
    const control = { select, button, label, menu, items: [], active: -1, wide: select.id === 'sync-interval' };
    Array.from(select.options).forEach((option, index) => {
      const row = document.createElement('div');
      row.className = 'select-option';
      row.id = `${select.id}-option-${index}`;
      row.setAttribute('role', 'option');
      row.setAttribute('aria-disabled', String(option.disabled));
      const text = document.createElement('span');
      text.textContent = option.textContent;
      const mark = document.createElement('span');
      mark.className = 'select-check';
      mark.innerHTML = check;
      row.append(text, mark);
      row.addEventListener('pointerdown', e => e.preventDefault());
      row.addEventListener('click', () => choose(control, index));
      row.addEventListener('pointermove', () => { if (!option.disabled) focusOption(control, index); });
      menu.append(row);
      control.items.push({ element: row, disabled: option.disabled });
    });
    select.before(wrapper);
    wrapper.append(select, button);
    select.hidden = true;
    select.tabIndex = -1;
    select.setAttribute('aria-hidden', 'true');
    document.querySelector(`label[for="${select.id}"]`)?.setAttribute('for', button.id);
    button.addEventListener('click', () => open(control));
    button.addEventListener('keydown', e => {
      const isOpen = opened === control;
      if (['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' '].includes(e.key)) {
        e.preventDefault();
        if (!isOpen) return open(control, e.key === 'End');
        if (e.key === 'Enter' || e.key === ' ') return choose(control, control.active);
        const enabled = control.items.map((item, i) => item.disabled ? -1 : i).filter(i => i >= 0);
        const current = enabled.indexOf(control.active);
        const next = e.key === 'Home' ? 0 : e.key === 'End' ? enabled.length - 1 : Math.max(0, Math.min(enabled.length - 1, current + (e.key === 'ArrowDown' ? 1 : -1)));
        focusOption(control, enabled[next]);
      } else if (e.key === 'Escape' && isOpen) {
        e.preventDefault();
        e.stopPropagation();
        close(true);
      } else if (e.key === 'Tab') close();
    });
    select.addEventListener('change', sync);
    controls.push(control);
  });

  document.addEventListener('pointerdown', e => {
    if (opened && !opened.menu.contains(e.target) && !opened.button.contains(e.target)) close();
  });
  document.addEventListener('focusin', e => {
    if (opened && e.target !== opened.button && !opened.menu.contains(e.target)) close();
  });
  document.addEventListener('close', () => close(), true);
  document.addEventListener('scroll', e => { if (opened && !opened.menu.contains(e.target)) place(opened); }, true);
  window.addEventListener('resize', () => { if (opened) place(opened); });
  window.syncSelectControls = sync;
  sync();
})();
