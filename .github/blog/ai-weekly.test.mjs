import test from 'node:test';
import assert from 'node:assert/strict';
import { candidate,classify,compatible,distinct,draftProjects,extract,monday,nextNumber,pickNext,rank,render,safe,shortlist,trending } from './ai-weekly.mjs';
import { readFileSync, readdirSync } from 'node:fs';
import { today } from './ops.mjs';

test('Monday at midnight Beijing, even across years',()=>{
  assert.equal(monday(today(Date.parse('2027-01-03T15:59Z'))),'2026-12-28');
  assert.equal(monday(today(Date.parse('2027-01-03T16:00Z'))),'2027-01-04');
});

const item = {id:17,full_name:'Example/Tool',description:'AI tool',language:'Go',stargazers_count:1500,license:{spdx_id:'MIT'}};
test('classify by purpose and allow overlap without equating tool use with multi-agent',()=>{
  assert.deepEqual(classify({area:'评测与观测',tags:['multi-agent-systems','llm-evaluation']}),['multi-agent','evaluation']);
  assert.deepEqual(classify({summary:'使用多个 Agent 协作并相互审查。'}),['multi-agent']);
  assert.deepEqual(classify({area:'工具集成',summary:'让一个智能体调用多个工具。'}),['tools']);
  assert.deepEqual(classify({area:'AI 新应用',description:'A new desktop app for semantic search'}),['apps','data']);
  assert.deepEqual(classify({area:'信息检索',description:'An automated news aggregator'}),['data','apps']);
  assert.deepEqual(classify({area:'AI 新应用'}),['other']);
  assert.deepEqual(classify({description:'A game model with 80% on a puzzle benchmark'}),['other']);
  assert.deepEqual(classify({description:'Open model evaluation toolkit'}),['evaluation']);
  assert.deepEqual(classify(candidate({...item,topics:['multi-agent']},'智能体',{},new Map())),['multi-agent','agents']);
});
test('every published project uses known, non-duplicate categories',()=>{
  const known = JSON.parse(readFileSync('_data/weekly_categories.json','utf8')).map(c=>c.id);
  const projects = readdirSync('weekly').filter(f=>f.endsWith('.md')).flatMap(f=>
    JSON.parse(readFileSync('weekly/'+f,'utf8').match(/^projects: (.+)$/m)[1]));
  assert.equal(new Set(projects.map(p=>p.id)).size,projects.length);
  assert.equal(new Set(projects.map(p=>p.repo.toLowerCase())).size,projects.length);
  for (const p of projects) {
    assert.ok(p.categories.length>0 && p.categories.every(id=>known.includes(id)));
    assert.equal(new Set(p.categories).size,p.categories.length);
  }
});
test('use a measured difference or a chart reading, no made-up increase',()=>{
  const chart = trending('<article class="Box-row"><h2 class="a"><a href="/example/tool">Tool</a></h2>1,009 stars this week</article>');
  const pick = (old,repo=item)=>candidate(repo,'数据',old,new Map());
  assert.equal(candidate(item,'数据',{17:1000},chart).gain,1009);
  assert.equal(pick({17:1000}).gain,500);
  assert.equal(pick({}).gain,null);
  assert.equal(pick({17:1600}),undefined);
  assert.equal(pick({}, {...item,archived:true}),undefined);
  assert.equal(pick({}, {...item,license:null}),undefined);
});

const pool = Array.from({length:100},(_,id)=>({id,repo:'org'+id+'/lib'+id,score:110-id,area:'方向'+(id%12),language:'Go',stars:1100}));
test('eight weeks of selections avoid repeats and rotate directions',()=>{
  const history = [];
  for (let week=0;week<8;week++) {
    const selected = [];
    for (const p of rank(pool,history)) {
      if (compatible(p,selected)) selected.push(p);
      if (selected.length===6) break;
    }
    assert.equal(new Set(selected.map(p=>p.area)).size,6);
    assert.ok(!selected.some(p=>history.some(h=>h.projects.some(r=>r.id===p.id))));
    assert.ok(selected.filter(p=>!history[0]?.projects.some(q=>q.area===p.area)).length>=3);
    history.unshift({projects:selected});
  }
  assert.ok(!compatible({...pool[1],repo:'org0/different'},[pool[0]]));
  assert.deepEqual(rank([{...pool[0],repo:'org/renamed'}],[{projects:[pool[0]]}]),[]);
});
test('retrospectives count for all-time deduplication but keep the next issue number',()=>{
  const history = [0,1,2,3,4].map(n=>({recap:n>0,projects:[pool[n]]}));
  assert.equal(nextNumber(history),2);
  assert.deepEqual(rank([{...pool[4],repo:'different/renamed'},{...pool[5],repo:'ORG4/LIB4'}],history),[]);
});

