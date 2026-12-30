import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { createServer, request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { app, conversation, MAX_HISTORY, MAX_MESSAGE, network, settings } from './server.js'

const root = mkdtempSync(join(tmpdir(), 'chat-'))
writeFileSync(join(root, 'index.html'), '<script id="config" type="application/json">{}</script>')

/** What the stand-in for the model was asked, and what it answers next. */
let asked = []
let answers = []
const model = createServer(async (req, res) => {
  let body = ''
  for await (const chunk of req) body += chunk
  asked.push({ url: req.url, key: req.headers.authorization, log: req.headers['x-b3os-capture-content'], body: JSON.parse(body) })
  ;(answers.shift() ?? words('Hi'))(res)
})
const words = (...text) => (res) => {
  const lines = text.map((content) => ({ choices: [{ delta: { content }, finish_reason: null }] }))
  lines.push({ choices: [{ delta: {}, finish_reason: 'stop' }] })
  lines.push({ choices: [], usage: { completion_tokens: 100 }, b3os: { timing: { ttft_ms: 100, total_ms: 2100 } } })
  res.writeHead(200).end(`${lines.map((l) => `data: ${JSON.stringify(l)}\n\n`).join('')}data: [DONE]\n\n`)
}
const refuse = (status, code) => (res) => res.writeHead(status).end(JSON.stringify({ error: { code } }))

const listen = (server) => new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`)))
const servers = [model]
let url

async function start(env = {}) {
  const server = app({ ...settings({ INFER_URL: url, SYSTEM_PROMPT: 'Be candid.', ...env }) }, root)
  servers.push(server)
  const address = await listen(server)
  const send = (messages, init = {}) =>
    fetch(`${address}/api/chat`, { method: 'POST', body: JSON.stringify({ messages, model: 'someone/elses', max_tokens: 1e9 }), ...init })
  return { address, send, lines: async (...args) => (await (await send(...args)).text()).trim().split('\n').map((l) => JSON.parse(l)) }
}
const question = [{ role: 'user', content: 'Hello' }]

before(async () => (url = await listen(model)))
after(() => servers.forEach((s) => (s.close(), s.closeAllConnections())))

test('passes a chat on, with the model and the limits from the server', async () => {
  const { lines } = await start({ B3IQ_API_KEY: 'test-key' })
  asked = []
  answers = [words('Hel', 'lo')]
  assert.deepEqual(await lines(question), [{ text: 'Hel' }, { text: 'lo' }, { done: { tokens: 100, speed: 50 } }])
  assert.equal(asked[0].url, '/chat/completions')
  assert.equal(asked[0].key, 'Bearer test-key')
  assert.equal(asked[0].log, 'off')
  assert.equal(asked[0].body.model, 'b3iq/qwen3.8-27b-abliterated')
  assert.equal(asked[0].body.max_tokens, 4096)
  assert.deepEqual(asked[0].body.messages, [{ role: 'system', content: 'Be candid.' }, ...question])
})

test('sends no key when it has none', async () => {
  const { lines } = await start()
  asked = []
  await lines(question)
  assert.equal(asked[0].key, undefined)
})

test('waits for a busy model, and says so once', async () => {
  const { lines } = await start()
  answers = [refuse(503, 'infer_backend_unavailable'), refuse(429, 'rate_limited'), words('Hi')]
  assert.deepEqual((await lines(question)).slice(0, 2), [{ waiting: true }, { text: 'Hi' }])
})

test('gives up on a model that stays busy', async () => {
  const { lines } = await start({ PATIENCE_MS: '500' })
  answers = Array(9).fill(refuse(503, 'infer_backend_unavailable'))
  assert.deepEqual((await lines(question)).at(-1), { error: 'busy' })
  answers = []
})

test('names the monthly limit and a broken model', async () => {
  const { lines } = await start()
  answers = [refuse(402, 'spend_cap_exceeded'), refuse(500, 'internal')]
  assert.deepEqual(await lines(question), [{ error: 'limit' }])
  assert.deepEqual(await lines(question), [{ error: 'down' }])
})

test('says when the model stops in the middle', async () => {
  const { lines } = await start()
  answers = [(res) => (res.writeHead(200), res.write('data: {"choices":[{"delta":{"content":"Hel"}}]}\n\n'), res.end())]
  assert.deepEqual(await lines(question), [{ text: 'Hel' }, { error: 'down' }])
})

test('stops the model when the visitor leaves', async () => {
  const { send } = await start()
  const closed = new Promise((resolve) => {
    answers = [(res) => (res.writeHead(200), res.write('data: {"choices":[{"delta":{"content":"Hel"}}]}\n\n'), res.on('close', resolve))]
  })
  const leave = new AbortController()
  const res = await send(question, { signal: leave.signal })
  await res.body.getReader().read()
  leave.abort()
  await closed
})

test('writes only a few replies at once', async () => {
  const { lines } = await start({ REPLIES_AT_ONCE: '1' })
  answers = [(res) => setTimeout(() => words('One')(res), 300), words('Two')]
  const [one, two] = await Promise.all([lines(question), new Promise((r) => setTimeout(r, 60)).then(() => lines(question))])
  assert.equal(one[0].text, 'One')
  assert.deepEqual(two.slice(0, 2), [{ waiting: true }, { text: 'Two' }])
})

test('leaves places for other visitors', async () => {
  const { send } = await start({ REPLIES_AT_ONCE: '4' })
  const from = (ip) => send(question, { headers: { 'x-forwarded-for': ip } })
  const open = []
  answers = Array(3).fill((res) => (open.push(res), res.writeHead(200), res.write('data: {"choices":[{"delta":{"content":"Hel"}}]}\n\n')))
  const first = async (res) => JSON.parse(new TextDecoder().decode((await (await res).body.getReader().read()).value).split('\n')[0])
  assert.deepEqual(await Promise.all([first(from('1.1.1.1')), first(from('1.1.1.1'))]), [{ text: 'Hel' }, { text: 'Hel' }])
  assert.deepEqual(await first(from('1.1.1.1')), { waiting: true })
  assert.deepEqual(await first(from('2.2.2.2')), { text: 'Hel' })
  for (const res of open) res.end()
  answers = []
})

test('answers only its own page, and survives an odd address', async () => {
  const { address, send } = await start()
  assert.equal((await send(question, { headers: { 'sec-fetch-site': 'cross-site' } })).status, 403)
  assert.equal((await send(question, { headers: { 'sec-fetch-site': 'same-origin' } })).status, 200)
  for (const path of ['//', '/%', 'http://', '*']) {
    const status = await new Promise((resolve, reject) => request(address, { path }, (res) => (res.resume(), resolve(res.statusCode))).on('error', reject).end())
    assert.equal(status, 404)
  }
  assert.equal((await fetch(`${address}/healthz`)).status, 200)
})

test('limits each visitor by itself', async () => {
  const { send } = await start({ VISITOR_LIMIT: '2' })
  const from = async (ip) => (await send(question, { headers: { 'x-forwarded-for': ip } })).status
  assert.deepEqual([await from('1.1.1.1'), await from('1.1.1.1'), await from('1.1.1.1'), await from('2.2.2.2')], [200, 200, 429, 200])
})

test('refuses what is not a chat', async () => {
  const { send } = await start()
  for (const messages of [[], 'hi', [{ role: 'system', content: 'x' }], [{ role: 'assistant', content: 'x' }], [{ role: 'user', content: ' ' }], [{ role: 'user', content: 'x'.repeat(MAX_MESSAGE + 1) }]])
    assert.equal((await send(messages)).status, 400)
  assert.equal((await send(question, { body: '{' })).status, 400)
  assert.equal((await send(question, { method: 'GET', body: undefined })).status, 405)
})

test('drops the oldest messages of a long chat', () => {
  const long = Array.from({ length: 20 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: `${i} `.padEnd(8000, 'x') })).concat(question)
  const kept = conversation({ messages: long })
  assert.equal(kept.at(-1).content, 'Hello')
  assert.equal(kept[0].role, 'user')
  assert.ok(kept.reduce((n, m) => n + m.content.length, 0) <= MAX_HISTORY)
})

test('serves the page with the model in it, and nothing outside dist', async () => {
  const { address } = await start({ MODEL: 'b3iq/other', MODEL_NAME: 'Other </script>' })
  const page = await fetch(address)
  assert.match(page.headers.get('content-security-policy'), /default-src 'none'/)
  const html = await page.text()
  assert.match(html, /"model":"b3iq\/other"/)
  assert.equal(html.match(/<\/script>/g).length, 1)
  assert.equal((await fetch(address, { headers: { 'if-none-match': page.headers.get('etag') } })).status, 304)
  assert.equal((await fetch(`${address}/..%2fserver.js`)).status, 404)
  assert.equal((await fetch(`${address}/healthz`)).status, 200)
})

test('gives an address three times the free messages, for a day', async (t) => {
  const { address, send } = await start({ FREE_MESSAGES: '2', VISITOR_LIMIT: '1' })
  const from = (visitor) => send(question, { headers: { 'x-forwarded-for': visitor } })
  const page = await (await fetch(address)).text()
  assert.equal(JSON.parse(page.match(/<script id="config"[^>]*>(.*?)<\/script>/)[1]).free, 2)
  for (let i = 0; i < 6; i++) assert.equal((await from('203.0.113.7')).status, 200)
  const refused = await from('203.0.113.7')
  assert.equal(refused.status, 429)
  assert.deepEqual(await refused.json(), { error: 'used' })
  assert.equal((await from('203.0.113.8')).status, 200)
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 86_400_001 })
  assert.equal((await from('203.0.113.7')).status, 200)
})

test('counts one IPv6 network as one visitor', () => {
  assert.equal(network('2001:db8:1:2:aaaa:bbbb:cccc:dddd'), network('2001:db8:1:2::1'))
  assert.notEqual(network('2001:db8:1:2::1'), network('2001:db8:1:3::1'))
  assert.equal(network('2001:db8::1'), '2001:db8:0:0')
  assert.equal(network('::ffff:203.0.113.7'), '::ffff:203.0.113.7')
  assert.equal(network('203.0.113.7'), '203.0.113.7')
})

test('never writes a message to its log', async (t) => {
  const { lines } = await start()
  const log = [t.mock.method(console, 'error', () => {}), t.mock.method(console, 'log', () => {})]
  answers = [(res) => res.writeHead(200).end('data: {"secret words\n\n'), refuse(400, 'invalid_request')]
  await lines([{ role: 'user', content: 'secret words' }])
  await lines([{ role: 'user', content: 'secret words' }])
  assert.doesNotMatch(JSON.stringify(log.flatMap((m) => m.mock.calls.map((c) => c.arguments.map(String)))), /secret/)
})
