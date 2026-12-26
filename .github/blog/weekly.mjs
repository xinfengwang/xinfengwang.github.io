import { appendFileSync } from 'node:fs';
import metrics from '../../assets/js/metrics.js';
import { ledger, github, units, addUsage, price, today, save } from './ops.mjs';
import { articles, thread, marker } from './reply.mjs';

const base = 'https://github.com/xinfengwang/xinfengwang.github.io';
const day = 86400000;
const now = Date.now();
const scheduled = process.env.GITHUB_EVENT_NAME === 'schedule';
const start = metrics.week(now - (scheduled ? 7*day : 0));
const from = Date.parse(start + 'T00:00:00+08:00');
const until = Math.min(from + 7*day, now);
const inside = stamp => Date.parse(stamp) >= from && Date.parse(stamp) < until;
const posts = articles();
const { data } = await ledger();
const traffic = await metrics.totals(start,[...posts.keys()]);
const usage = units();
for (const [date,u] of Object.entries(data.days)) if (date >= start && date <= today(until-1)) addUsage(usage,u);
const stats = [], waiting = [], topics = new Map(), delays = [], scores = [];
let total = 0, questions = 0, replied = 0, skipped = 0, bot = 0;
for (const [n,post] of posts) {
  const rows = await thread(n);
  let count = 0;
  for (const [i,c] of rows.entries()) {
    if (c.user?.type !== 'User' || c.user.login === 'xinfengwang' || Date.parse(c.created_at) >= until) continue;
    const item = data.items[c.id];
    const match = rows.slice(i+1).find(x =>
      (x.user?.login === 'github-actions[bot]' && x.body.includes(marker(c.id))) ||
      (x.user?.login === 'xinfengwang' && x.body.toLowerCase().includes('@' + c.user.login.toLowerCase())));
    const thisWeek = inside(c.created_at);
    if (thisWeek) { total++; count++; }
    if (item?.state === 'skip') { if (thisWeek) skipped++; continue; }
    if (!match || (item?.state === 'edited' && Date.parse(c.updated_at) > Date.parse(match.created_at))) {
      waiting.push('[' + post.title + ' · ' + c.id + '](' + base + '/issues/' + n + '#issuecomment-' + c.id + ')');
    }
    if (!thisWeek) continue;
    if (item?.kind === 'question') questions++;
    if (match && inside(match.created_at)) {
      replied++;
      if (match.user.type === 'Bot') bot++;
      delays.push((Date.parse(match.created_at)-Date.parse(c.created_at))/60000);
    }
    if (item?.scores) scores.push(item.scores);
    if (item?.source && item.state !== 'skip') topics.set(item.source,(topics.get(item.source)||0)+1);
  }
  stats.push({ n, title: post.title, count, pv: traffic['v'+n], clicks: traffic['a'+n] });
}
const changes = await github('/commits?sha=main&path=_posts&per_page=100&since=' + new Date(from).toISOString() +
  '&until=' + new Date(until).toISOString());
const runs = await github('/actions/workflows/blog-comments.yml/runs?per_page=100&created=' +
  encodeURIComponent(new Date(from).toISOString() + '..' + new Date(until).toISOString()));
const failed = runs.workflow_runs.filter(r => ['failure','timed_out'].includes(r.conclusion));
const mean = list => list.length ? (list.reduce((a,b) => a+b,0)/list.length).toFixed(1) : '—';
const num = value => value ?? '暂不可用';
const rows = [
  '# 博客周报 · ' + start + ' 至 ' + today(until-1) + (scheduled ? '' : '（截至当前）'),
  '北京时间 · [阅读统计](https://xinfengwang.github.io/stats/) · [答疑任务](' + base + '/actions/workflows/blog-comments.yml)',
  '## 阅读与点击',
  '全站浏览 **' + num(traffic.views) + '** 次，站内文章点击 **' + num(traffic.clicks) +
    '** 次，讨论入口点击 ' + num(traffic.talk) + ' 次，其他外链点击 ' + num(traffic.out) + ' 次。',
  '| 文章 | 浏览 | 站内点击 | 留言 |\n| --- | ---: | ---: | ---: |\n' +
    stats.sort((a,b) => (b.pv||0)-(a.pv||0)).map(x => '| [' + x.title + '](' + base + '/issues/' + x.n + ') | ' +
      num(x.pv) + ' | ' + num(x.clicks) + ' | ' + x.count + ' |').join('\n'),
  '2026-12-26 开始采集。公开计数可能受干扰，浏览次数包含刷新。暂无记录显示 0，接口异常单独标明。',
  '## 答疑与复核',
  '新增读者留言 ' + total + ' 条，其中模型识别提问 ' + questions + ' 条，跳过 ' + skipped +
    ' 条。期内已回复 ' + replied + ' 条（机器人 ' + bot + ' 条），平均首次响应 ' + mean(delays) + ' 分钟。回复不代表问题已解决。',
  '已审核 ' + scores.length + ' 条。准确性、相关性、完整性、依据充分性均分依次为 ' +
    [0,1,2,3].map(i => mean(scores.map(s => s[i]))).join(' / ') + '（满分 5）。',
  '### 待复核与跨周未答 · ' + waiting.length,
  waiting.length ? waiting.map(x => '- ' + x).join('\n') : '目前没有未答留言。',
  '### 建议补充的章节',
  [...topics].filter(([,k]) => k >= 2).sort((a,b) => b[1]-a[1]).slice(0,6)
    .map(([url,k]) => '- [' + url + '](https://xinfengwang.github.io' + url + ') 涉及 ' + k + ' 条讨论，可补充 FAQ 或案例。').join('\n') ||
    '尚无重复引用的章节，继续观察。',
  '本周正文提交（最多 100 条） ' + (changes.map(c => '[' + c.sha.slice(0,7) + '](' + base + '/commit/' + c.sha + ')').join(' · ') || '无'),
  '## DeepSeek Flash 与任务健康',
  'API 共 ' + usage.calls + ' 次（含测试 ' + usage.tests + ' 次）。输入 ' + (usage.hit+usage.miss) + ' tokens，其中缓存命中 ' +
    usage.hit + '，输出 ' + usage.out + ' tokens。按高峰单价估算 ¥' + price(usage).toFixed(4) +
    '，缺少用量的调用 ' + usage.unknown + ' 次。仅统计接入后记录到的用量，实际以账单为准。',
  '期内任务 ' + runs.total_count + ' 次，最近 ' + runs.workflow_runs.length + ' 次中的失败或超时记录 ' +
    (failed.map(r => '[运行 ' + r.id + '](' + base + '/actions/runs/' + r.id + ')').join(' · ') || '无')
];
const report = rows.join('\n\n') + '\n';
appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
const path = 'reports/' + start + '.md';
const tree = await github('/git/trees/blog-ops?recursive=1');
const previous = tree.tree.find(f => f.path === path);
await save(path, report, previous?.sha);
console.log(base + '/blob/blog-ops/' + path);
