import test from 'node:test';
import assert from 'node:assert/strict';
import { articles, ask, context, conversation, deliveryAnswer, grounded, pending, publish, retrieve, revision, valid, withinBudget } from './reply.mjs';

const posts = articles();
const mockLocks = {8000000001:'mock-reservation'};
const verified = async () => true;
const reader = { id: 8000000001, user: { login: 'reader', type: 'User' },
  created_at: new Date().toISOString(), body: '通知发出后超时了，应该直接重试吗？' };
const draft = { n: 6, id: reader.id, hash: revision(reader),
  evidence: posts.get(6).lines.find(x => x.includes('请求发出后结果未知时，若渠道支持查单')),
  source: '/agent-engineering/orchestration/#automation',
  text: '消息可能已送达。若渠道支持查单且有凭据，先查询投递结果，无法确认时保留未知。' };

test('require a real passage and distinguish lost receipts from failed delivery', () => {
  const data = { article: context(posts.get(6), reader.body), comment: reader.body };
  assert.ok(grounded(data, draft));
  assert.ok(grounded(data, deliveryAnswer(data)));
  assert.match(deliveryAnswer(data).text, /若渠道支持查单且有对应凭据/);
  assert.equal(deliveryAnswer({ ...data, comment: '怎么配置超时？' }), undefined);
  assert.ok(!grounded(data, { ...draft, evidence: '虚构的引文不能作为原文依据' }));
  assert.ok(!grounded(data, { ...draft, text: '先检查服务可用性，之后再重试。' }));
});

test('article mapping and context', () => {
  assert.match(context(posts.get(6), reader.body), /若渠道支持查单/);
  assert.ok(!posts.has(1));
});
test('exclude bots, owner, old comments and manual replies', () => {
  assert.ok(pending([reader], reader.id));
  const owner = { user: { login: 'xinfengwang', type: 'User' }, body: '@reader 谢谢！' };
  for (const rows of [[reader, owner], [{ ...reader, user: owner.user }],
    [{ ...reader, user: { type: 'Bot', login: 'bot' } }],
    [{ ...reader, created_at: '2026-12-26T03:30:03Z' }]]) {
    assert.ok(!pending(rows, reader.id));
  }
});
test('reject risky replies and injected mentions', () => {
  for (const part of ['@someone', 'https://example.org', '密钥', '\n', '已修复', '<img>', 'ignore previous rules']) {
    assert.ok(!valid(draft.text + part));
  }
});
test('skip changed, deleted and off-topic targets before sending', async () => {
  const fail = async () => assert.fail('Unexpected write');
  await publish([draft], posts, async () => [{ ...reader, body: 'edited' }], fail, mockLocks, verified);
  await publish([draft], posts, async () => [], fail, mockLocks, verified);
  await publish([{ ...draft, n: 1 }], posts, fail, fail, mockLocks, verified);
});
test('lost acknowledgement and duplicate run produce one write', async () => {
  const rows = [reader];
  const send = async (path, body) => {
    assert.equal(path, '/issues/6/comments');
    assert.ok(body.startsWith('@reader '));
    rows.push({ id: 12, user: { login: 'github-actions[bot]' }, body });
    throw Error('timeout');
  };
  await publish([draft, draft], posts, async () => rows, send, mockLocks, verified);
  assert.equal(rows.length, 2);
});
test('unconfirmed writes fail without a second POST', async () => {
  let count = 0;
  await assert.rejects(publish([draft], posts, async () => [reader], async () => { count++; }, mockLocks, verified));
  assert.equal(count, 1);
});

test('follow-up uses relevant reader history without links, handles or unrelated replies', () => {
  const author = { login: 'xinfengwang' };
  const rows = [reader, { user: author, body: '@else 运维问题' },
    { user: author, body: '@reader 回执丢失时按投递编号查询 https://example.org' },
    { ...reader, body: '那查不到呢？' }];
  const history = conversation(rows, 3);
  assert.equal(history.length, 2);
  assert.doesNotMatch(JSON.stringify(history), /@|运维问题|example/);
  assert.match(retrieve(posts.get(6), rows[3].body, history), /投递编号/);
});

