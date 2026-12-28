(() => {
  const filters = document.querySelector('[data-filters]');
  const search = filters.querySelector('input');
  const order = filters.querySelector('select');
  const buttons = [...filters.querySelectorAll('[data-category]')];
  const reset = filters.querySelector('.weekly-status button');
  const status = filters.querySelector('[role=status]');
  const empty = filters.querySelector('.weekly-empty');
  const list = document.querySelector('[data-results]');
  const normalize = value => value.normalize('NFKC').toLowerCase().replace(/[\s_-]/g,'');
  const rows = [...list.children].map(el => {
    const categories = el.dataset.categories.split(' ');
    const aliases = buttons.filter(b => categories.includes(b.dataset.category)).map(b => b.dataset.alias);
    return {el, categories, text:normalize([el.textContent,...aliases].join(' '))};
  });
  let selected;
  function render() {
    const terms = search.value.trim().split(/\s+/).map(normalize).filter(Boolean);
    const matches = rows.filter(row => terms.every(term => row.text.includes(term)));
    const id = selected.dataset.category;
    for (const button of buttons) {
      const key = button.dataset.category;
      const count = key === 'all' ? matches.length : matches.filter(row => row.categories.includes(key)).length;
      button.querySelector('span').textContent = count;
      button.setAttribute('aria-pressed',String(selected === button));
    }
    const visible = new Set(matches.filter(row => id === 'all' || row.categories.includes(id)));
    for (const row of rows) row.el.hidden = !visible.has(row);
    const sorted = [...rows];
    if (order.value !== 'recent') {
      const score = row => Number(row.el.dataset[order.value] || -1);
      sorted.sort((a,b)=>score(b)-score(a));
    }
    list.append(...sorted.map(row => row.el));
    empty.hidden = id === 'all' || rows.some(row=>row.categories.includes(id));
    if (!empty.hidden) empty.querySelector('a').href = 'https://github.com/topics/'+selected.dataset.topic;
    status.textContent = visible.size || !empty.hidden
      ? '共 '+visible.size+' 个项目　'+(selected.dataset.hint || '')
      : '没有匹配的项目，试试其他关键词或分类。';
    reset.hidden = id === 'all' && !terms.length && order.value === 'recent';
  }
  function restore() {
    const params = new URLSearchParams(location.search);
    selected = buttons.find(b => b.dataset.category === params.get('category')) || buttons[0];
    search.value = params.get('q') || '';
    order.value = ['stars','gain'].includes(params.get('sort')) ? params.get('sort') : 'recent';
    render();
  }
  function update(push) {
    const url = new URL(location.href);
    for (const [key,value] of Object.entries({
      category:selected === buttons[0] ? '' : selected.dataset.category,
      q:search.value.trim(), sort:order.value === 'recent' ? '' : order.value
    })) {
      if (value) url.searchParams.set(key,value);
      else url.searchParams.delete(key);
    }
    if (url.href !== location.href) history[push ? 'pushState' : 'replaceState'](null,'',url);
    render();
  }
  buttons.forEach(button => button.addEventListener('click',()=>{selected=button; update(true);}));
  search.addEventListener('input',()=>update(false));
  order.addEventListener('change',()=>update(false));
  reset.addEventListener('click',()=>{
    selected=buttons[0]; search.value=''; order.value='recent'; update(true); search.focus();
  });
  window.addEventListener('popstate',restore);
  restore();
  filters.hidden=false;
})();
