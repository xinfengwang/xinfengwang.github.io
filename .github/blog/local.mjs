// Local Codex only. Repository credentials stay inside this process.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { articles, cutoff, pending, revision, thread, draftBatch, safeInput, plain, conversation } from './reply.mjs';
import { ledger, github, save, today, merge, units } from './ops.mjs';
import { lifetime, presenceName, reserve, owns, needsCodex } from './handoff.mjs';
import { codex, checkLogin } from './codex-cli.mjs';

// Retry only read-only work before claiming a message. Never replay a model
// request, a heartbeat write, a ledger update, or an unconfirmed publication.
export async function readInboxData(read, wait = delay) {
  try {
    return await read();
  } catch (err) {
    const transient = err.name === 'TimeoutError' || [
      'EAI_AGAIN', 'ECONNRESET', 'ETIMEDOUT', 'EPIPE', 'UND_ERR_SOCKET',
      'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT'
    ].includes(err.cause?.code);
    if (!transient) throw err;
    await wait(2000);
    return read();
  }
}

export async function pulse(api = github, now = Date.now()) {
  const value = String(now + lifetime);
  const url = '/actions/variables';
  const body = JSON.stringify({ name:presenceName, value });
  try {
    await api(url + '/' + presenceName, {method:'PATCH',body});
  } catch (err) {
    if (err.status !== 404) throw err;
    await api(url, {method:'POST',body});
  }
  const saved = await readInboxData(() => api(url + '/' + presenceName));
  if (saved.value !== value) throw Error('Unable to verify local availability');
  return new Date(Number(value)).toISOString();
}

async function poll(posts) {
  const {data} = await ledger();
  const tasks = [];
  for (const n of posts.keys()) {
    const rows = await thread(n);
    for (const c of rows) {
      if (c.user?.type !== 'User' || c.user.login === 'xinfengwang' || Date.parse(c.created_at) <= cutoff) continue;
      const hash = revision(c);
      const item = data.items[c.id];
      const state = item?.hash === hash ? item.state : 'new';
      if (state === 'skip') continue;
      const unanswered = pending(rows,c.id,Date.now(),true);
      if (!unanswered && state !== 'edited' && !(item && state === 'new')) continue;
      tasks.push({ n,id:c.id,hash,state:unanswered ? state : 'edited-after-reply',updated:c.updated_at,
        url:'https://github.com/xinfengwang/xinfengwang.github.io/issues/'+n+'#issuecomment-'+c.id });
    }
  }
  // Only a successful authenticated scan renews availability.
  const until = await pulse();
  console.log(JSON.stringify({until,tasks}));
}

async function current(n,id,hash) {
  const rows = await thread(n);
  const c = rows.find(x => x.id === id);
  if (!c || revision(c) !== hash || !pending(rows,id,Date.now(),true)) {
    throw Error('Comment changed or already answered; check the conversation.');
  }
  return c;
}

export async function collect(posts, items, api = github, read = thread) {
  const tasks = [], held = [], threads = new Map();
  for (let page=1; ;page++) {
    const comments = await api('/issues/comments?sort=updated&direction=desc&per_page=100&page=' + page +
      '&since=' + new Date(cutoff).toISOString());
    for (const c of comments) {
      if (c.user?.type !== 'User' || c.user.login === 'xinfengwang' || Date.parse(c.created_at) <= cutoff) continue;
      const n = Number(c.issue_url.split('/').at(-1)), id = c.id;
      if (!posts.has(n)) continue;
      const hash = revision(c), old = items[id];
      if (old?.hash === hash && old.state !== 'retry') continue;
      if (!threads.has(n)) threads.set(n,await read(n));
      const rows = threads.get(n), i = rows.findIndex(x => x.id === id);
      if (i < 0 || revision(rows[i]) !== hash) continue;
      if (!pending(rows,id,Date.now(),true)) {
        if (old && old.hash !== hash) held.push({n,id,hash,state:'edited'});
        continue;
      }
      const recent = rows.filter(x => x.user?.login === 'xinfengwang' && x.body.includes('博客 AI 助手 Codex ·') &&
        Date.parse(x.created_at) > Date.now()-86400000);
      if ((old?.hash === hash && old.attempts >= 3) || !safeInput(c.body) || needsCodex(c.body) || recent.length >= 10 ||
          recent.filter(x => x.body.startsWith('@'+c.user.login+' ')).length >= 3) {
        held.push({n,id,hash,state:'review'});
        continue;
      }
      tasks.push({n,id,hash,attempts:old?.hash === hash ? old.attempts || 0 : 0,body:plain(c.body),history:conversation(rows,i)});
    }
    if (comments.length < 100) break;
  }
  return {tasks:tasks.sort((a,b)=>a.id-b.id).slice(0,3),held};
}

