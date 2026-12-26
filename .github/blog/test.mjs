import test from 'node:test';
import assert from 'node:assert/strict';
import { articles, context, deliveryAnswer, grounded, pending, publish, revision, valid } from './reply.mjs';

const posts = articles();
const reader = { id: 8000000001, user: { login: 'reader', type: 'User' },
  created_at: new Date().toISOString(), body: '通知发出后超时了，应该直接重试吗？' };
const draft = { n: 6, id: reader.id, hash: revision(reader),
  evidence: '请求发出后结果未知时，先按键查询',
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