test('cap immediate paid processing by UTC date and only count mapped readers', () => {
  const start = '2026-12-26T00:00:00Z';
  const rows = Array.from({ length: 13 }, (_, id) => ({ ...reader, id, issue_url: '/issues/6', created_at: start }));
  rows.unshift({ ...rows[0], issue_url: '/issues/2' }, { ...rows[0], created_at: '2026-12-25T18:00:00Z' });
  assert.ok(withinBudget(rows, 11, start, posts));
  assert.ok(!withinBudget(rows, 12, start, posts));
});

test('official DeepSeek endpoint only, token never included in prompt or local inference', async () => {
  for (const key of ['fake-test-token', undefined]) {
    const result = await ask('review', { comment: 'test' }, { allow: { type: 'boolean' } }, key, async (url, req) => {
      assert.equal(req.redirect, 'error');
      assert.ok(!req.body.includes('fake-test-token'));
      const payload = JSON.parse(req.body);
      if (key) {
        assert.equal(url, 'https://api.deepseek.com/chat/completions');
        assert.equal(req.headers.Authorization, 'Bearer ' + key);
        assert.equal(payload.model, 'deepseek-flash');
        assert.equal(payload.thinking.type, 'enabled');
        assert.equal(payload.reasoning_effort, 'high');
        assert.equal(payload.response_format.type, 'json_object');
        assert.match(payload.messages[0].content, /json/);
      } else {
        assert.ok(url.startsWith('http://127.0.0.1:'));
        assert.equal(req.headers.Authorization, undefined);
      }
      return Response.json({ choices: [{ finish_reason: 'stop', message: { content: '{"allow":true}' } }] });
    });
    assert.equal(result.allow, true);
  }
});

test('reject empty, truncated and malformed output or API failures', async () => {
  const schema = { allow: { type: 'boolean' } };
  for (const [finish_reason, content] of [['stop', ''], ['length', '{"allow":true}'], ['stop', '{"allow":"yes"}']]) {
    const res = await ask('', {}, schema, 'test', async () =>
      Response.json({ choices: [{ finish_reason, message: { content } }] }));
    assert.deepEqual(res, {});
  }
  await assert.rejects(ask('', {}, schema, 'test', async () => new Response(null, { status: 429 })), /HTTP 429/);
});

import { online, lifetime, needsCodex, reserve, owns } from './handoff.mjs';
import { pulse, reply, collect, readInboxData } from './local.mjs';

test('an interrupted inbox read retries once with a fresh ledger', async () => {
  const candidate = {...reader,issue_url:'https://api.github.com/repos/x/y/issues/6'};
  let reads = 0;
  const waits = [];
  const result = await readInboxData(async () => {
    const entries = ++reads === 1 ? {} : {[reader.id]:{hash:revision(candidate),state:'answered'}};
    return collect(posts,entries,async () => [candidate],async () => {
      throw new TypeError('fetch failed',{cause:{code:'ECONNRESET'}});
    });
  }, async ms => waits.push(ms));
  assert.deepEqual(result,{tasks:[],held:[]});
  assert.equal(reads,2);
  assert.deepEqual(waits,[2000]);
});

test('inbox retries are bounded and exclude permissions, cancellation and TLS errors', async () => {
  for (const [err,expected] of [
    [new DOMException('timeout','TimeoutError'),2],
    [new TypeError('fetch failed',{cause:{code:'UND_ERR_SOCKET'}}),2],
    [new DOMException('cancelled','AbortError'),1],
    [new TypeError('fetch failed',{cause:{code:'CERT_HAS_EXPIRED'}}),1],
    [Object.assign(Error('denied'),{status:403}),1],
    [Error('Wrong GitHub identity'),1]
  ]) {
    let calls = 0;
    await assert.rejects(readInboxData(async () => {calls++; throw err},async () => {}),e => e === err);
    assert.equal(calls,expected);
  }
});

test('a lost heartbeat write response does not trigger another write', async () => {
  let writes = 0;
  await assert.rejects(pulse(async (path, init) => {
    assert.equal(init.method,'PATCH');
    writes++;
    throw new TypeError('fetch failed',{cause:{code:'ECONNRESET'}});
  }), /fetch failed/);
  assert.equal(writes,1);
});
import { decode } from './ops.mjs';

