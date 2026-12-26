import { pathToFileURL } from 'node:url';
import { appendFileSync } from 'node:fs';

const env = process.env;
const root = 'https://api.github.com/repos/xinfengwang/xinfengwang.github.io';
export const encode = data => Buffer.from(JSON.stringify(data)).toString('base64');
export const decode = text => JSON.parse(Buffer.from(text, 'base64').toString('utf8'));
export const today = (now = Date.now()) => new Date(now + 8 * 3600000).toISOString().slice(0, 10);
export const units = () => ({calls: 0, hit: 0, miss: 0, out: 0, unknown: 0, tests: 0});
// Conservative upper estimate in CNY using peak Flash rates, including reasoning tokens.
export const price = u => (u.hit * 0.04 + u.miss * 2 + u.out * 8) / 1e6;
export function measure(u, usage) {
  u.calls++;
  if (!Number.isSafeInteger(usage?.prompt_tokens) || !Number.isSafeInteger(usage?.completion_tokens)) {
    u.unknown++;
    return;
  }
  const cached = usage.prompt_cache_hit_tokens || 0;
  u.hit += cached;
  u.miss += usage.prompt_tokens - cached;
  u.out += usage.completion_tokens;
}
export function allowance(u, limit = 2) {
  // Reserve 30 fen for up to two drafts and two independent checks.
  return Math.max(0, Math.floor((limit - price(u) - u.unknown * 0.075) / 0.30));
}
export function addUsage(total, u) {
  for (const k of Object.keys(units())) {
    if (!Number.isSafeInteger(u[k]) || u[k] < 0) throw Error('Invalid usage');
    total[k] += u[k];
  }
  return total;
}

export async function github(path, init = {}) {
  const r = await fetch(root + path, { ...init, redirect: 'error', signal: AbortSignal.timeout(30000),
    headers: { Authorization: 'Bearer ' + env.GH_TOKEN, 'Content-Type': 'application/json' } });
  if (!r.ok) throw Object.assign(Error('GitHub ' + r.status + ' ' + path), { status:r.status });
  if (r.status === 204) return null;
  return r.json();
}
export async function ledger() {
  const file = await github('/contents/ledger.json?ref=blog-ops');
  if (!file.content) throw Error('Ledger unavailable. Hold paid calls.');
  return { sha: file.sha, data: decode(file.content) };
}
export async function save(path, body, sha) {
  if (!/^(ledger\.json|reports\/\d{4}-\d\d-\d\d\.md)$/.test(path)) throw Error('Invalid destination');
  await github('/contents/' + path, { method: 'PUT', body: JSON.stringify({ branch: 'blog-ops',
    message: 'Update ' + path, sha, content: Buffer.from(body).toString('base64') }) });
}
export function merge(data, patch, published, day) {
  if (patch.usage.calls) addUsage(data.days[day] ??= units(), patch.usage);
  for (const row of patch.rows) {
    const { n, id, hash, state, scores, kind, source, attempts } = row;
    if (![n,id].every(Number.isSafeInteger) || !/^[a-f0-9]{64}$/.test(hash) ||
        !['review','skip','ready','retry','answered','edited'].includes(state)) throw Error('Invalid item');
    const result = state === 'ready' ? (published.includes(id) ? 'answered' : 'retry') : state;
    data.items[id] = {n, hash, state: result, day, attempts,
      kind: ['question','correction','practice','other'].includes(kind) ? kind : undefined,
      source: /^\/[\w/#-]+$/.test(source) ? source : undefined,
      scores: scores?.length === 4 && scores.every(x => Number.isInteger(x) && x >= 1 && x <= 5) ? scores : undefined};
  }
  return data;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const patch = decode(env.PATCH_DATA);
  const { sha, data } = await ledger();
  merge(data, patch, env.SENT_IDS ? decode(env.SENT_IDS) : [], today());
  await save('ledger.json', JSON.stringify(data) + '\n', sha);
  const u = data.days[today()] || units();
  appendFileSync(env.GITHUB_STEP_SUMMARY, '今天已调用 ' + u.calls + ' 次，按高峰价估算 ¥' +
    price(u).toFixed(4) + '，用量缺失 ' + u.unknown + ' 次。\n');
}
