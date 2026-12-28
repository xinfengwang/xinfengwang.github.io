(() => {
  'use strict';
  const key = 'wx-reading-v1';
  const catalogNode = document.getElementById('reading-catalog');
  if (!catalogNode) return;
  let catalog;
  try { catalog = JSON.parse(catalogNode.textContent); } catch (_) { return; }
  const byPath = new Map(catalog.map(post => [post.url, post]));
  const records = {};
  const settings = {};
  const emptyRecord = {percent:0, read:false, saved:false, updated:0, heading:'', anchor:''};
  let storageOK = true;
  function readState() {
    try {
      const stored = JSON.parse(localStorage.getItem(key) || '{}');
      // Keep record references used by the open article and ignore unknown URLs.
      for (const path of byPath.keys()) {
        const item = stored?.records?.[path];
        if (!item || typeof item !== 'object') {
          if (records[path]) Object.assign(records[path], emptyRecord);
          continue;
        }
        Object.assign(records[path] ||= {}, {
          percent: Math.min(100, Math.max(0, Number(item.percent) || 0)),
          read: item.read === true, saved: item.saved === true,
          updated: Number(item.updated) || 0,
          heading: typeof item.heading === 'string' ? item.heading : '',
          anchor: typeof item.anchor === 'string' ? item.anchor : ''
        });
      }
      for (const name of ['size','font','width']) settings[name] = stored?.settings?.[name];
      storageOK = true;
    } catch (_) { storageOK = false; }
  }
  readState();
  const announce = message => {
    const status = document.getElementById('reader-status') || document.getElementById('library-status');
    if (status) status.textContent = message;
  };
  // A tab that opened earlier must not write a stale copy of the entire shelf.
  function persist(target, patch) {
    if (storageOK) readState();
    Object.assign(target, patch);
    try { localStorage.setItem(key, JSON.stringify({ records, settings })); storageOK = true; return true; }
    catch (_) { storageOK = false; announce('浏览器无法保存阅读记录，本次更改仅在当前页面有效。'); return false; }
  }
  if (!storageOK) announce('浏览器无法保存阅读记录；收藏、进度与设置仅在当前页面有效。');
  function applySettings() {
    for (const [name, allowed] of Object.entries({size:['normal','large','larger'],font:['sans','serif'],width:['normal','wide']})) {
      const value = allowed.includes(settings[name]) ? settings[name] : allowed[0];
      document.documentElement.dataset[`reader${name[0].toUpperCase()}${name.slice(1)}`] = value;
      const input = document.getElementById(`reader-${name}`);
      if (input) input.value = value;
    }
  }
  applySettings();
  for (const name of ['size','font','width']) {
    document.getElementById(`reader-${name}`)?.addEventListener('change', event => {
      persist(settings, {[name]:event.target.value}); applySettings();
    });
  }
  function updateBadges() {
    document.querySelectorAll('.chapter-link, .chapter-row.published, .series-directory a, .post-card h2 a').forEach(link => {
      const record = records[new URL(link.href, location.href).pathname];
      link.querySelector('.reading-badge')?.remove();
      if (!record || (!record.read && record.percent < 2)) return;
      const badge = document.createElement('span'); badge.className = 'reading-badge';
      badge.textContent = record.read ? '已读' : `读至 ${Math.round(record.percent)}%`;
      (link.querySelector('.chapter-title, h2') || link).append(badge);
    });
    document.querySelectorAll('[data-series-progress]').forEach(el => {
      const posts = catalog.filter(post => post.series === el.dataset.seriesProgress);
      const count = posts.filter(post => records[post.url]?.read).length;
      el.textContent = `本机阅读进度：${count} / ${posts.length} 篇已读 · 阅读记录仅保存在此浏览器`;
    });
  }
  function resumeLink(path, record) {
    return record.anchor && !record.read ? path + '#' + encodeURIComponent(record.anchor) : path;
  }
  function updateReturn() {
    const recent = Object.entries(records).filter(([,r]) => !r.read && r.percent >= 2)
      .sort((a,b) => b[1].updated - a[1].updated);
    document.querySelectorAll('[data-reading-return]').forEach(el => {
      el.replaceChildren();
      el.hidden = true;
      const series = document.querySelector('[data-series-progress]')?.dataset.seriesProgress;
      const journal = el.closest('.development');
      const chapters = journal && new Set([...journal.querySelectorAll('.chapter-link')].map(a => a.pathname));
      const entry = recent.find(([path]) => (!chapters || chapters.has(path)) && (!series || byPath.get(path).series === series));
      if (!entry) return;
      const [path, record] = entry;
      const prefix = document.createElement('span'); prefix.textContent = '接着上次读';
      const link = document.createElement('a'); link.href = resumeLink(path,record); link.textContent = byPath.get(path).title;
      const detail = document.createElement('span'); detail.textContent = `读至 ${Math.round(record.percent)}% →`;
      el.append(prefix,link,detail); el.hidden = false;
    });
  }
  updateBadges();
  updateReturn();
  const refresh = [applySettings,updateBadges,updateReturn];
  function sync() {
    readState();
    refresh.forEach(fn => fn());
  }
  window.addEventListener('storage', e => { if (e.key === key || e.key === null) sync(); });
  window.addEventListener('pageshow', e => { if (e.persisted) sync(); });
  const post = byPath.get(location.pathname);
  const body = document.querySelector('.article-body');
  if (post && body) {
    const record = records[post.url] ||= {...emptyRecord};
    const previous = {...record};
    const save = document.getElementById('reader-save');
    const read = document.getElementById('reader-read');
    function updateButtons() {
      save.textContent = record.saved ? '已收藏 · 取消' : '收藏文章';
      save.setAttribute('aria-pressed', String(record.saved));
      read.textContent = record.read ? '已读 · 取消标记' : '标记已读';
      read.setAttribute('aria-pressed', String(record.read));
    }
    refresh.push(updateButtons);
    updateButtons();
    save.addEventListener('click', () => {
      const ok = persist(record, {saved:!record.saved, updated:Date.now()});
      updateButtons(); if (ok) announce(record.saved ? '已加入我的书架。' : '已取消收藏。');
    });
    read.addEventListener('click', () => {
      const ok = persist(record, {read:!record.read, updated:Date.now()});
      updateButtons(); updateBadges(); if (ok) announce(record.read ? '已标记读完，可继续阅读下一篇。' : '已取消已读标记。');
    });
    const focus = document.getElementById('reader-focus');
    function setFocus(active) {
      document.body.classList.toggle('reader-focus',active);
      focus.setAttribute('aria-pressed', String(active));
      focus.textContent = active ? '退出专注 · Esc' : '专注阅读';
    }
    focus.addEventListener('click', () => setFocus(!document.body.classList.contains('reader-focus')));
    document.addEventListener('keydown', event => { if(event.key === 'Escape') setFocus(false); });
    const resume = document.getElementById('reader-resume');
    if (!location.hash && !previous.read && previous.percent >= 2) {
      const text = document.createElement('p'); text.textContent = `上次读至 ${Math.round(previous.percent)}%${previous.heading ? ' · ' + previous.heading : ''}`;
      const button = document.createElement('button'); button.type = 'button'; button.textContent = '继续上次阅读 →';
      button.addEventListener('click', () => {
        const target = previous.anchor && document.getElementById(previous.anchor);
        const section = target && body.contains(target) ? target : [...body.querySelectorAll('h2,h3')].find(h => h.textContent === previous.heading);
        resume.hidden = true;
        if (section) { section.scrollIntoView(); section.tabIndex = -1; section.focus({preventScroll:true}); }
        else { const top = window.scrollY + body.getBoundingClientRect().top; window.scrollTo({top: top + Math.max(0,body.offsetHeight-window.innerHeight)*previous.percent/100}); }
      });
      resume.append(text,button); resume.hidden = false;
    }
    let changed = false, timer;
    function capture() {
      if (!changed) return;
      const top = window.scrollY + body.getBoundingClientRect().top;
      if (window.scrollY + window.innerHeight < top) return;
      const percent = Math.min(100,Math.max(0,(window.scrollY-top)/Math.max(1,body.offsetHeight-window.innerHeight)*100));
      // Returning to the title should not erase a useful saved position.
      if (percent < 2) return;
      let heading = '', anchor = '';
      for (const el of body.querySelectorAll('h2,h3,.point-list > p[id],.stack-table tbody tr[id]')) {
        if (el.getBoundingClientRect().top > 145) break;
        if (el.matches('h2,h3')) heading = el.textContent;
        if (el.id) anchor = el.id;
      }
      persist(record, {percent, updated:Date.now(), heading, anchor});
      changed = false;
    }
    window.addEventListener('scroll', () => { changed = true; clearTimeout(timer); timer = setTimeout(capture,500); },{passive:true});
    window.addEventListener('pagehide',capture);
    document.addEventListener('visibilitychange',()=>{ if(document.hidden) capture(); });
  }
  const list = document.getElementById('library-items');
  if (list) {
    let selected = 'saved';
    function render() {
      list.replaceChildren();
      const items = Object.entries(records).filter(([,r]) => selected === 'saved' ? r.saved : selected === 'read' ? r.read : r.updated > 0)
        .sort((a,b)=>b[1].updated-a[1].updated);
      const status = document.getElementById('library-status');
      status.textContent = (storageOK ? '' : '浏览器无法保存阅读记录。') + (items.length ? `${items.length} 篇文章` : '这里还没有文章。到 Agent 六讲选一篇开始阅读，或在文章顶部点收藏。');
      for (const [path,record] of items) {
        const item = document.createElement('article'); item.className = 'library-item';
        const h = document.createElement('h2'), link = document.createElement('a');
        link.href = selected === 'recent' ? resumeLink(path,record) : path; link.textContent = byPath.get(path).title; h.append(link);
        const note = document.createElement('p'); note.textContent = `${record.read ? '已读' : '读至 '+Math.round(record.percent)+'%'} · ${new Date(record.updated).toLocaleDateString('zh-CN')}${record.saved ? ' · 已收藏' : ''}`;
        item.append(h,note);
        if (record.saved) {
          const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = '取消收藏';
          remove.setAttribute('aria-label',`取消收藏：${byPath.get(path).title}`);
          remove.addEventListener('click',()=>{persist(record, {saved:false});render();document.querySelector('[data-library-filter="'+selected+'"]').focus();}); item.append(remove);
        }
        list.append(item);
      }
    }
    document.querySelectorAll('[data-library-filter]').forEach(button => button.addEventListener('click',()=>{
      selected = button.dataset.libraryFilter;
      list.hidden=selected==='excerpts';
      document.getElementById('excerpt-items')?.toggleAttribute('hidden',selected!=='excerpts');
      document.querySelectorAll('[data-library-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
      if(selected==='excerpts'){document.dispatchEvent(new CustomEvent('blog:library-excerpts'));}else render();
    }));
    document.getElementById('library-export').addEventListener('click',()=>{
      const lines = ['# 我的博客阅读清单','', '导出的清单用于留存链接，不会自动恢复浏览器阅读记录。',''];
      for (const [path,r] of Object.entries(records).filter(([,r])=>r.saved||r.read||r.updated).sort((a,b)=>b[1].updated-a[1].updated)) {
        const title = byPath.get(path).title.replace(/[\[\]\\]/g,'\\$&');
        lines.push(`- [${r.read ? 'x' : ' '}] [${title}](${new URL(path,location.origin).href})${r.saved ? ' · 收藏' : ''} · 读至 ${Math.round(r.percent)}%`);
      }
      document.dispatchEvent(new CustomEvent('blog:export-excerpts',{detail:{lines}}));
      const url = URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/markdown;charset=utf-8'}));
      const a = document.createElement('a'); a.href=url; a.download='wx-reading-list.md'; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
    });
    refresh.push(() => { if (selected !== 'excerpts') render(); });
    render();
  }
})();
