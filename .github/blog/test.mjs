import test from 'node:test';
import assert from 'node:assert/strict';
import { articles, ask, context, conversation, deliveryAnswer, grounded, pending, publish, retrieve, revision, valid, withinBudget } from './reply.mjs';

const posts = articles();
const reader = { id: 8000000001, user: { login: 'reader', type: 'User' },
  created_at: new Date().toISOString(), body: '通知发出后超时了，应该直接重试吗？' };
const draft = { n: 6, id: reader.id, hash: revision(reader),
  evidence: posts.get(6).lines.find(x => x.includes('请求发出后结果未知时，先按键查询')),
  source: '/agent-engineering/orchestration/#automation',
  text: '消息可能已送达。先按原来的请求标识查询投递结果，无法确认时保留未知。' };

test('require a real passage and distinguish lost receipts from failed delivery', () => {
  const data = { article: context(posts.get(6), reader.body), comment: reader.body };
  assert.ok(grounded(data, draft));
  assert.ok(grounded(data, deliveryAnswer(data)));
  assert.equal(deliveryAnswer({ ...data, comment: '怎么配置超时？' }), undefined);
  assert.ok(!grounded(data, { ...draft, evidence: '虚构的引文不能作为原文依据' }));
  assert.ok(!grounded(data, { ...draft, text: '先检查服务可用性，之后再重试。' }));
});

test('article mapping and context', () => {
  assert.match(context(posts.get(6), reader.body), /按键查询|核对外部事实/);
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
  await publish([draft], posts, async () => [{ ...reader, body: 'edited' }], fail);
  await publish([draft], posts, async () => [], fail);
  await publish([{ ...draft, n: 1 }], posts, fail, fail);
});
test('lost acknowledgement and duplicate run produce one write', async () => {
  const rows = [reader];
  const send = async (path, body) => {
    assert.equal(path, '/issues/6/comments');
    assert.ok(body.startsWith('@reader '));
    rows.push({ id: 12, user: { login: 'github-actions[bot]' }, body });
    throw Error('timeout');
  };
  await publish([draft, draft], posts, async () => rows, send);
  assert.equal(rows.length, 2);
});
test('unconfirmed writes fail without a second POST', async () => {
  let count = 0;
  await assert.rejects(publish([draft], posts, async () => [reader], async () => { count++; }));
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
