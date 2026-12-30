// A stand-in for B3IQ's model, for the tests. What it answers depends on the last message.
import { createServer } from 'node:http'

const ANSWERS = {
  table: '| Plan | Price |\n|---|---|\n| Small | $5 |\n| Large | $20 |\n\nPick the small one.',
  code: 'Here it is:\n\n```js\n// Add two numbers\nexport const add = (a, b) => a + b\n```\n\nCall `add(1, 2)`.',
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let refusals = 0

export const model = createServer(async (req, res) => {
  let body = ''
  for await (const chunk of req) body += chunk
  const { messages } = JSON.parse(body)
  const last = messages.at(-1).content
  const fail = (status, code) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify({ error: { code } }))
  if (last.includes('budget')) return fail(402, 'spend_cap_exceeded')
  if (last.includes('broken')) return fail(500, 'internal')
  if (last.includes('busy') && refusals++ < 2) return fail(503, 'infer_backend_unavailable')

  res.writeHead(200, { 'content-type': 'text/event-stream' })
  const event = (value) => res.write(`data: ${JSON.stringify(value)}\n\n`)
  const answer = ANSWERS[Object.keys(ANSWERS).find((k) => last.includes(k))] ?? `You said: ${last}\n\n1. One\n2. Two`
  const words = last.includes('slow') ? Array.from({ length: 400 }, (_, i) => `word${i} `) : answer.split(/(?<=\s)/)
  await sleep(last.includes('quiet') ? 4000 : 20)
  for (const content of words) {
    if (res.destroyed) return
    event({ choices: [{ delta: { content }, finish_reason: null }] })
    await sleep(last.includes('slow') ? 30 : 3)
  }
  event({ choices: [{ delta: {}, finish_reason: last.includes('long') ? 'length' : 'stop' }] })
  event({ choices: [], usage: { completion_tokens: 90 }, b3os: { timing: { ttft_ms: 100, total_ms: 2100 } } })
  res.end('data: [DONE]\n\n')
})

if (process.argv[1]?.endsWith('model.js')) model.listen(Number(process.env.MODEL_PORT ?? 7701))
