// The whole server, with no dependencies: it serves the built page from dist/ and passes each chat to B3IQ.
// The page never sees a key, and it can't choose the model.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { brotliCompressSync, constants } from 'node:zlib'

const number = (value, fallback) => (Number(value) > 0 ? Number(value) : fallback)

export function settings(env = process.env) {
  return {
    port: number(env.PORT, 3000),
    // Inside a B3IQ service this address needs no key. Anywhere else, set INFER_URL and B3IQ_API_KEY.
    url: (env.INFER_URL || 'http://127.0.0.1:7700/v1/infer').replace(/\/+$/, ''),
    key: env.B3IQ_API_KEY || '',
    model: env.MODEL || 'b3iq/qwen3.8-27b-abliterated',
    name: env.MODEL_NAME || 'Qwen3.8 27B',
    system: env.SYSTEM_PROMPT || '',
    maxTokens: number(env.MAX_TOKENS, 4096),
    /** For a public demo: the messages someone gets in a day before the page offers them their own copy. 0 is no limit. */
    free: number(env.FREE_MESSAGES, 0),
    /** Messages one visitor may send in ten minutes, and replies the app writes at once. */
    perVisitor: number(env.VISITOR_LIMIT, 60),
    atOnce: number(env.REPLIES_AT_ONCE, 4),
    /** How long a message waits for a free place before it fails. */
    patienceMs: number(env.PATIENCE_MS, 30_000),
  }
}

/** One message, and the part of a chat that is sent along with it. Older messages drop out first. */
export const MAX_MESSAGE = 16_000
export const MAX_HISTORY = 60_000
const MAX_BODY = 2_000_000

/** The messages to send, or null when the request isn't a chat. */
export function conversation(body, system = '') {
  const messages = body?.messages
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > 2000) return null
  for (const m of messages) {
    if ((m?.role !== 'user' && m?.role !== 'assistant') || typeof m.content !== 'string') return null
  }
  const last = messages.at(-1)
  if (last.role !== 'user' || !last.content.trim() || last.content.length > MAX_MESSAGE) return null

  const kept = []
  let size = 0
  for (const { role, content } of messages.toReversed()) {
    size += content.length
    if (kept.length > 0 && size > MAX_HISTORY) break
    if (content) kept.unshift({ role, content })
  }
  while (kept[0].role !== 'user') kept.shift()
  return system ? [{ role: 'system', content: system }, ...kept] : kept
}

/** What went wrong, in the few words the page knows how to explain. */
function reason(status, code = '') {
  if (status === 402 || /spend_cap|quota|budget|credit/.test(code)) return 'limit'
  if (status === 429 || status === 503) return 'busy'
  if (status === 400 || status === 413) return 'refused'
  return 'down'
}

/** The `data:` lines of an event stream, parsed. */
async function* events(body) {
  const decoder = new TextDecoder()
  let rest = ''
  for await (const chunk of body) {
    rest += decoder.decode(chunk, { stream: true })
    const lines = rest.split('\n')
    rest = lines.pop()
    for (const line of lines) {
      if (!line.startsWith('data:')) continue
      const data = line.slice(5).trim()
      if (data === '[DONE]') return
      if (data) yield JSON.parse(data)
    }
  }
}

/** An IPv6 connection has a whole /64 of addresses, so its first half is the visitor. */
export function network(address) {
  if (!address.includes(':') || address.includes('.')) return address
  const [head, tail] = address.split('::').map((part) => part.split(':').filter(Boolean))
  const zeros = tail ? Array(Math.max(0, 8 - head.length - tail.length)).fill('0') : []
  return [...head, ...zeros, ...(tail ?? [])].slice(0, 4).join(':')
}

const sleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener('abort', () => (clearTimeout(timer), reject(signal.reason)), { once: true })
  })

