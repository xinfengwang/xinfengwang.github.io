// One public counter per event bucket. No visitor ID, page URL, query or referrer.
(() => {
  const origin = 'https://xinfengwang.github.io';
  const endpoint = 'https://countapi.mileshilliard.com/api/v1/';
  const opts = { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', redirect: 'error' };
  function week(now = Date.now()) {
    const d = new Date(now + 8 * 3600000);
    d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
    return d.toISOString().slice(0, 10);
  }
  function key(date, code) {
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || !/^(v\d+|a[1-9]\d*|out|talk)$/.test(code)) throw Error('Invalid bucket');
    return 'xfb72c9_' + date.replaceAll('-', '') + '_' + code;
  }
  function event(url, current, articles) {
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    if (url.origin !== origin) return url.hostname === 'github.com' &&
      /^\/xinfengwang\/xinfengwang\.github\.io\/issues(?:\/|$)/.test(url.pathname) ? 'talk' : 'out';
    const article = articles.get(url.pathname);
    return article && current !== url.pathname ? 'a' + article : null;
  }
  async function totals(date, ids, request = fetch) {
    const codes = ['v0', 'out', 'talk', ...ids.flatMap(id => ['v' + id, 'a' + id])];
    const values = {};
    async function worker() {
      while (codes.length) {
        const code = codes.shift();
        try {
          const r = await request(endpoint + 'get/' + key(date, code), { ...opts, signal: AbortSignal.timeout(8000) });
          if (r.status === 404) { values[code] = 0; continue; }
          if (!r.ok) throw Error();
          const data = await r.json();
          const v = Number(data.value);
          if (data.key !== key(date, code) || !Number.isSafeInteger(v) || v < 0) throw Error();
          values[code] = v;
        } catch { values[code] = null; }
      }
    }
    await Promise.all([worker(), worker(), worker()]);
    const sum = prefix => {
      const group = Object.keys(values).filter(k => k.startsWith(prefix)).map(k => values[k]);
      return group.includes(null) ? null : group.reduce((a,b) => a+b, 0);
    };
    return { ...values, views: sum('v'), clicks: sum('a') };
  }
  if (typeof module !== 'undefined') { module.exports = { week, key, event, totals }; return; }

  const catalog = JSON.parse(document.querySelector('#reading-catalog').textContent);
  const articles = new Map(catalog.filter(x => x.issue).map(x => [x.url, x.issue]));
  const dashboard = document.querySelector('#traffic');
  if (dashboard) {
    const pick = dashboard.querySelector('select');
    let requestNo = 0;
    async function refresh() {
      const seq = ++requestNo;
      const start = week(Date.now() - Number(pick.value) * 604800000);
      const status = dashboard.querySelector('[role=status]');
      status.textContent = '正在读取 ' + start + ' 当周的公开计数…';
      dashboard.querySelectorAll('[data-count]').forEach(el => el.textContent = '…');
      const data = await totals(start, [...articles.values()]);
      if (seq !== requestNo) return;
      dashboard.querySelectorAll('[data-count]').forEach(el => {
        el.textContent = data[el.dataset.count]?.toLocaleString('zh-CN') ?? '—';
      });
      const max = Math.max(1, ...[...articles.values()].map(id => data['v' + id] || 0));
      dashboard.querySelectorAll('[data-bar]').forEach(el => {
        el.style.width = 100 * (data[el.dataset.bar] || 0) / max + '%';
      });
      status.textContent = start + ' 起 · 北京时间周一至周日' +
        (Object.values(data).includes(null) ? ' · 部分计数暂不可用，以 — 表示' : '');
    }
    pick.addEventListener('change', refresh);
    refresh();
    return;
  }
  if (location.origin !== origin || navigator.doNotTrack === '1' || navigator.globalPrivacyControl ||
      navigator.webdriver || /bot\b|spider|crawler|preview/i.test(navigator.userAgent)) return;
  function hit(code) {
    if (!code || !navigator.onLine) return;
    fetch(endpoint + 'hit/' + key(week(), code), { ...opts, keepalive: true }).catch(() => {});
  }
  function visible() {
    if (document.visibilityState !== 'visible') return;
    document.removeEventListener('visibilitychange', visible);
    hit('v' + (articles.get(location.pathname) || 0));
  }
  document.addEventListener('visibilitychange', visible);
  visible();
  for (const type of ['click', 'auxclick']) {
    document.addEventListener(type, e => {
      const anchor = e.target.closest?.('a[href]');
      if (!anchor || !e.isTrusted || e.button !== (type === 'click' ? 0 : 1)) return;
      const code = event(new URL(anchor.href, location.href), location.pathname, articles);
      queueMicrotask(() => { if (!e.defaultPrevented) hit(code); });
    }, true);
  }
})();
