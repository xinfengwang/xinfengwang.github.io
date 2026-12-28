(() => {
  const input = document.getElementById('site-search');
  const results = document.getElementById('search-results');
  const status = document.getElementById('search-status');
  const start = document.querySelector('.search-start');
  const scopes = document.querySelector('.search-scopes');
  const more = document.getElementById('more-hits');
  const labels = { all:'全部', article:'六讲与练习', question:'面试题', project:'项目', weekly:'周刊', page:'其他' };
  const normalize = value => value.normalize('NFKC').toLowerCase();
  const create = (tag, value) => {
    const node = document.createElement(tag);
    if (value) node.textContent = value;
    return node;
  };
  let index, loading, active, hits, terms, timer, shown;
  const batch = 16;
  function load() {
    if (loading) return;
    loading = true;
    fetch(results.dataset.index).then(response => {
      if (!response.ok) throw Error();
      return response.json();
    }).then(rows => {
      index = rows.map(([kind,title,url,group,body,keywords]) => ({
        kind, title, url, group, body, keywords,
        fields: [title, keywords, group, body].map(normalize)
      }));
      render();
    }).catch(() => {
      loading = false;
      if (input.value.trim()) {
        status.textContent = '暂时无法加载索引，请检查网络后重新搜索。';
        start.hidden = false;
      }
    });
  }
  function highlight(node, text) {
    // Keep original case and punctuation even when folding expands “…” to three dots.
    const lower = normalize(text);
    const offsets = [];
    if (lower.length !== text.length) {
      let start = 0;
      for (const char of text) {
        for (let i = normalize(char).length; i > 0; i--) offsets.push(start);
        start += char.length;
      }
      if (offsets.length !== lower.length) { node.append(text); return; }
      offsets.push(text.length);
    }
    const original = i => offsets[i] ?? i;
    let offset = 0;
    while (offset < lower.length) {
      let pos = lower.length, size = 0;
      for (const term of terms) {
        const at = lower.indexOf(term, offset);
        if (at !== -1 && at < pos) { pos = at; size = term.length; }
      }
      node.append(text.slice(original(offset), original(pos)));
      let end = pos + size;
      while (end < lower.length && original(end) === original(end - 1)) end++;
      if (size) node.append(create('mark', text.slice(original(pos), original(end))));
      offset = end;
    }
  }
  function appendRows() {
    for (const row of hits.slice(shown, shown + batch)) {
      const item = create('article');
      const title = create('h2');
      const link = create('a');
      link.href = row.url;
      highlight(link, row.title);
      title.append(link);
      const detail = create('p');
      const positions = terms.map(t => row.fields[3].indexOf(t)).filter(n => n >= 0);
      const from = positions.length ? Math.max(0, Math.min(...positions) - 36) : 0;
      const body = row.body;
      highlight(detail, (from ? '…' : '') + body.slice(from,from+138) + (body.length > from+138 ? '…' : ''));
      const meta = create('small', labels[row.kind] + ' · ');
      highlight(meta, row.group);
      item.append(meta,title);
      if (row.body) item.append(detail);
      results.append(item);
    }
    shown = results.children.length;
    more.hidden = shown >= hits.length;
  }
  function score(row) {
    let score = 0;
    for (const t of terms) {
      const field = row.fields.findIndex(value => value.includes(t));
      if (field < 0) return 0;
      score += [12,7,4,1][field];
      if (row.fields[0] === t || row.fields[1].split(' ').includes(t)) score += 20;
    }
    return score;
  }
  function render() {
    clearTimeout(timer);
    const q = input.value.trim().slice(0,160);
    terms = [...new Set(normalize(q).split(/\s+/).filter(Boolean))];
    const url = new URL(location.href);
    if (q) url.searchParams.set('q', q); else url.searchParams.delete('q');
    if (q && active !== 'all') url.searchParams.set('type', active); else url.searchParams.delete('type');
    if (url.href !== location.href) history.replaceState(null, '', url);
    results.replaceChildren();
    more.hidden = true;
    scopes.hidden = true;
    start.hidden = !!q;
    status.textContent = '';
    if (!q) { active = 'all'; return; }
    if (!index) { status.textContent = '正在加载索引…'; load(); return; }
    const matches = index.map(row => ({row,score:score(row)})).filter(hit => hit.score)
      .sort((a,b) => b.score - a.score).map(hit => hit.row);
    for (const button of scopes.children) {
      const kind = button.dataset.kind;
      const count = kind === 'all' ? matches.length : matches.filter(row => row.kind === kind).length;
      button.textContent = labels[kind] + ' ' + count;
      button.setAttribute('aria-pressed',String(kind === active));
    }
    scopes.hidden = false;
    hits = matches.filter(row => active === 'all' || row.kind === active);
    shown = 0;
    start.hidden = hits.length > 0;
    status.textContent = hits.length ? '找到 ' + hits.length + ' 条结果' :
      matches.length ? '本分类没有结果，切换到“全部”可查看其他内容。' : '没有匹配的内容，试试减少关键词。';
    appendRows();
  }
  for (const kind of Object.keys(labels)) {
    const button = create('button', labels[kind]);
    button.type = 'button';
    button.dataset.kind = kind;
    button.addEventListener('click', () => { active = kind; render(); });
    scopes.append(button);
  }
  function restore() {
    const params = new URLSearchParams(location.search);
    active = Object.hasOwn(labels,params.get('type')) ? params.get('type') : 'all';
    input.value = params.get('q') || '';
    render();
  }
  input.form.addEventListener('submit', e => { e.preventDefault(); render(); });
  input.addEventListener('input', e => {
    clearTimeout(timer);
    if (!e.isComposing) timer = setTimeout(render,100);
  });
  input.addEventListener('compositionend',render);
  more.addEventListener('click', () => {
    const next = shown;
    appendRows();
    results.children[next]?.querySelector('a').focus();
  });
  window.addEventListener('popstate',restore);
  restore();
})();