const areas = ['编程助手','工具集成','多智能体','评测与观测','模型训练','交互应用','知识检索','推理部署','语音应用','智能体'];
const mixed = Array.from({length:240},(_,id)=>({
  id,repo:'team'+id+'/project'+id,area:areas[id%areas.length],score:id%10<2?40:12-id/100
}));
function choose(choices){
  const selected=[];
  while(selected.length<6) {
    const next=pickNext(choices,selected);
    if (!next) break;
    selected.push(next);
  }
  return selected;
}
test('a clear training purpose outranks a generic repository with a similar score',()=>{
  const general={...mixed[4],description:'Process documents'};
  const trainer={...mixed[14],description:'A framework for distributed fine-tuning'};
  assert.equal(rank([general,trainer],[])[0].id,trainer.id);
});
test('12 weeks with dominant tools still rotate focus and keep a diverse shortlist',()=>{
  const previous=[];
  const counts={'multi-agent':0,evaluation:0,training:0};
  let lastHadTool=false;
  for (let i=0;i<12;i++) {
    const choices=shortlist(rank(mixed,previous)).slice(0,24);
    for(const id in counts) assert.ok(choices.filter(p=>p.categories.includes(id)).length>=2);
    const projects=choose(choices);
    assert.equal(projects.length,6);
    assert.equal(new Set(projects.map(p=>p.categories[0])).size,6);
    const tools=projects.filter(p=>p.categories.includes('tools')).length;
    assert.ok(tools<=1 && !(lastHadTool && tools));
    lastHadTool=tools>0;
    const focus=projects.filter(p=>Object.hasOwn(counts,p.categories[0]));
    assert.equal(focus.length,2);
    for(const p of focus) counts[p.categories[0]]++;
    previous.unshift({projects});
  }
  for(const n of Object.values(counts)) assert.ok(n>=7 && n<=9);
  assert.equal(new Set(previous.flatMap(i=>i.projects.map(p=>p.id))).size,72);
});
test('a multi-label project takes one slot, missing topics yield to other areas',()=>{
  const first={...mixed[2],categories:['multi-agent','evaluation','tools']};
  assert.equal(pickNext([mixed[1],mixed[5],mixed[3]],[first]).area,'评测与观测');
  assert.ok(!compatible(mixed[0],[first]));
  const available=mixed.slice(4,10);
  assert.equal(choose(available).length,6);
  assert.equal(choose(mixed.slice(0,2)).length,1);
});
test('rejected focus picks are replaced and a late tools label cannot bypass the cap',async()=>{
  const options = [2,3,0,5,6,7,8,9,12].map(i=>mixed[i]);
  const words = ['编辑','集成','协作','评估','学习','插件','检索','缓存','音频','规划','','','分工'];
  const model = async (_,input,schema)=>{
    const i=Number(input.repo.split('project')[1]);
    if (schema.verdict) return {verdict:i===2?'unsupported':'ok'};
    const word=words[i];
    return {summary:(i===5?'MCP ':'')+('针对'+word+'任务提供'+word+'功能。').repeat(3),
      reason:('观察'+word+'过程的'+word+'效果。').repeat(2)};
  };
  const accepted = await draftProjects(options,[],model);
  assert.equal(accepted.length,6);
  assert.ok(accepted.some(p=>p.id===12));
  assert.ok(!accepted.some(p=>p.id===2 || p.id===5));
  assert.equal(accepted.filter(p=>p.categories.includes('tools')).length,1);
});
test('retain README prose ahead of badges, comments and code',()=>{
  const sentence='A neural audio toolkit for live captioning in multiple languages.';
  assert.equal(extract('<!-- ignore this -->\n![badge](https://shields.io/x)\n'+sentence+'\n'+'\x60\x60\x60sh\nnpm install some-untrusted-package\n\x60\x60\x60'),sentence);
});
test('reject links, injected markup and repeated text',()=>{
  for(const v of ['中文内容 https://bad.test','中文内容\n---','中文内容 {{ test }}','中文内容 <svg>','中文内容 www.example.com'])
    assert.ok(!safe(v,3,60));
  assert.ok(!distinct('值得分析这个项目如何处理模型部署的细节。',['值得分析这个项目如何处理模型部署的细节！']));
});

test('drafting must pass review, respects the minimum and emits readable front matter',async()=>{
  const examples = ['推理','模型','数据','音频','图像','网络','芯片','学习'];
  const model = async (_,input,schema)=>{
    const i = Number(input.repo.slice(-1));
    if (schema.verdict) return {verdict:i!==0?'ok':'unsupported'};
    const word=examples[i];
    return {summary:('了解'+word+'工具的'+word+'管理。').repeat(3),reason:('研究'+word+'方案的'+word+'成本。').repeat(2)};
  };
  await assert.rejects(draftProjects(pool.slice(0,5),[],model),/Only 4/);
  const projects = await draftProjects(pool.slice(0,8),[],model);
  assert.equal(projects.length,6);
  assert.equal(projects[0].id,1);
  assert.deepEqual(projects[0].categories,['other']);
  const raw=render('2026-12-28','2026-12-28',2,projects);
  assert.match(raw,/number: "002"/);
  assert.equal(JSON.parse(raw.match(/^projects: (.+)$/m)[1]).length,6);
});