async function watch(posts) {
  checkLogin(); // Authentication status only. No inference on an empty inbox.
  const {tasks,held} = await readInboxData(async () => {
    const {data} = await ledger();
    return collect(posts,data.items);
  });
  const until = await pulse();
  if (!tasks.length && !held.length) {
    console.log(JSON.stringify({until, pending:0, modelCalls:0}));
    return;
  }
  const sent = [];
  const {drafts,failed} = tasks.length ? await draftBatch(posts,tasks,held,codex,true) : {drafts:[]};
  for (const draft of drafts) {
    const {n,id,hash,text,source} = draft;
    if (!/^\/[\w/#-]+$/.test(source) || source.startsWith('//')) continue;
    await reply(n,id,hash,text + '\n\n参考 https://xinfengwang.github.io' + source);
    sent.push(id);
  }
  const fresh = await ledger();
  merge(fresh.data,{rows:held,usage:units()},sent,today());
  await save('ledger.json',JSON.stringify(fresh.data)+'\n',fresh.sha);
  console.log(JSON.stringify({until, pending:tasks.length, sent}));
  if (failed) throw Error('Local model failed; allow the cloud to take over.');
}

export async function reply(n,id,hash,text,read = current,api = github,checkThread = thread) {
  if (!text || text.length > 5000 || /github_pat_|gh[pousr]_|sk-[\w-]{10}|-----BEGIN .*PRIVATE KEY/.test(text)) {
    throw Error('Check reply content');
  }
  await read(n,id,hash);
  const nonce = await reserve(id,hash,'codex',api);
  if (!nonce || !await owns(id,hash,'codex',nonce,api)) throw Error('Reserved by another run; recheck later');
  const c = await read(n,id,hash);
  const body = '@' + c.user.login + ' ' + text + '\n\n（博客 AI 助手 Codex · 原留言 ' + id + '）';
  // POST once. Verify even on a transport error, never immediately replay.
  try {
    await api('/issues/' + n + '/comments', {method:'POST',body:JSON.stringify({body})});
  } catch { /* reconcile below */ }
  const saved = (await checkThread(n)).find(x => x.user?.login === 'xinfengwang' && x.body === body);
  if (!saved) throw Error('Unconfirmed write. Check GitHub manually before retrying.');
  return saved.html_url;
}

async function main() {
  if (process.env.GITHUB_ACTIONS) throw Error('Local use only');
  const auth = execFileSync(process.env.BLOG_GIT_BIN || 'git',['credential','fill'],{
    input:'protocol=https\nhost=github.com\n\n',encoding:'utf8',windowsHide:true,
    env:{...process.env,GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'never'},stdio:['pipe','pipe','ignore']
  });
  const token = auth.match(/^password=([^\r\n]+)/m)?.[1];
  if (!token) throw Error('GitHub sign-in required');
  await readInboxData(async () => {
    const me = await fetch('https://api.github.com/user', {redirect:'error',signal:AbortSignal.timeout(20000),
      headers:{Authorization:'Bearer ' + token}});
    if (!me.ok || (await me.json()).login !== 'xinfengwang') throw Error('Wrong GitHub identity');
  });
  process.env.GH_TOKEN = token;
  const [cmd,issue,comment,hash] = process.argv.slice(2);
  const n = Number(issue), id = Number(comment);
  const posts = articles();
  if (cmd === 'watch') {
    try { return await watch(posts); }
    catch (err) {
      await pulse(github,Date.now()-lifetime-60000).catch(() => {});
      throw err;
    }
  }
  if (cmd === 'poll') return poll(posts);
  if (!posts.has(n) || !Number.isSafeInteger(id)) throw Error('Expected mapped post and comment ID');
  if (cmd === 'read') {
    const rows = await thread(n);
    if (!rows.some(c => c.id === id)) throw Error('Missing comment');
    console.log(JSON.stringify(rows.map(c => ({id:c.id,user:c.user?.login,body:c.body,hash:revision(c)}))));
    return;
  }
  if (cmd === 'reply') {
    const text = readFileSync(0,'utf8').replaceAll('\r','').trim();
    console.log(await reply(n,id,hash,text));
    return;
  }
  if (cmd !== 'hold' && cmd !== 'skip') throw Error('Expected poll, read, reply, hold or skip');
  await current(n,id,hash);
  const file = await ledger();
  const old = file.data.items[id];
  const state = cmd === 'hold' ? 'review' : 'skip';
  if (old?.hash === hash && old.state === state) return;
  file.data.items[id] = { ...(old?.hash === hash ? old : {}), n,hash,day:today(),state };
  await save('ledger.json',JSON.stringify(file.data)+'\n',file.sha);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(err => {
    console.error(err.message.startsWith('Command failed') ? 'GitHub login unavailable' : err.message);
    process.exitCode = 1;
  });
}
