import test from 'node:test';
import assert from 'node:assert/strict';
import metrics from '../../assets/js/metrics.js';
import { search, articles, pending, passes } from './reply.mjs';
import { units, measure, price, allowance, merge, today } from './ops.mjs';

test('Shanghai Monday boundaries', () => {
  const at = Date.parse('2026-12-27T16:00:00Z');
  assert.equal(metrics.week(at-1),'2026-12-21');
  assert.equal(metrics.week(at),'2026-12-28');
  assert.equal(today(at),'2026-12-28');
});
test('only event codes; omit query, anchor, paths and recipient information', () => {
  const site = 'https://xinfengwang.github.io';
  const catalog = new Map([['/test/',6]]);
  const code = url => metrics.event(new URL(url,site), '/',catalog);
  assert.equal(code('/test/?q=private#x'),'a6');
  assert.equal(code('https://github.com/xinfengwang/xinfengwang.github.io/issues/6#issuecomment-1'),'talk');
  assert.equal(code('https://example.org/private?user=2'),'out');
  assert.equal(code('mailto:a@example.org'),null);
  assert.equal(code('/#anchor'),null);
  assert.equal(metrics.event(new URL('/test/#x',site),'/test/',catalog),null);
  assert.throws(() => metrics.key('2026-12-21','out?private'));
});
test('views, clicks, missing keys and unavailable endpoints are distinct',async () => {
  const t = await metrics.totals('2026-12-21',[6],async (url,opts) => {
    assert.equal(opts.referrerPolicy,'no-referrer');
    assert.equal(opts.credentials,'omit');
    if (url.endsWith('_talk')) return new Response(null,{status:404});
    if (url.endsWith('_out')) throw Error('offline');
    return Response.json({ key:url.split('/').pop(), value:url.endsWith('_a6')?'4':'9' });
  });
  assert.deepEqual([t.views,t.clicks,t.talk,t.out],[18,4,0,null]);
});
test('search retrieves related articles and interview notes with source anchors', () => {
  const posts = articles();
  assert.ok(search(posts,6,'检索 RRF 排名融合 RAG',[]).some(x => x.path.includes('/agent-context/#')));
  assert.ok(search(posts,6,'什么是智能体记忆？为什么 Agent 需要记忆？',[]).some(x => x.path === '/interviews/#agent-1'));
});
test('one weak dimension or refusal blocks publication', () => {
  const review = {allow:true, accuracy:5,relevance:4,coverage:5,support:5};
  assert.ok(passes(review));
  assert.ok(!passes({...review, support:3}));
  assert.ok(!passes({...review, allow:false}));
});
test('backfill older than 30h and store no raw messages', () => {
  const reader = {id:14, created_at:'2026-12-26T08:10:00Z',user:{type:'User',login:'reader'},body:'question?'};
  assert.ok(pending([reader],14,Date.parse('2027-01-08')));
  const data = {items:{},days:{}};
  const patch = {usage:units(),rows:[{n:6,id:14,hash:'f'.repeat(64),body:'do not store',state:'ready'}]};
  merge(data,patch,[],'2026-12-26');
  assert.equal(data.items[14].state,'retry');
  merge(data,patch,[14],'2026-12-26');
  assert.equal(data.items[14].state,'answered');
  assert.ok(!JSON.stringify(data).includes('do not store'));
});
test('meter cache hits, output and missing usage without exceeding budget intentionally', () => {
  const u = units();
  measure(u,{prompt_tokens:2000,prompt_cache_hit_tokens:1000,completion_tokens:1000});
  assert.equal(price(u),0.01004);
  assert.equal(allowance(u,0.15),0);
  measure(u,null);
  assert.equal(u.unknown,1);
  assert.equal(allowance(u,0.22),0);
});
