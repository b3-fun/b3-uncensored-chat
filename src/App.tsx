import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ArrowUpRight, PanelLeft, SquarePen } from 'lucide-react'
import { Dialog, Tooltip } from 'radix-ui'
import { REPO } from './config'
import { Composer } from './Composer'
import { Conversation } from './Conversation'
import { useOpenChat, usePhone, useTheme } from './hooks'
import { Sidebar } from './Sidebar'
import { Headline, Starters } from './Start'
import { ask, useStore } from './store'
import { IconButton } from './ui/controls'

export function App() {
  const phone = usePhone()
  const [open, go] = useOpenChat()
  const chat = useStore((s) => s.chats.find((c) => c.id === open))
  const run = useStore((s) => s.runs.find((r) => r.chat === open))
  const [list, setList] = useState(() => matchMedia('(min-width: 1024px)').matches)
  const [drawer, setDrawer] = useState(false)
  const theme = useTheme()
  const field = useRef<HTMLTextAreaElement>(null)
  const focus = useCallback(() => {
    if (matchMedia('(pointer: fine)').matches) field.current?.focus()
  }, [])

  // An address of a chat that isn't in this browser opens a new one.
  useEffect(() => {
    if (open && !chat) go(null, true)
  }, [open, chat, go])
  useEffect(() => {
    document.title = chat ? `${chat.title} · Uncensored Chat` : 'Uncensored Chat'
  }, [chat?.title])
  useEffect(focus, [open, focus])

  const pick = (id: string | null) => {
    go(id)
    setDrawer(false)
    focus()
  }
  // The first message moves the message box from the middle of the page to its foot.
  const send = (text: string) => {
    const start = () => go(ask(chat?.id ?? null, text))
    if (chat || !document.startViewTransition) start()
    else document.startViewTransition(() => flushSync(start))
  }

  const showList = phone ? () => setDrawer(true) : () => setList(true)
  return (
    <Tooltip.Provider delayDuration={400} skipDelayDuration={200}>
      <div className="app">
        {!phone && (
          <aside className="side" data-open={list} inert={!list}>
            <Sidebar open={chat?.id} theme={theme} onPick={pick} onHide={() => setList(false)} />
          </aside>
        )}
        {phone && (
          <Dialog.Root open={drawer} onOpenChange={setDrawer}>
            <Dialog.Portal>
              <Dialog.Overlay className="veil" />
              <Dialog.Content className="drawer" aria-describedby={undefined} onOpenAutoFocus={(e) => e.preventDefault()}>
                <Dialog.Title className="hidden">Chats</Dialog.Title>
                <Sidebar open={chat?.id} theme={theme} onPick={pick} onHide={() => setDrawer(false)} />
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        )}

        <main className="stage" data-new={!chat}>
          <header className="bar">
            {(phone || !list) && (
              <IconButton label="Show chats" onClick={showList}>
                <PanelLeft />
              </IconButton>
            )}
            <h1 className="bar-title" dir="auto">
              {chat?.title}
            </h1>
            {(phone || !list) && chat && (
              <IconButton label="New chat" onClick={() => pick(null)}>
                <SquarePen />
              </IconButton>
            )}
            <a className="btn btn-pale deploy" href={REPO} target="_blank" rel="noreferrer">
              Deploy your own
              <ArrowUpRight />
            </a>
          </header>

          {chat ? <Conversation key={chat.id} chat={chat} run={run} /> : <Headline />}
          <Composer key={chat?.id ?? 'new'} field={field} chat={chat?.id ?? null} busy={Boolean(run)} onSend={send} />
          {!chat && <Starters onPick={send} />}
          <p className="fine">Can be wrong or offensive. Saved only in this browser.</p>
        </main>
      </div>
    </Tooltip.Provider>
  )
}
