(() => {
  const themeToggle = document.getElementById('theme-toggle');
  if (themeToggle) {
    const applyTheme = (theme) => {
      document.documentElement.dataset.theme = theme;
      try { localStorage.setItem('theme', theme); } catch (_) {}
      themeToggle.textContent = theme === 'dark' ? '☀' : '◐';
      themeToggle.setAttribute('aria-label', theme === 'dark' ? '切换到浅色主题' : '切换到深色主题');
    };
    applyTheme(document.documentElement.dataset.theme || 'light');
    themeToggle.addEventListener('click', () => {
      applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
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

    article.querySelectorAll('table').forEach(table => {
      const wrap = document.createElement('div');
      wrap.className = 'article-table-scroll';
      table.before(wrap);
      wrap.appendChild(table);
    });

    article.querySelectorAll('pre').forEach(pre => {
      const wrap = document.createElement('div');
      wrap.className = 'code-wrap';
      pre.parentNode.insertBefore(wrap, pre);
      wrap.appendChild(pre);
      const button = document.createElement('button');
      button.className = 'copy-code';
      button.textContent = 'Copy';
      button.addEventListener('click', async () => {
        await navigator.clipboard.writeText(pre.innerText);
        button.textContent = 'Copied';
        setTimeout(() => button.textContent = 'Copy', 1200);
      });
      wrap.appendChild(button);
    });

    const copyLink = document.getElementById('copy-link');
    if (copyLink) {
      copyLink.addEventListener('click', async () => {
        await navigator.clipboard.writeText(window.location.href);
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
          await navigator.clipboard.writeText(window.location.href);
          share.textContent = '链接已复制';
          setTimeout(() => share.textContent = '分享文章', 1400);
        }
      });
    }
  }
})();