export function app(options = settings(), root = join(import.meta.dirname, 'dist')) {
  const files = pages(root, options)
  const visits = new Map()
  /** The visitor of each reply that is being written. One visitor gets half the places at most. */
  const writing = []
  const half = Math.ceil(options.atOnce / 2)

  // The page counts the free messages of its own browser. An address gets three times as many, since a home or an office
  // shares one, and that holds however often someone empties their browser. All of this is in memory only.
  const [most, within] = options.free ? [options.free * 3, 86_400_000] : [options.perVisitor, 600_000]

  /** Counts a visitor's message. False when they have sent too many. */
  function allowed(visitor, now = Date.now()) {
    const recent = (visits.get(visitor) ?? []).filter((at) => at > now - within)
    if (recent.length >= most) return false
    visits.set(visitor, [...recent, now])
    if (visits.size > 5000) for (const [key, at] of visits) if (at.at(-1) < now - within) visits.delete(key)
    return true
  }

  /** Asks the model, and asks again while it has no free place. */
  async function ask(messages, signal, waiting) {
    const until = Date.now() + options.patienceMs
    for (let wait = 400; ; wait = Math.min(wait * 1.6, 4000)) {
      const res = await fetch(`${options.url}/chat/completions`, {
        method: 'POST',
        signal,
        headers: {
          'content-type': 'application/json',
          // B3IQ keeps no prompts unless its owner turns that on. This keeps this app's out of the log even then.
          'x-b3os-capture-content': 'off',
          ...(options.key && { authorization: `Bearer ${options.key}` }),
        },
        body: JSON.stringify({
          model: options.model,
          messages,
          max_tokens: options.maxTokens,
          stream: true,
          stream_options: { include_usage: true },
          chat_template_kwargs: { enable_thinking: false },
        }),
      })
      if (res.ok) return { stream: res.body }
      const { error } = await res.json().catch(() => ({}))
      const why = reason(res.status, error?.code)
      if (why !== 'busy' || Date.now() + wait > until) {
        console.error(`model answered ${res.status} ${error?.code ?? ''}`)
        return { error: why }
      }
      waiting()
      await sleep(wait, signal)
    }
  }

  /** One reply, as lines of JSON: `waiting`, then `text` as it is written, then `done` or `error`. */
  async function chat(req, res) {
    let body = ''
    for await (const chunk of req.setEncoding('utf8')) {
      body += chunk
      if (body.length > MAX_BODY) return send(res, 413, { error: 'refused' })
    }
    let messages = null
    try {
      messages = conversation(JSON.parse(body), options.system)
    } catch {}
    if (!messages) return send(res, 400, { error: 'refused' })
    const visitor = network(String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress).split(',')[0].trim())
    if (!allowed(visitor)) return send(res, 429, { error: options.free ? 'used' : 'slow_down' })

    const gone = new AbortController()
    res.on('close', () => gone.abort())
    res.writeHead(200, { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store', 'x-accel-buffering': 'no' })
    res.flushHeaders()
    const line = (value) => res.write(`${JSON.stringify(value)}\n`)
    let told = false
    const waiting = () => told || ((told = true), line({ waiting: true }))

    const until = Date.now() + options.patienceMs
    let counted = false
    try {
      while (writing.length >= options.atOnce || writing.filter((v) => v === visitor).length >= half) {
        if (Date.now() > until) return void line({ error: 'busy' })
        waiting()
        await sleep(150, gone.signal)
      }
      writing.push(visitor)
      counted = true

      const { stream, error } = await ask(messages, gone.signal, waiting)
      if (error) return void line({ error })
      const asked = performance.now()
      let first = 0
      let finish = null
      let usage = null
      let timing = null
      for await (const event of events(stream)) {
        if (event.error) return void line({ error: reason(0, event.error.code) })
        const text = event.choices?.[0]?.delta?.content
        if (text) {
          first ||= performance.now()
          line({ text })
        }
        finish = event.choices?.[0]?.finish_reason ?? finish
        usage = event.usage ?? usage
        timing = event.b3os?.timing ?? timing
      }
      if (!finish) return void line({ error: 'down' })
      // Tokens a second, from the first word to the last. The model's own clock when it sends one.
      const ms = timing?.ttft_ms ? timing.total_ms - timing.ttft_ms : performance.now() - (first || asked)
      const tokens = usage?.completion_tokens ?? 0
      const speed = tokens > 20 && ms > 100 ? Math.round((tokens / ms) * 1000) : undefined
      line({ done: { cut: finish === 'length' || undefined, tokens, speed } })
    } catch (error) {
      if (gone.signal.aborted) return
      // Never the message of the error: it can quote what someone wrote.
      console.error('reply failed:', error.name, error.cause?.code ?? '')
      line({ error: 'down' })
    } finally {
      if (counted) writing.splice(writing.indexOf(visitor), 1)
      res.end()
    }
  }

  return createServer((req, res) => {
    const path = req.url.split('?', 1)[0]
    if (path === '/healthz') return send(res, 200, { ok: true })
    if (path === '/api/chat') {
      if (req.method !== 'POST') return send(res, 405, { error: 'refused' })
      // Only this app's own page may ask: another site could spend your tokens from its visitors' browsers.
      if (!['same-origin', 'none', undefined].includes(req.headers['sec-fetch-site'])) return send(res, 403, { error: 'refused' })
      return chat(req, res).catch(() => res.destroy())
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'refused' })
    const file = files.get(path === '/' ? '/index.html' : path)
    if (!file) return send(res, 404, { error: 'not_found' })
    if (req.headers['if-none-match'] === file.headers.etag) return res.writeHead(304, file.headers).end()
    const small = file.brotli && /\bbr\b/.test(req.headers['accept-encoding'] ?? '')
    const data = small ? file.brotli : file.data
    res.writeHead(200, { ...file.headers, 'content-length': data.length, ...(small && { 'content-encoding': 'br' }) })
    res.end(req.method === 'HEAD' ? undefined : data)
  })
}

function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body))
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
}

const POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

/** Every file in dist/, read once and compressed once. */
function pages(root, { model, name, free }) {
  const files = new Map()
  for (const entry of readdirSync(root, { recursive: true })) {
    const full = join(root, entry)
    if (!statSync(full).isFile()) continue
    const path = `/${relative(root, full).split(sep).join('/')}`
    const type = TYPES[extname(path)] ?? 'application/octet-stream'
    let data = readFileSync(full)
    if (path === '/index.html') {
      const config = JSON.stringify({ model, name, free }).replaceAll('<', '\\u003c')
      data = Buffer.from(data.toString().replace(/(<script id="config"[^>]*>)[^<]*/, (_, tag) => tag + config))
    }
    const text = /text|svg/.test(type)
    files.set(path, {
      data,
      brotli: text ? brotliCompressSync(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } }) : null,
      headers: {
        'content-type': type,
        // Vite puts a hash in the name of everything under /assets, so those files never change.
        'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
        etag: `"${createHash('sha256').update(data).digest('base64url').slice(0, 20)}"`,
        vary: 'accept-encoding',
        'x-content-type-options': 'nosniff',
        ...(type.startsWith('text/html') && { 'content-security-policy': POLICY, 'referrer-policy': 'no-referrer' }),
      },
    })
  }
  return files
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const options = settings()
  const server = app(options).listen(options.port, '0.0.0.0', () => console.log(`Ready on port ${options.port}`))
  process.on('SIGTERM', () => {
    server.close(() => process.exit(0))
    server.closeIdleConnections()
  })
}
