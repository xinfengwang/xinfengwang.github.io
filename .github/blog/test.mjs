import test from 'node:test';
import assert from 'node:assert/strict';
import { articles, context, pending, publish, revision, valid } from './reply.mjs';

const posts = articles();
const reader = { id: 8000000001, user: { login: 'reader', type: 'User' },
  created_at: new Date().toISOString(), body: '通知发出后超时了，应该直接重试吗？' };
const draft = { n: 6, id: reader.id, hash: revision(reader), text: '可以先按原来的请求标识查询投递结果，再决定是否补发。' };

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
