(() => {
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.target.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"])')) return;
    if (((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') || (event.key === '/' && !event.ctrlKey && !event.metaKey)) {
      event.preventDefault();
      const field = document.getElementById('site-search');
      if (field) { field.focus(); field.select(); }
      else document.querySelector('.search-link')?.click();
    }
  });
  const themeToggle = document.getElementById('theme-toggle');
  if (themeToggle) {
    themeToggle.hidden = false;
    const media = matchMedia('(prefers-color-scheme: dark)');
    let manual = false;
    try { manual = !!localStorage.getItem('theme'); } catch (_) {}
    const applyTheme = (theme) => {
      document.documentElement.dataset.theme = theme;
      document.querySelector('meta[name="theme-color"]').content = theme === 'dark' ? '#17191c' : '#ffffff';
      themeToggle.textContent = theme === 'dark' ? '☀' : '◐';
      themeToggle.setAttribute('aria-label', theme === 'dark' ? '切换到浅色主题' : '切换到深色主题');
    };
    applyTheme(document.documentElement.dataset.theme || 'light');
    media.addEventListener('change', e => { if (!manual) applyTheme(e.matches ? 'dark' : 'light'); });
    themeToggle.addEventListener('click', () => {
      manual = true;
      applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
      try { localStorage.setItem('theme', document.documentElement.dataset.theme); } catch (_) {}
    });
  }

  const article = document.querySelector('.article-body');
  const readingTime = document.getElementById('reading-time');
  if (article && readingTime) {
    const prose = article.cloneNode(true);
    prose.querySelectorAll('pre, .mermaid, figure, svg, script, style, [hidden], .chapter-questions').forEach(node => node.remove());
    const walker = document.createTreeWalker(prose, NodeFilter.SHOW_TEXT);
    const parts = [];
    while (walker.nextNode()) parts.push(walker.currentNode.textContent);
    const text = parts.join(' ');
    const han = text.match(/\p{Script=Han}/gu)?.length ?? 0;
    const words = text.replace(/\p{Script=Han}/gu, ' ').match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
    const minutes = Math.max(1, Math.ceil(han / 500 + words / 230));
    readingTime.textContent = `约 ${minutes} 分钟`;
  }
  if (article) {

    const progressBar = document.getElementById('reading-progress-bar');
    if (progressBar) {
      const updateProgress = () => {
        const rect = article.getBoundingClientRect();
        const articleTop = window.scrollY + rect.top;
        const articleHeight = article.offsetHeight;
        const viewport = window.innerHeight;
        const max = Math.max(1, articleHeight - viewport * 0.35);
        const current = Math.min(max, Math.max(0, window.scrollY - articleTop + viewport * 0.2));
        progressBar.style.width = `${Math.min(100, (current / max) * 100)}%`;
      };
      updateProgress();
      window.addEventListener('scroll', updateProgress, { passive: true });
      window.addEventListener('resize', updateProgress);
    }

    const headings = [...article.querySelectorAll('h2, h3')];
    const tocList = document.getElementById('toc-list');
    const mobileToc = document.getElementById('mobile-toc');
    const mobileTocList = document.getElementById('mobile-toc-list');
    if (mobileToc) {
      const close = () => { mobileToc.open = false; };
      document.addEventListener('click', e => { if (!mobileToc.contains(e.target)) close(); });
      document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && mobileToc.open) {
          close();
          mobileToc.querySelector('summary').focus({preventScroll:true});
        }
      });
      mobileToc.addEventListener('focusout', e => {
        if (e.relatedTarget && !mobileToc.contains(e.relatedTarget)) close();
      });
    }
    if (tocList && headings.length) {
      document.getElementById('toc').hidden = false;
      headings.forEach((h, i) => {
        if (!h.id) h.id = `section-${i + 1}`;
        const a = document.createElement('a');
        a.href = `#${h.id}`;
        a.textContent = h.textContent;
        a.dataset.text = h.textContent.toLowerCase();
        a.className = h.tagName === 'H3' ? 'toc-h3' : 'toc-h2';
        tocList.appendChild(a);
        if (mobileTocList) {
          const mobileLink = a.cloneNode(true);
          mobileLink.addEventListener('click', () => { mobileToc.open = false; });
          mobileTocList.appendChild(mobileLink);
        }
      });

      if (mobileTocList) mobileToc.hidden = false;

      const links = [...tocList.children];
      let active = -1;
      function highlight() {
        let index = 0;
        headings.forEach((heading, i) => {
          if (heading.getBoundingClientRect().top <= 135) index = i;
        });
        if (index === active) return;
        active = index;
        const current = document.getElementById('mobile-section');
        if (current) current.textContent = headings[index].textContent;
        const mobileLinks = mobileTocList?.children;
        if (mobileLinks) {
          mobileTocList.querySelector('[aria-current]')?.removeAttribute('aria-current');
          mobileLinks[index]?.setAttribute('aria-current','location');
        }
        links.forEach((link, i) => {
          link.classList.toggle('current', i === index);
          if (i === index) link.setAttribute('aria-current', 'location');
          else link.removeAttribute('aria-current');
        });
        const panel = tocList.closest('.volume-reader .toc');
        if (!panel || panel.matches(':hover, :focus-within') || !links[index].offsetHeight) return;
        const offset = links[index].getBoundingClientRect().top - panel.getBoundingClientRect().top;
        if (offset < 0 || offset + links[index].offsetHeight > panel.clientHeight) {
          panel.scrollTop += offset - panel.clientHeight / 2;
        }
      }
      highlight();
      window.addEventListener('scroll', highlight, {passive: true});
      window.addEventListener('resize', highlight);
    }

    const toggle = document.getElementById('outline-toggle');
    toggle?.addEventListener('click', () => {
      const panel = document.getElementById('outline-links');
      panel.hidden = !panel.hidden;
      toggle.setAttribute('aria-expanded', String(!panel.hidden));
      toggle.textContent = panel.hidden ? '展开' : '收起';
    });

    // Keep the initial outline short. A search also exposes the individual
    // implementation notes and technology comparison rows, in reading order.
    const topics = [...article.querySelectorAll('.point-list > p, .stack-table tbody tr')].map(node => ({
      id: node.id,
      title: node.querySelector('.point-title, th').textContent,
      text: node.textContent.toLowerCase()
    }));
    function enableSearch(input, nav, empty) {
      if (!input || !nav) return;
      const original = [...nav.children];
      input.addEventListener('input', () => {
        const query = input.value.trim().toLowerCase();
        const terms = query.split(/\s+/);
        const matches = text => terms.every(term => text.includes(term));
        original.forEach(a => a.hidden = !matches(a.dataset.text));
        nav.querySelectorAll('.point-hit').forEach(a => a.remove());
        if (query) {
          for (const topic of topics) {
            if (!matches(topic.text)) continue;
            const link = document.createElement('a');
            link.href = '#' + topic.id;
            link.className = 'point-hit';
            link.textContent = topic.title;
            if (nav === mobileTocList) link.addEventListener('click', () => { mobileToc.open = false; });
            nav.append(link);
          }
        }
        if (empty) empty.hidden = !!nav.querySelector('a:not([hidden])');
      });
    }
    enableSearch(document.getElementById('toc-filter'), tocList, document.getElementById('toc-empty'));
    enableSearch(document.getElementById('mobile-toc-filter'), mobileTocList, document.getElementById('mobile-toc-empty'));

    // Tab to a scrollable block only when it actually overflows the reading column.
    const scrollBlocks = new ResizeObserver(entries => {
      for (const { target } of entries) {
        if (target.scrollWidth > target.clientWidth + 1) target.tabIndex = 0;
        else target.removeAttribute('tabindex');
      }
    });
    article.querySelectorAll('table').forEach((table, i) => {
      const wrap = document.createElement('div');
      wrap.className = 'article-table-scroll';
      table.before(wrap);
      wrap.appendChild(table);
      wrap.setAttribute('role', 'group');
      const title = table.caption?.textContent || table.querySelector('th')?.textContent || '';
      wrap.setAttribute('aria-label', ('表格 ' + (i + 1) + ' ' + title).trim());
      scrollBlocks.observe(wrap);
    });

    article.querySelectorAll('pre').forEach(pre => {
      const wrap = document.createElement('div');
      wrap.className = 'code-wrap';
      pre.parentNode.insertBefore(wrap, pre);
      wrap.appendChild(pre);
      scrollBlocks.observe(pre);
      const button = document.createElement('button');
      button.className = 'copy-code';
      button.textContent = '复制';
      button.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(pre.innerText); }
        catch { window.prompt('手动复制代码', pre.innerText); return; }
        button.textContent = '已复制';
        setTimeout(() => button.textContent = '复制', 1200);
      });
      wrap.appendChild(button);
    });

    const copyLink = document.getElementById('copy-link');
    if (copyLink) {
      copyLink.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(window.location.href); }
        catch { window.prompt('手动复制链接', location.href); return; }
        copyLink.textContent = '已复制';
        copyLink.dataset.done = 'true';
        setTimeout(() => {
          copyLink.textContent = '复制文章链接';
          copyLink.dataset.done = 'false';
        }, 1400);
      });
    }

    const share = document.getElementById('share-article');
    if (share && !document.getElementById('passage-tools')) {
      share.addEventListener('click', async () => {
        if (navigator.share) {
          try {
            await navigator.share({ title: document.title, url: window.location.href });
          } catch (e) {
            if (e.name !== 'AbortError') console.warn(e);
          }
        } else {
          try { await navigator.clipboard.writeText(window.location.href); }
        catch { window.prompt('手动复制链接', location.href); return; }
          share.textContent = '链接已复制';
          setTimeout(() => share.textContent = '分享文章', 1400);
        }
      });
    }
  }
})();
