import { randomUUID } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { github, encode, decode } from './ops.mjs';

export const presenceName = 'BLOG_CODEX_UNTIL';
const minute = 60_000;
export const lifetime = 20 * minute;
const reservation = 5 * minute;

// A bad clock or a mistyped future date must not disable fallback indefinitely.
export function online(value, now = Date.now()) {
  const until = Number(value);
  return Number.isSafeInteger(until) && until > now && until <= now + lifetime + minute;
}

export function needsCodex(body) {
  return /(?:请|帮忙|希望|建议|麻烦|能否|可否|可以|需要|帮我).{0,28}(?:修改|补充|重写|修复|优化|更新|改进|重构|部署|提交|新增|做一个|写一个|开发)|(?:文章|博文|代码|项目|仓库|教程|博客|网站).{0,18}(?:错误|有误|改动|纠错|勘误|优化|修正|修复|改一下|失效|有问题)|(?:pull request|提个 PR|合并请求|代码审查|项目改造|错别字|勘误|死链|最新版本|最新版|当前版本|现价|已弃用|官方文档|latest version|(?:fix|update|edit|rewrite|deploy|refactor|change) (?:this |the |your )?(?:post|article|repo|project|site|code|blog))/i.test(body);
}

const path = id => {
  if (!Number.isSafeInteger(id) || id < 1) throw Error('Invalid comment id');
  return '/contents/delivery/' + id + '.json';
};
async function read(id, api) {
  try {
    const file = await api(path(id) + '?ref=blog-ops');
    return { ...decode(file.content), sha: file.sha };
  } catch (err) {
    if (err.status === 404) return null;
    throw err;
  }
}

// Only one publisher can create the file or replace its exact previous blob.
// A lost acknowledgement never causes a second immediate send.
export async function reserve(id, hash, actor, api = github, now = Date.now()) {
  if (!/^[a-f0-9]{64}$/.test(hash) || !['codex','flash'].includes(actor)) throw Error('Invalid reservation');
  const old = await read(id, api);
  if (old && old.until > now) return null;
  const claim = { actor, hash, nonce: randomUUID(), until: now + reservation };
  try {
    await api(path(id), { method:'PUT', body: JSON.stringify({
      branch:'blog-ops', message:'Reserve reply to comment ' + id, sha:old?.sha, content:encode(claim)
    }) });
  } catch (err) {
    if ([409,422].includes(err.status)) return null;
    throw err;
  }
  return claim.nonce;
}
export async function owns(id, hash, actor, nonce, api = github, now = Date.now()) {
  const claim = await read(id, api);
  return !!claim && !!nonce && claim.nonce === nonce && claim.actor === actor &&
    claim.hash === hash && claim.until > now + 35_000;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const locks = {};
  for (const {id, hash} of decode(process.env.REPLIES).slice(0,3)) {
    const nonce = await reserve(id, hash, 'flash');
    if (nonce) locks[id] = nonce;
  }
  appendFileSync(process.env.GITHUB_OUTPUT, 'locks=' + encode(locks) + '\n');
}
