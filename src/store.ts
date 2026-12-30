import { useSyncExternalStore } from 'react'

export type Failure = 'busy' | 'limit' | 'slow_down' | 'refused' | 'down' | 'offline'

export type Message = {
  id: string
  role: 'user' | 'assistant'
  text: string
  /** How a reply ended, when it didn't end by itself. */
  end?: 'stopped' | 'cut' | Failure
  /** Tokens a second. */
  speed?: number
}

export type Chat = { id: string; title: string; at: number; messages: Message[] }

/** What a running reply is doing. */
export type Run = { chat: string; phase: 'asking' | 'waiting' | 'writing' }

type State = { chats: Chat[]; runs: Run[]; full: boolean }

const PREFIX = 'chat:'
const listeners = new Set<() => void>()
const stops = new Map<string, AbortController>()
let state: State = { chats: load(), runs: [], full: false }

/** Every chat has a key of its own, so two open tabs don't undo each other's work. */
function load(): Chat[] {
  const chats: Chat[] = []
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(PREFIX)) continue
      const chat = JSON.parse(localStorage.getItem(key)!) as Chat
      if (Array.isArray(chat.messages)) chats.push(chat)
    }
  } catch {}
  return chats.sort((a, b) => b.at - a.at)
}

function set(next: Partial<State>) {
  state = { ...state, ...next }
  for (const listener of listeners) listener()
}

function save(chat: Chat) {
  try {
    localStorage.setItem(PREFIX + chat.id, JSON.stringify(chat))
    if (state.full) set({ full: false })
  } catch {
    set({ full: true })
  }
}

addEventListener('storage', (event) => {
  if (event.key && !event.key.startsWith(PREFIX)) return
  // A chat that is being written here stays as it is here.
  const mine = state.chats.filter((c) => state.runs.some((r) => r.chat === c.id))
  const others = load().filter((c) => !mine.some((m) => m.id === c.id))
  set({ chats: [...mine, ...others].sort((a, b) => b.at - a.at) })
})

export function useStore<T>(pick: (state: State) => T): T {
  return useSyncExternalStore(
    (listener) => (listeners.add(listener), () => listeners.delete(listener)),
    () => pick(state),
  )
}

const id = () => Math.random().toString(36).slice(2, 10)
const find = (chat: string) => state.chats.find((c) => c.id === chat)

function change(chat: string, edit: (chat: Chat) => Chat) {
  set({ chats: state.chats.map((c) => (c.id === chat ? edit(c) : c)) })
}

const setLast = (chat: string, edit: (message: Message) => Message) =>
  change(chat, (c) => ({ ...c, messages: c.messages.map((m, i) => (i === c.messages.length - 1 ? edit(m) : m)) }))

const setPhase = (chat: string, phase: Run['phase']) =>
  set({ runs: state.runs.map((r) => (r.chat === chat ? { chat, phase } : r)) })

/** The first line of the first question, cut at a word. */
export function titleOf(text: string) {
  const line = text.trim().split('\n')[0].replace(/\s+/g, ' ')
  if (line.length <= 60) return line
  return `${line.slice(0, 60).replace(/\s+\S*$/, '')}…`
}

/** Sends a message, in a new chat when there is none. Returns the chat's id. */
export function ask(chat: string | null, text: string): string {
  const question: Message = { id: id(), role: 'user', text: text.trim() }
  const now = Date.now()
  let key = chat
  if (key && find(key)) {
    change(key, (c) => ({ ...c, at: now, messages: [...c.messages, question] }))
    set({ chats: state.chats.toSorted((a, b) => b.at - a.at) })
  } else {
    key = id()
    set({ chats: [{ id: key, title: titleOf(text), at: now, messages: [question] }, ...state.chats] })
  }
  void reply(key)
  return key
}

/** Writes the last question's reply again, or asks a changed question in its place. */
export function askAgain(chat: string, message: string, text?: string) {
  if (stops.has(chat)) return
  change(chat, (c) => {
    const at = c.messages.findIndex((m) => m.id === message)
    const question = c.messages.slice(0, at + 1).findLastIndex((m) => m.role === 'user')
    const messages = c.messages.slice(0, question + 1)
    if (text !== undefined) messages[question] = { ...messages[question], id: id(), text: text.trim() }
    return { ...c, messages, title: question === 0 && text !== undefined ? titleOf(text) : c.title }
  })
  void reply(chat)
}

export const stop = (chat: string) => stops.get(chat)?.abort()

export function rename(chat: string, title: string) {
  if (!title.trim()) return
  change(chat, (c) => ({ ...c, title: title.trim() }))
  save(find(chat)!)
}

export function remove(chats: string[]) {
  for (const chat of chats) {
    stop(chat)
    localStorage.removeItem(PREFIX + chat)
  }
  set({ chats: state.chats.filter((c) => !chats.includes(c.id)), full: false })
}

type Line = { text?: string; waiting?: true; error?: Failure; done?: { cut?: true; speed?: number } }

async function* lines(body: ReadableStream<Uint8Array<ArrayBuffer>>): AsyncGenerator<Line> {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader()
  let rest = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) return
    const parts = (rest + value).split('\n')
    rest = parts.pop()!
    for (const part of parts) if (part) yield JSON.parse(part)
  }
}

async function reply(chat: string) {
  const control = new AbortController()
  stops.set(chat, control)
  save(find(chat)!)
  const messages = find(chat)!.messages.filter((m) => m.text).map((m) => ({ role: m.role, content: m.text }))
  change(chat, (c) => ({ ...c, messages: [...c.messages, { id: id(), role: 'assistant', text: '' }] }))
  set({ runs: [...state.runs, { chat, phase: 'asking' }] })

  // Words arrive one by one. The page draws them together, at most once a frame.
  let text = ''
  let frame = 0
  const draw = () => {
    frame = 0
    setLast(chat, (m) => ({ ...m, text }))
  }

  let end: Message['end'] = 'down'
  let speed: number | undefined
  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      signal: control.signal,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages }),
    })
    if (!res.ok || !res.body) {
      end = ((await res.json().catch(() => null)) as Line | null)?.error ?? 'down'
    } else {
      for await (const line of lines(res.body)) {
        if (line.waiting) setPhase(chat, 'waiting')
        if (line.text) {
          if (!text) setPhase(chat, 'writing')
          text += line.text
          frame ||= requestAnimationFrame(draw)
        }
        if (line.error) end = line.error
        if (line.done) {
          end = line.done.cut ? 'cut' : undefined
          speed = line.done.speed
        }
      }
    }
  } catch {
    end = control.signal.aborted ? 'stopped' : navigator.onLine ? 'down' : 'offline'
  }

  cancelAnimationFrame(frame)
  stops.delete(chat)
  if (find(chat)) {
    setLast(chat, (m) => ({ ...m, text, end, speed }))
    save(find(chat)!)
  }
  set({ runs: state.runs.filter((r) => r.chat !== chat) })
}
