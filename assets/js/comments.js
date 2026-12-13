(() => {
  const section = document.querySelector('#comments[data-issue]');
  if (!section) return;
  const button = section.querySelector('button');
  const status = section.querySelector('[role=status]');
  const list = section.querySelector('ol');
  const thread = section.querySelector('a').href;
  const api = 'https://api.github.com/repos/xinfengwang/xinfengwang.github.io/issues/';
  const endpoint = api + section.dataset.issue + '/comments?per_page=100';

  function render(item) {
    const row = document.createElement('li');
    const link = document.createElement('a');
    link.href = thread + '#issuecomment-' + item.id;
    link.textContent = '@' + (item.user?.login || 'ghost') + ' · ' +
      new Date(item.created_at).toLocaleDateString('zh-CN');
    const body = document.createElement('p');
    body.textContent = item.body;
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
      const rows = (await response.json()).map(render);
      if (page === 1) list.replaceChildren();
      list.append(...rows);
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