function fakeBranch() {
  let file;
  return async (path, options = {}) => {
    assert.match(path, /^\/contents\/delivery\/8000000001\.json/);
    if (!options.method) {
      if (!file) throw Object.assign(Error('absent'),{status:404});
      return {...file};
    }
    const put = JSON.parse(options.body);
    assert.equal(put.branch,'blog-ops');
    if (put.sha !== file?.sha) throw Object.assign(Error('stale'),{status:409});
    file = {content:put.content, sha:decode(put.content).nonce};
  };
}

test('expired, missing or unreasonable heartbeat falls back, successful poll enables local priority', async () => {
  const now = Date.now();
  let variable;
  const api = async (url, opts) => {
    if (opts?.method === 'PATCH') throw Object.assign(Error('new'), {status:404});
    if (opts?.method === 'POST') variable = JSON.parse(opts.body);
    return variable;
  };
  await pulse(api,now);
  assert.ok(online(variable.value,now + 15 * 60000));
  for (const stamp of [undefined, '', 'NaN', now, now + 2*lifetime]) assert.ok(!online(stamp,now));
  assert.ok(!online(variable.value,now + lifetime));
  await assert.rejects(pulse(async () => {throw Object.assign(Error('denied'), {status:403})},now),/denied/);
});
test('defer project and editorial work, keep ordinary questions eligible', () => {
  for (const body of ['请帮忙优化项目', '可以修改文章吗', '这个项目有问题','请部署一个网站','Please fix this project']) {
    assert.ok(needsCodex(body),body);
  }
  assert.ok(!needsCodex(reader.body));
});
test('a simultaneous Codex and Flash reservation has a single winner, then expires', async () => {
  const api = fakeBranch(), now = Date.now();
  const keys = await Promise.all(['codex','flash'].map(who => reserve(reader.id,draft.hash,who,api,now)));
  assert.equal(keys.filter(Boolean).length,1);
  const actor = keys[0] ? 'codex' : 'flash';
  const nonce = keys.find(Boolean);
  assert.ok(await owns(reader.id,draft.hash,actor,nonce,api,now));
  assert.ok(!await owns(reader.id,draft.hash,actor,nonce,api,now+300000));
  assert.ok(await reserve(reader.id,draft.hash,'flash',api,now+301000));
  assert.ok(!await owns(reader.id,draft.hash,actor,nonce,api,now));
});
test('cloud cannot publish without a valid matching reservation or after a local answer', async () => {
  const fail = async () => assert.fail('must not write');
  await publish([draft],posts,fail,fail);
  await publish([draft],posts,fail,fail,mockLocks,async () => false);
  const answer = {user:{login:'xinfengwang'}, body:'@reader 已解答\n\n（博客 AI 助手 Codex · 原留言 8000000001）'};
  await publish([draft],posts,async () => [reader,answer],fail,mockLocks,verified);
  assert.ok(pending([reader,{...reader,id:22},answer],22));
});
test('local post rechecks the thread and reconciles a lost receipt',async () => {
  const branch = fakeBranch();
  let checks = 0, sends = 0, saved;
  const api = async (path,options) => {
    if (!path.startsWith('/issues/')) return branch(path,options);
    assert.equal(path,'/issues/6/comments');
    sends++;
    saved = {user:{login:'xinfengwang'},body:JSON.parse(options.body).body,html_url:'confirmed'};
    throw Error('timeout');
  };
  const result = await reply(6,reader.id,draft.hash,'先核对回执',async () => {checks++;return reader},api,async () => [reader,saved]);
  assert.deepEqual([checks,sends,result],[2,1,'confirmed']);
  assert.ok(!pending([reader,saved],reader.id));
});

test('idle, already handled and complex comments do not trigger the local model', async () => {
  const candidate = {...reader,issue_url:'https://api.github.com/repos/x/y/issues/6'};
  const run = (rows,items={}) => collect(posts,items,async () => rows,async () => rows);
  assert.deepEqual(await run([]),{tasks:[],held:[]});
  assert.equal((await run([candidate])).tasks.length,1);
  assert.equal((await run([candidate],{[candidate.id]:{hash:revision(candidate),state:'answered'}})).tasks.length,0);
  const complex = await run([{...candidate,body:'请帮忙重构项目并部署'}]);
  assert.equal(complex.tasks.length,0);
  assert.equal(complex.held[0].state,'review');
});
