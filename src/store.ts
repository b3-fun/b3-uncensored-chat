import { useSyncExternalStore } from 'react'
import { config } from './config'

export type Failure = 'busy' | 'limit' | 'used' | 'slow_down' | 'refused' | 'down' | 'offline'

export type Message = {
  id: string
  role: 'user' | 'assistant'
  text: string
  /** How a reply ended, when it didn't end by itself. */
  end?: 'stopped' | 'left' | 'cut' | Failure
  /** Tokens a second. */
  speed?: number
}

export type Chat = { id: string; title: string; at: number; messages: Message[] }

/** What a running reply is doing. */
export type Run = { chat: string; phase: 'asking' | 'waiting' | 'writing' }

/** Why chats can't be saved: the browser has no room, or doesn't allow it. */
type Unsaved = 'full' | 'blocked' | null

type State = { chats: Chat[]; runs: Run[]; unsaved: Unsaved; /** Free messages left today. */ left: number }

const PREFIX = 'chat:'
const listeners = new Set<() => void>()
const stops = new Map<string, AbortController>()
let state: State = { chats: load(), runs: [], unsaved: canSave() ? null : 'blocked', left: leftToday() }

/** The browser counts its own free messages, so the server needs no name or number for it. */
function leftToday() {
  if (!config.free) return Infinity
  try {
    const { day, used } = JSON.parse(localStorage.getItem('free')!) as { day: string; used: number }
    return day === new Date().toDateString() ? Math.max(0, config.free - used) : config.free
  } catch {
    return config.free
  }
}

function spend(messages: number) {
  if (!config.free) return
  const left = Math.max(0, state.left - messages)
  set({ left })
  try {
    localStorage.setItem('free', JSON.stringify({ day: new Date().toDateString(), used: config.free - left }))
  } catch {}
}

// A page that stays open over midnight gets the new day's messages when it is looked at again.
addEventListener('visibilitychange', () => {
  if (canSave()) set({ left: leftToday() })
})

function canSave() {
  try {
    return Boolean(localStorage)
  } catch {
    return false
  }
}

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

/** Whether it worked. */
function save(chat: Chat) {
  try {
    localStorage.setItem(PREFIX + chat.id, JSON.stringify(chat))
    if (state.unsaved) set({ unsaved: null })
    return true
  } catch {
    set({ unsaved: canSave() ? 'full' : 'blocked' })
    return false
  }
}

addEventListener('storage', (event) => {
  if (event.key === 'free') set({ left: leftToday() })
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

export const stop = (chat: string, why: 'stopped' | 'left' = 'stopped') => stops.get(chat)?.abort(why)

export function rename(chat: string, title: string) {
  if (!title.trim()) return
  change(chat, (c) => ({ ...c, title: title.trim() }))
  save(find(chat)!)
}

export function remove(chats: string[]) {
  for (const chat of chats) stop(chat)
  try {
    for (const chat of chats) localStorage.removeItem(PREFIX + chat)
    set({ unsaved: null })
  } catch {}
  set({ chats: state.chats.filter((c) => !chats.includes(c.id)) })
}

/**
 * Saves a reply in its place after its question. Another tab may have gone on with the chat meanwhile, so the reply goes
 * into the saved chat. Null when the chat was deleted there.
 */
function keep(chat: Chat, message: Message, wasSaved: boolean): Chat | null {
  const question = chat.messages.at(-2)!.id
  const saved = wasSaved ? load().find((c) => c.id === chat.id) : chat
  if (!saved) return null
  const at = saved.messages.findIndex((m) => m.id === question) + 1
  const answered = saved.messages[at]?.role === 'assistant'
  const kept = at === 0 ? chat : { ...saved, messages: saved.messages.toSpliced(at, answered ? 1 : 0, message) }
  save(kept)
  return kept
}

// A reply that is being written when the page closes is kept as far as it got.
addEventListener('pagehide', () => {
  for (const { chat } of state.runs) {
    const c = find(chat)
    if (c) keep(c, { ...c.messages.at(-1)!, end: 'left' }, true)
    stop(chat, 'left')
  }
})

/** Adds chats from a file. One that is here already, and as new, stays as it is. */
export function add(chats: Chat[]) {
  const fresh = chats.filter((c) => c.at > (find(c.id)?.at ?? 0) && !stops.has(c.id))
  set({ chats: [...fresh, ...state.chats.filter((c) => !fresh.some((f) => f.id === c.id))].sort((a, b) => b.at - a.at) })
  fresh.forEach(save)
}

export const allChats = () => state.chats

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
  const wasSaved = save(find(chat)!)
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
          if (!text) (setPhase(chat, 'writing'), spend(1))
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
    end = control.signal.aborted ? control.signal.reason : navigator.onLine ? 'down' : 'offline'
  }

  cancelAnimationFrame(frame)
  stops.delete(chat)
  if (end === 'used') spend(Infinity)
  const mine = find(chat)
  const kept = mine && keep(mine, { ...mine.messages.at(-1)!, text, end, speed }, wasSaved)
  set({
    chats: state.chats.flatMap((c) => (c.id !== chat ? c : (kept ?? []))),
    runs: state.runs.filter((r) => r.chat !== chat),
  })
}
