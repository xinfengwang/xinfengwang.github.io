import assert from 'node:assert/strict';

// A reducer for a single task. The caller serializes events and supplies trusted versions.
const initial = { phase: 'waiting', revision: 7, env: 'test', checks: {} };
const names = ['smoke', 'build'];
function step(state, event) {
  if (['approved','cancelled'].includes(state.phase)) return state;
  if (event.kind === 'cancel') return { ...state, phase: 'cancelled' };
  if (event.kind === 'revise') {
    return { ...state, revision: state.revision + 1, phase: 'waiting', checks: {} };
  }
  if (event.revision !== state.revision) return state;
  if (event.kind === 'approve') {
    return state.phase === 'review' ? { ...state, phase: 'approved' } : state;
  }
  if (event.kind !== 'checked' || !names.includes(event.name)
      || typeof event.ok !== 'boolean' || state.phase === 'blocked') return state;
  const checks = { ...state.checks, [event.name]: event.ok };
  const phase = !event.ok ? 'blocked' : names.every(n => checks[n]) ? 'review' : 'waiting';
  return { ...state, checks, phase };
}

const check = (name, revision = 7, ok = true) => ({ kind: 'checked', name, revision, ok });
const approve = revision => ({ kind: 'approve', revision });
const smoke = check('smoke'), build = check('build');
const revise = { kind: 'revise' };
const cases = [
  ['in order', [smoke, build, approve(7)], 'approved'],
  ['reverse', [build, smoke, approve(7)], 'approved'],
  ['duplicate', [smoke, smoke, approve(7)], 'waiting'],
  ['failed check', [smoke, check('build',7,false), build], 'blocked'],
  ['late reply', [smoke, revise, build, check('smoke',8)], 'waiting'],
  ['old click', [smoke, build, revise, check('smoke',8), check('build',8), approve(7)], 'review'],
  ['cancel', [smoke, {kind:'cancel'}, build, approve(7)], 'cancelled'],
];
for (const [name, events, expected] of cases) {
  const result = events.reduce(step, initial);
  assert.equal(result.phase, expected, name);
  console.log(name, result.revision, result.phase);
}
