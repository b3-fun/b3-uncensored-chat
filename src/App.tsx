import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'
import { Lock, PanelLeft, SquarePen } from 'lucide-react'
import { Dialog, Tooltip } from 'radix-ui'
import { Composer, focusField } from './Composer'
import { config } from './config'
import { Conversation } from './Conversation'
import { useOpenChat, usePhone, useTheme } from './hooks'
import { Sidebar } from './Sidebar'
import { Facts, Headline, Starters } from './Start'
import { ask, useStore } from './store'
import { feel } from './touch'
import { Brand } from './ui/Brand'
import { IconButton } from './ui/controls'
import { Deploy } from './ui/Deploy'
import { Privacy } from './ui/Privacy'
import { UsedUp } from './UsedUp'

const UNSAVED = {
  full: 'No room left in this browser, so new chats are gone when you close the page.',
  blocked: 'This browser doesn’t allow saving, so chats are gone when you close the page.',
}

export function App() {
  const phone = usePhone()
  const [open, go] = useOpenChat()
  const chat = useStore((s) => s.chats.find((c) => c.id === open))
  const run = useStore((s) => s.runs.find((r) => r.chat === open))
  const saved = useStore((s) => s.chats.length > 0)
  const unsaved = useStore((s) => s.unsaved)
  // The last free reply is still being written: its Stop button is in the message box.
  const used = useStore((s) => s.left === 0) && !run
  // The list opens by itself only when there is something in it.
  const [list, setList] = useState(() => saved && matchMedia('(min-width: 1024px)').matches)
  const [drawer, setDrawer] = useState(false)
  const theme = useTheme()
  const field = useRef<HTMLTextAreaElement>(null)
  const focus = useCallback(() => focusField(field.current), [])

  // An address of a chat that isn't in this browser opens a new one.
  useEffect(() => {
    if (open && !chat) go(null, true)
  }, [open, chat, go])
  useEffect(() => {
    document.title = chat ? `${chat.title} · Uncensored Chat` : 'Uncensored Chat'
  }, [chat?.title])
  useEffect(focus, [open, focus])

  const picked = useRef(false)
  const pick = (id: string | null) => {
    picked.current = true
    go(id)
    setDrawer(false)
    focus()
  }
  // The first message moves the message box from the middle of the page to its foot.
  const send = (text: string) => {
    feel('light')
    const start = () => go(ask(chat?.id ?? null, text))
    if (chat || !document.startViewTransition) start()
    else document.startViewTransition(() => flushSync(start))
  }

  const show = useRef<HTMLButtonElement>(null)
  const hide = useRef<HTMLButtonElement>(null)
  // One of the two buttons goes away when it is pressed. The keyboard's focus moves to the other.
  const toggle = (e: MouseEvent, shown: boolean) => {
    flushSync(() => (phone ? setDrawer(shown) : setList(shown)))
    if (e.detail > 0) focus()
    else if (!phone) (shown ? hide : show).current?.focus()
  }
  return (
    <Tooltip.Provider delayDuration={400} skipDelayDuration={200}>
      <div className="app">
        {!phone && (
          <aside className="side" data-open={list} inert={!list}>
            <Sidebar open={chat?.id} theme={theme} onPick={pick} onHide={(e) => toggle(e, false)} hide={hide} />
          </aside>
        )}
        {phone && (
          <Dialog.Root open={drawer} onOpenChange={setDrawer}>
            <Dialog.Portal>
              <Dialog.Overlay className="veil" />
              <Dialog.Content
                className="drawer"
                aria-describedby={undefined}
                onOpenAutoFocus={(e) => {
                  e.preventDefault()
                  picked.current = false
                  ;(e.currentTarget as HTMLElement).focus()
                }}
                onCloseAutoFocus={(e) => {
                  e.preventDefault()
                  if (picked.current) focus()
                  else show.current?.focus()
                }}
              >
                <Dialog.Title className="hidden">Chats</Dialog.Title>
                <Sidebar open={chat?.id} theme={theme} onPick={pick} onHide={(e) => toggle(e, false)} hide={hide} />
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        )}

        <main className="stage" data-new={!chat}>
          <header className="bar">
            {(phone || !list) && (
              <IconButton label="Show chats" ref={show} onClick={(e) => toggle(e, true)}>
                <PanelLeft />
              </IconButton>
            )}
            {chat ? (
              <h1 className="bar-title" dir="auto">
                {chat.title}
              </h1>
            ) : (
              <div className="bar-title">{(phone || !list) && <Brand />}</div>
            )}
            {(phone || !list) && chat && (
              <IconButton label="New chat" onClick={() => pick(null)}>
                <SquarePen />
              </IconButton>
            )}
            {config.free > 0 && !used && <Deploy />}
          </header>

          {chat ? <Conversation key={chat.id} chat={chat} run={run} /> : <Headline />}
          {used ? <UsedUp /> : <Composer key={`box ${chat?.id}`} field={field} chat={chat?.id ?? null} busy={Boolean(run)} onSend={send} />}
          {!chat && !used && <Starters onPick={send} />}
          {!chat && config.free > 0 && <Facts />}
          <p className="fine">
            {unsaved ? (
              <strong role="alert">{UNSAVED[unsaved]}</strong>
            ) : (
              <Privacy className="fine-link">
                <Lock />
                Private: saved only in this browser.
              </Privacy>
            )}{' '}
            Can be wrong.
          </p>
        </main>
      </div>
    </Tooltip.Provider>
  )
}
