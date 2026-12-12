// Node.js 24. All calendars and participants here are fictional.
// node meeting.mjs [normal|short|extend|error|test] [--live]
import assert from 'node:assert/strict'

const dates = ['2026-12-16', '2026-12-17']
const [wed, thu] = dates
const slots = { [wed]: ['14:00', '16:00'], [thu]: ['15:00'] }
const instructions = '你是日程助手。今天是 2026-12-12，上海时区。当前用户和林青已选定，会议时长半小时。只能查询用户允许的日期。仅报告工具返回的时间，注明日期，等待用户选择。查询失败时说明原因。'
const tools = [{
  type: 'function', name: 'find_slots', strict: true,
  description: '查两人当天 13:00 至 18:00 可共同开会的半小时场次，只返回开始时间。',
  parameters: {
    type: 'object', properties: { date: { type: 'string', enum: dates } },
    required: ['date'], additionalProperties: false
  }
}]

function lookup(call, allowed, mode) {
  if (call.name !== 'find_slots') throw Error('unknown tool')
  const args = JSON.parse(call.arguments)
  if (!args || Object.keys(args).length !== 1 || !allowed.includes(args.date))
    throw Error('date outside request')
  const date = args.date
  if (mode === 'error') return { ok: false, reason: 'calendar_unavailable' }
  const starts = date === wed && mode !== 'normal' ? ['14:00'] : slots[date]
  return { ok: true, date, starts }
}

// Replay a scripted model for repeatable tests. No network traffic.
function replay(input) {
  const results = input.filter(x => x.type === 'function_call_output').map(x => JSON.parse(x.output))
  const next = !results.length ? wed :
    results.length === 1 && results[0].ok && results[0].starts.length < 2 &&
    input[0].content.includes('周四') ? thu : null
  if (next) return [{ type: 'function_call', name: 'find_slots',
    call_id: 'call_' + results.length, arguments: JSON.stringify({ date: next }) }]
  const text = results.some(r => !r.ok) ? '日历暂时不可用，请稍后再试。' :
    results.flatMap(r => r.starts.map(t => r.date+' '+t)).join('、') + '。你选哪个时间？'
  return [{ type: 'message', content: [{ type: 'output_text', text }] }]
}

// Opt in with --live. Only this model call uses a network API.
async function requestModel(input) {
  const { OPENAI_MODEL: model, OPENAI_API_KEY: key } = process.env
  if (!model || !key) throw Error('Set OPENAI_MODEL and OPENAI_API_KEY first')
  const res = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST', signal: AbortSignal.timeout(30000),
    headers: { Authorization: 'Bearer '+key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, instructions, tools, input, parallel_tool_calls: false,
      store: false, include: ['reasoning.encrypted_content'] })
  })
  if (!res.ok) throw Error('Responses API HTTP '+res.status)
  const data = await res.json()
  if (data.status !== 'completed') throw Error('Incomplete response')
  return data.output
}

async function run(mode, model) {
  const allowed = mode === 'extend' ? dates : [wed]
  const input = [{ role: 'user', content: '下周三下午给我和林青找两个时间，先别发邀请。' +
    (mode === 'extend' ? '不够两个可以再查周四下午。' : '') }]
  const trace = []
  for (let turn = 1; turn <= 4; turn++) {
    const output = await model(input)
    const calls = output.filter(x => x.type === 'function_call')
    if (!calls.length) {
      const text = output.filter(x => x.type === 'message').flatMap(x => x.content)
        .filter(x => x.type === 'output_text').map(x => x.text).join('')
      if (!text) throw Error('Missing answer')
      return { trace, text, turn }
    }
    if (calls.length !== 1) throw Error('Expected one call')
    const call = calls[0]
    const result = lookup(call, allowed, mode)
    trace.push({ id: call.call_id, name: call.name, result })
    input.push(...output, { type: 'function_call_output', call_id: call.call_id,
      output: JSON.stringify(result) })
  }
  throw Error('Turn limit reached')
}

const mode = process.argv[2] || 'normal'
if (mode === 'test') {
  const normal = await run('normal', replay)
  assert.equal(normal.turn, 2)
  assert.deepEqual(normal.trace[0].result.starts, ['14:00','16:00'])
  assert.match(normal.text, /14:00.*16:00/)
  const short = await run('short', replay)
  assert.equal(short.trace.length, 1)
  assert.doesNotMatch(short.text, /16:00|12-17/)
  const extended = await run('extend', replay)
  assert.deepEqual(extended.trace.map(x => x.result.date), dates)
  assert.match(extended.text, /12-17 15:00/)
  const failed = await run('error', replay)
  assert.match(failed.text, /不可用/)
  assert.doesNotMatch(failed.text, /14:00|16:00/)
  const wrongDate = () => [{ type: 'function_call', name: 'find_slots',
    arguments: JSON.stringify({ date: thu }), call_id: 'denied' }]
  await assert.rejects(run('short', wrongDate), /outside request/)
  await assert.rejects(run('normal', () => replay([])), /Turn limit/)
  console.log('PASS normal, short, extend, error, date guard, turn limit')
} else {
  if (!['normal','extend','short','error'].includes(mode)) throw Error('Unknown scenario')
  console.log(JSON.stringify(await run(mode, process.argv.includes('--live') ? requestModel : replay), null, 2))
}
