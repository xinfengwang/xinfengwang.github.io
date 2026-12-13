(() => {
  const form = document.getElementById('article-filters');
  const query = document.getElementById('archive-query');
  if (!form || !query) return;
  const entries = Array.from(document.querySelectorAll('.archive-entry'),
    el => ({el, text: el.textContent.toLowerCase()}));
  query.value = new URLSearchParams(location.search).get('q') || '';
  function filter() {
    const q = query.value.trim();
    const terms = q.toLowerCase().split(/\s+/);
    let count = 0;
    entries.forEach(({el, text}) => {
      el.hidden = !terms.every(t => text.includes(t));
      if (!el.hidden) count++;
    });
    document.getElementById('archive-count').textContent =
      (q ? '找到 ' + count + ' / ' : '共 ') + entries.length + ' 篇文章，按开发阶段排列。';
    document.getElementById('archive-empty').hidden = count > 0;
    const url = new URL(location.href);
    url.search = '';
    if (q) url.searchParams.set('q', q);
    history.replaceState(null, '', url);
  }
  form.hidden = false;
  form.addEventListener('submit', e => e.preventDefault());
  form.addEventListener('input', filter);
  form.addEventListener('reset', () => setTimeout(filter, 0));
  filter();
})();
