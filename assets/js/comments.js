(() => {
  const section = document.querySelector('#comments[data-issue]');
  if (!section) return;
  const button = section.querySelector('button');
  const status = section.querySelector('[role=status]');
  const list = section.querySelector('ol');
  const thread = section.querySelector('a').href;
  const api = 'https://api.github.com/repos/xinfengwang/xinfengwang.github.io/issues/';
  const endpoint = api + section.dataset.issue + '/comments?per_page=100';
  const topics = new Map();
  const frequent = document.createElement('details');
  frequent.className = 'feedback-records';
  frequent.hidden = true;
  section.before(frequent);

  function refreshTopics() {
    frequent.replaceChildren();
    const summary = document.createElement('summary');
    summary.textContent = '读者常问 · 按原文章节查看答疑';
    frequent.append(summary);
    for (const [path, answers] of topics) {
      if (answers.size < 2) continue;
      const row = document.createElement('p');
      const a = document.createElement('a');
      a.href = path;
      const heading = a.pathname === location.pathname && document.getElementById(a.hash.slice(1));
      const post = JSON.parse(document.querySelector('#reading-catalog').textContent).find(x => x.url === a.pathname);
      a.textContent = heading?.querySelector('.point-title')?.textContent || heading?.textContent?.slice(0, 40) ||
        post?.title || '面试笔记';
      row.append(a);
      for (const [i, id] of [...answers.values()].slice(-3).entries()) {
        const reply = document.createElement('a');
        reply.href = thread + '#issuecomment-' + id;
        reply.textContent = '答疑 ' + (i + 1);
        row.append(' · ', reply);
      }
      frequent.append(row);
    }
    frequent.hidden = frequent.childElementCount === 1;
  }

  function render(item) {
    const row = document.createElement('li');
    const link = document.createElement('a');
    link.href = thread + '#issuecomment-' + item.id;
    link.textContent = '@' + (item.user?.login || 'ghost') + ' · ' +
      new Date(item.created_at).toLocaleDateString('zh-CN');
    const body = document.createElement('p');
    body.textContent = item.body;
    const source = item.user?.login === 'github-actions[bot]' &&
      item.body.match(/^@([\w-]+) [\s\S]*?\n\n参考 https:\/\/xinfengwang\.github\.io(\/[\w/#-]+)\n\n（博客 AI 助手自动回复 · 原留言 \d+）$/);
    if (source && !source[2].startsWith('//')) {
      const [, reader, path] = source;
      const ref = document.createElement('a');
      ref.href = path;
      ref.textContent = '查看参考章节 ↗';
      body.textContent = item.body.split('\n\n参考 ')[0];
      body.append(document.createElement('br'), '博客 AI 助手 · ', ref);
      if (!topics.has(path)) topics.set(path, new Map());
      topics.get(path).set(reader, item.id);
    }
    row.append(link, body);
    return row;
  }

  let page = 1;
  async function load() {
    if (button.disabled) return;
    observer?.disconnect();
    button.disabled = true;
    status.textContent = '正在读取公开评论…';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(endpoint + '&page=' + page, {
        signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer'
      });
      if (!response.ok) throw new Error();
      const items = await response.json();
      if (page === 1) { list.replaceChildren(); topics.clear(); }
      const rows = items.map(render);
      list.append(...rows);
      refreshTopics();
      const more = response.headers.get('Link')?.includes('rel="next"');
      page = more ? page + 1 : 1;
      button.textContent = more ? '加载更多' : '刷新评论';
      status.textContent = list.children.length ? '已显示 ' + list.children.length + ' 条评论' : '还没有评论，欢迎留下你的问题或经验。';
    } catch {
      status.textContent = '暂时无法加载评论，请稍后重试或直接打开 GitHub 讨论帖。';
      button.textContent = '重新加载';
    } finally {
      clearTimeout(timer);
      button.disabled = false;
    }
  }

  const observer = 'IntersectionObserver' in window ?
    new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) load();
    }, { rootMargin: '200px' }) : null;
  button.hidden = false;
  button.addEventListener('click', load);
  observer?.observe(section);
})();
