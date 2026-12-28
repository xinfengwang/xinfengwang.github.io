(() => {
  const bank = document.querySelector('[data-interview-bank]');
  if (!bank) return;

  const filter = bank.querySelector('.interview-filter');
  const search = bank.querySelector('#interview-search');
  const status = bank.querySelector('.interview-status');
  const outline = bank.querySelector('.interview-outline');
  const index = outline.querySelector('.interview-index');
  const outlineFilter = outline.querySelector('.interview-outline-filter');
  const outlineSearch = outline.querySelector('#interview-outline-search');
  const outlineEmpty = outline.querySelector('.interview-outline-empty');
  const compact = window.matchMedia('(max-width: 900px)');
  const normalize = (value) => value.normalize('NFKC').toLowerCase();
  const tracks = Array.from(index.querySelectorAll('.interview-index-group'), (group) => {
    const name = group.querySelector('.interview-index-title').textContent;
    const entries = Array.from(group.querySelectorAll('a'), (link) => {
      const section = document.getElementById(link.hash.slice(1));
      return {
        link,
        section,
        title: normalize(`${name} ${link.querySelector('span').textContent}`),
        questions: Array.from(section.querySelectorAll('.interview-question'), (item) => ({
          item,
          text: normalize([name, link.querySelector('span').textContent, item.querySelector('h3').textContent,
            item.querySelector('.interview-prompt')?.textContent, item.dataset.keywords,
            ...Array.from(item.querySelectorAll('.interview-answer-body p'), p => p.textContent)].join(' ')),
        })),
      };
    });
    return { group, entries };
  });
  const sections = tracks.flatMap(({ entries }) => entries);
  const all = sections.flatMap(section => section.questions.map(q => q.item));
  const key = 'wx-interview-review-v1';
  const review = new Set();
  const only = bank.querySelector('#review-only');
  const pick = bank.querySelector('#review-pick');
  const reset = bank.querySelector('#review-reset');
  let reviewOnly = false;
  const temporary = () => {
    bank.querySelector('#review-note').textContent = '浏览器无法保存标记，本次修改只在当前页面有效。';
  };
  function loadReview() {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || '[]');
      if (!Array.isArray(saved)) return;
      review.clear();
      all.forEach(item => { if (saved.includes(item.id)) review.add(item.id); });
    } catch { temporary(); }
  }
  loadReview();
  function refreshMark(item) {
    const button = item.querySelector('.review-save');
    button.setAttribute('aria-pressed', String(review.has(item.id)));
    button.textContent = review.has(item.id) ? '已加入 · 移除' : '加入复习';
  }
  const actions = bank.querySelector('#question-actions').content.firstElementChild;
  all.forEach(item => {
    const controls = actions.cloneNode(true);
    controls.setAttribute('aria-labelledby', item.querySelector('h3').id);
    if (!item.querySelector('pre code')) controls.querySelector('.copy-solution').remove();
    item.querySelector('details').before(controls);
    refreshMark(item);
  });
  bank.addEventListener('click', async event => {
    const item = event.target.closest('.interview-question');
    if (!item) return;
    const button = event.target;
    if (button.matches('.review-save')) {
      loadReview();
      if (review.has(item.id)) review.delete(item.id);
      else review.add(item.id);
      try { localStorage.setItem(key, JSON.stringify([...review])); } catch { temporary(); }
      refreshMark(item);
      updateResults();
      if (item.hidden) only.focus();
    }
    if (button.matches('.copy-solution')) {
      const code = item.querySelector('pre code').textContent;
      try {
        await navigator.clipboard.writeText(code);
        button.textContent = '已复制';
        setTimeout(() => { button.textContent = '复制代码'; }, 1600);
      } catch {
        item.querySelector('details').open = true;
        const range = document.createRange();
        range.selectNodeContents(item.querySelector('code'));
        getSelection().removeAllRanges();
        getSelection().addRange(range);
        button.textContent = '已选中，请手动复制';
      }
    }
  });
  only.addEventListener('click', () => {
    reviewOnly = !reviewOnly;
    updateResults();
  });
  reset.addEventListener('click', () => {
    reviewOnly = false;
    search.value = '';
    updateResults();
    search.focus();
  });
  pick.addEventListener('click', () => {
    const visible = all.filter(item => !item.hidden);
    if (!visible.length) return;
    const pool = visible.length > 1 ? visible.filter(item => '#' + item.id !== location.hash) : visible;
    const item = pool[Math.floor(Math.random()*pool.length)];
    item.querySelector('details').open = false;
    outline.open = !compact.matches;
    history.replaceState(null, '', '#' + item.id);
    item.scrollIntoView({block:'start'});
    item.querySelector('h3 a').focus({preventScroll:true});
  });
  let current;
  let frame = 0;

  function revealCurrent() {
    if (!outline.open || !current || current.closest('[hidden]')) return;
    const bounds = index.getBoundingClientRect();
    const row = current.getBoundingClientRect();
    if (row.top < bounds.top) index.scrollTop += row.top - bounds.top - 2;
    if (row.bottom > bounds.bottom) index.scrollTop += row.bottom - bounds.bottom + 2;
  }

  function updateCurrent() {
    frame = 0;
    const readingTop = parseFloat(getComputedStyle(sections[0].section).scrollMarginTop) + 2;
    let next;
    for (const { section, link } of sections) {
      if (section.hidden) continue;
      if (next && section.getBoundingClientRect().top > readingTop) break;
      next = link;
    }
    if (next === current) return;
    current?.removeAttribute('aria-current');
    current = next;
    current?.setAttribute('aria-current', 'location');
    revealCurrent();
  }

  function scheduleCurrent() {
    if (!frame) frame = requestAnimationFrame(updateCurrent);
  }

  function filterOutline() {
    const terms = normalize(outlineSearch.value.trim()).split(/\s+/).filter(Boolean);
    let found = false;
    for (const { group, entries } of tracks) {
      for (const { link, title, section } of entries) {
        link.parentElement.hidden = section.hidden || !terms.every((term) => title.includes(term));
      }
      group.hidden = entries.every(({ link }) => link.parentElement.hidden);
      found ||= !group.hidden;
    }
    outlineEmpty.hidden = found;
    index.scrollTop = 0;
    if (!terms.length) revealCurrent();
  }

  function updateResults() {
    const query = normalize(search.value.trim());
    const terms = query ? query.split(/\s+/) : [];
    let total = 0;
    for (const { section, questions, link } of sections) {
      let matches = 0;
      for (const { item, text } of questions) {
        item.hidden = (reviewOnly && !review.has(item.id)) || !terms.every((term) => text.includes(term));
        if (!item.hidden) matches++;
      }
      section.hidden = matches === 0;
      link.querySelector('small').textContent = matches;
      total += matches;
    }
    status.textContent = total ? '共 ' + total + ' 道题' :
      (reviewOnly && !review.size ? '还未标记题目，点“加入复习”即可保存。' : '没有匹配的题目，试试清除筛选。');
    pick.disabled = !total;
    only.setAttribute('aria-pressed', String(reviewOnly));
    only.textContent = '待复习 ' + review.size;
    reset.hidden = !reviewOnly && !query;
    filterOutline();
    scheduleCurrent();
  }

  index.addEventListener('click', (event) => {
    if (!event.target.closest('a') || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (compact.matches) outline.open = false;
  });
  outline.addEventListener('toggle', revealCurrent);
  outlineSearch.addEventListener('input', filterOutline);
  compact.addEventListener('change', () => {
    outline.open = !compact.matches;
    scheduleCurrent();
  });
  const siteHeader = document.querySelector('.site-header');
  if (siteHeader) {
    const placeOutline = () => {
      bank.style.setProperty('--interview-sticky-top', `${getComputedStyle(siteHeader).position === 'sticky' ? Math.ceil(siteHeader.getBoundingClientRect().height) + 12 : 12}px`);
      scheduleCurrent();
    };
    new ResizeObserver(placeOutline).observe(siteHeader);
    placeOutline();
  }
  window.addEventListener('scroll', scheduleCurrent, { passive: true });
  window.addEventListener('resize', scheduleCurrent);
  bank.addEventListener('toggle', scheduleCurrent, true);
  search.addEventListener('input', updateResults);
  outline.open = !compact.matches;
  outlineFilter.hidden = false;
  filterOutline();
  updateResults();
  filter.hidden = false;
  function jumpToQuestion() {
    const item = document.getElementById(location.hash.slice(1));
    if (!item?.matches('.interview-question')) return;
    if (item.hidden) {
      search.value = '';
      reviewOnly = false;
      updateResults();
    }
    requestAnimationFrame(() => item.scrollIntoView({block:'start'}));
  }
  function syncReview() {
    loadReview();
    all.forEach(refreshMark);
    updateResults();
  }
  window.addEventListener('storage', e => { if (e.key === key || e.key === null) syncReview(); });
  window.addEventListener('pageshow', e => { if (e.persisted) syncReview(); });
  window.addEventListener('hashchange', jumpToQuestion);
  jumpToQuestion();
})();
