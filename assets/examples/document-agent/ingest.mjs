import assert from 'node:assert/strict';

const source = [
  { env: 'test', version: 'v1', current: false, group: 'dev',
    sections: [['smoke','发版后再跑冒烟测试。']] },
  { env: 'test', version: 'v2', current: true, group: 'dev',
    sections: [['smoke','发版前，冒烟测试必须通过。'], ['build','发版后，在记录单填构建编号。']] },
  { env: 'prod', version: 'v4', current: true, group: 'ops',
    sections: [['approval','发版前，由值班负责人确认。']] },
];

const makeIndex = docs => docs.flatMap(({sections, ...meta}) =>
  sections.map(([topic, text]) => ({
    ...meta, id: meta.env + '-' + meta.version + '#' + topic, topic, text
  })));
const index = makeIndex(source);
function find(term, scope, rows = index) {
  const allowed = rows.filter(row => row.current && row.env === scope.env
    && scope.groups.includes(row.group));
  const key = term === '上线' ? '发版' : term;
  return allowed.filter(row => row.text.includes(key));
}
const test = {env:'test',groups:['dev']};
const ids = rows => rows.map(row => row.id);
const expected = ['test-v2#smoke','test-v2#build'];
assert.deepEqual(ids(find('发版',test)),expected);
assert.deepEqual(ids(find('上线',test)),expected);
assert.deepEqual(ids(find('上线',{env:'prod',groups:['dev']})),[]);
assert.deepEqual(ids(find('上线',{env:'prod',groups:['ops']})),['prod-v4#approval']);
assert.deepEqual(ids(find('发版',test,index.slice(0,2))),['test-v2#smoke']);
assert.deepEqual(ids(find('发版',test).slice(0,2)),expected);
console.log('all matches', ids(index.filter(r=>r.text.includes('发版'))));
console.log('cut first',ids(find('发版',test,index.slice(0,2))));
console.log('scope first',ids(find('发版',test).slice(0,2)));
