const { appendFileSync } = require('node:fs')
const { createInterface } = require('node:readline')

const scenario = process.env.SCENARIO
const ids = { threadId: 'thread', turnId: 'turn' }
const record = data => appendFileSync('trace.jsonl', JSON.stringify(data) + '\n')
const send = frame => console.log(JSON.stringify({ jsonrpc: '2.0', ...frame }))
const message = (phase, text) => send({
  method: 'item/completed',
  params: { ...ids, item: { type: 'agentMessage', phase, text } },
})
const finish = (error) => send({
  method: 'turn/completed',
  params: {
    threadId: ids.threadId,
    turn: { id: ids.turnId, status: error ? 'failed' : 'completed', error },
  },
})

record({
  argv: process.argv.slice(1),
  home: process.env.HOME,
  codexHome: process.env.CODEX_HOME,
  leaked: 'DSH_FISHPOND_SUBAGENT_CODEX_BIN' in process.env || 'DSH_TEST_ONLY' in process.env,
})
createInterface({ input: process.stdin }).on('line', line => {
  const frame = JSON.parse(line)
  const { id, method } = frame
  record(frame)
  const reply = result => send({ id, result })
  if (method === 'initialize') {
    if (scenario === 'exit') process.exit(17)
    return reply({})
  }
  if (method === 'initialized') return
  if (method === 'thread/start') {
    return reply({ thread: { id: ids.threadId, ephemeral: scenario !== 'persistent' } })
  }
  if (method === 'turn/interrupt') return reply({})
  if (id === 'approval') {
    message('final_answer', 'done')
    return finish()
  }
  if (method !== 'turn/start') process.exit(18)
  reply({ turn: { id: ids.turnId } })
  switch (scenario) {
    case 'hang': return
    case 'early': return process.exit(19)
    case 'empty':
      message('commentary', 'working')
      return finish()
    case 'approval':
      return send({ id: 'approval', method: 'item/permissions/requestApproval', params: ids })
    case 'unknown':
      return send({ id: 'unknown', method: 'unsupported/request', params: ids })
    case 'success':
      message('commentary', 'working')
      message(null, 'unphased')
      message('final_answer', 'final text')
      message('partial_answer', 'partial')
      return finish()
    default:
      return finish({ codexErrorInfo: JSON.parse(scenario), message: 'private detail' })
  }
})
