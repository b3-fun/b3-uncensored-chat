import { add, allChats, type Chat, type Message } from './store'

/** Saves every chat as one file, to keep or to open in another copy of this app. */
export function saveFile() {
  const url = URL.createObjectURL(new Blob([JSON.stringify({ chats: allChats() }, null, 1)], { type: 'application/json' }))
  Object.assign(document.createElement('a'), { href: url, download: `chats-${new Date().toISOString().slice(0, 10)}.json` }).click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

const isText = (value: unknown): value is string => typeof value === 'string'

/** A chat from a file, with only what a chat has. Null when it isn't one. */
function read(value: Partial<Chat> | null): Chat | null {
  if (!value || !/^\w{1,40}$/.test(String(value.id)) || !isText(value.title) || !Array.isArray(value.messages)) return null
  const messages: Message[] = []
  for (const [i, m] of value.messages.entries()) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant') || !isText(m.text)) return null
    messages.push({ id: isText(m.id) ? m.id : `m${i}`, role: m.role, text: m.text })
  }
  if (messages[0]?.role !== 'user') return null
  return { id: String(value.id), title: value.title.slice(0, 120), at: Number(value.at) || Date.now(), messages }
}

/** Opens the chats of such a file. False when there are none in it. */
export async function openFile(file: File) {
  try {
    const { chats } = JSON.parse(await file.text()) as { chats: Partial<Chat>[] }
    const good = chats.map(read).filter((c) => c !== null)
    add(good)
    return good.length > 0
  } catch {
    return false
  }
}
