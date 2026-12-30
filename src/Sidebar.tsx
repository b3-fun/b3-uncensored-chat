import { useEffect, useMemo, useRef, useState, type MouseEvent, type RefObject } from 'react'
import { Ellipsis, Monitor, Moon, PanelLeft, Pencil, Plus, Search, Sun, Trash2 } from 'lucide-react'
import { DropdownMenu, ToggleGroup } from 'radix-ui'
import type { Theme } from './hooks'
import { remove, rename, useStore, type Chat } from './store'
import { Brand } from './ui/Brand'
import { Button, Confirm, IconButton } from './ui/controls'

const DAY = 86_400_000

/** Today, Yesterday, This week, then a month at a time. */
function groupOf(at: number, now = new Date()) {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  if (at >= midnight) return 'Today'
  if (at >= midnight - DAY) return 'Yesterday'
  if (at >= midnight - 6 * DAY) return 'This week'
  const date = new Date(at)
  return date.toLocaleDateString('en-US', { month: 'long', year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric' })
}

type ThemeChoice = [Theme, (theme: Theme) => void]

type Props = { open?: string; theme: ThemeChoice; onPick: (chat: string | null) => void; onHide: (e: MouseEvent) => void; hide: RefObject<HTMLButtonElement | null> }

export function Sidebar({ open, theme, onPick, onHide, hide }: Props) {
  const chats = useStore((s) => s.chats)
  const full = useStore((s) => s.unsaved === 'full')
  const start = useRef<HTMLButtonElement>(null)
  const [query, setQuery] = useState('')
  const [deleting, setDeleting] = useState<Chat[] | null>(null)

  const groups = useMemo(() => {
    const words = query.toLowerCase().trim()
    const found = words ? chats.filter((c) => c.title.toLowerCase().includes(words) || c.messages.some((m) => m.text.toLowerCase().includes(words))) : chats
    return Object.entries(Object.groupBy(found, (c) => groupOf(c.at))) as [string, Chat[]][]
  }, [chats, query])

  return (
    <nav className="list" aria-label="Chats">
      <div className="list-head">
        <Brand />
        <IconButton label="Hide chats" ref={hide} onClick={onHide}>
          <PanelLeft />
        </IconButton>
      </div>
      <Button className="new" ref={start} onClick={() => onPick(null)}>
        <Plus />
        New chat
      </Button>
      {chats.length > 0 && (
        <label className="search">
          <Search aria-hidden="true" />
          <input
            type="text"
            aria-label="Search chats"
            placeholder="Search chats"
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && query) (e.stopPropagation(), setQuery(''))
            }}
          />
        </label>
      )}

      <div className="rows">
        {chats.length === 0 && <p className="none">Your chats will be here.</p>}
        {chats.length > 0 && groups.length === 0 && <p className="none">No chat has “{query.trim()}”.</p>}
        {groups.map(([name, list]) => (
          <section key={name}>
            <h2>{name}</h2>
            <ul>
              {list.map((chat) => (
                <Row key={chat.id} chat={chat} open={chat.id === open} onPick={onPick} onDelete={() => setDeleting([chat])} />
              ))}
            </ul>
          </section>
        ))}
      </div>

      {full && <p className="full">Delete some chats to make room.</p>}
      <div className="list-foot">
        <ThemeSwitch theme={theme} />
        {chats.length > 0 && (
          <IconButton label="Delete all chats" onClick={() => setDeleting(chats)}>
            <Trash2 />
          </IconButton>
        )}
      </div>

      {deleting && (
        <Confirm
          title={deleting.length === 1 ? 'Delete this chat?' : `Delete ${deleting.length} chats?`}
          body={deleting.length === 1 ? `“${deleting[0].title}” is saved only in this browser. You can’t get it back.` : 'They are saved only in this browser. You can’t get them back.'}
          action="Delete"
          onConfirm={() => remove(deleting.map((c) => c.id))}
          onClose={() => setDeleting(null)}
          back={start}
        />
      )}
    </nav>
  )
}

function Row({ chat, open, onPick, onDelete }: { chat: Chat; open: boolean; onPick: (chat: string) => void; onDelete: () => void }) {
  const running = useStore((s) => s.runs.some((r) => r.chat === chat.id))
  const [naming, setNaming] = useState(false)
  const next = useRef<'name' | null>(null)
  // After a rename with the keyboard, the focus goes back to the chat.
  const main = useRef<HTMLButtonElement>(null)
  const key = useRef<string | null>(null)
  useEffect(() => {
    if (!naming && key.current) main.current?.focus()
    key.current = null
  }, [naming])
  if (naming)
    return (
      <li>
        <input
          className="name"
          type="text"
          aria-label="Chat name"
          autoFocus
          defaultValue={chat.title}
          maxLength={120}
          onFocus={(e) => e.currentTarget.select()}
          onBlur={(e) => {
            if (key.current !== 'Escape') rename(chat.id, e.currentTarget.value)
            setNaming(false)
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || (e.key !== 'Enter' && e.key !== 'Escape')) return
            e.preventDefault()
            e.stopPropagation()
            key.current = e.key
            e.currentTarget.blur()
          }}
        />
      </li>
    )
  return (
    <li className="row" data-open={open}>
      <button type="button" ref={main} className="row-main" aria-current={open ? 'page' : undefined} onClick={() => onPick(chat.id)}>
        <span dir="auto">{chat.title}</span>
        {running && !open && <i className="running" role="img" aria-label="Writing" />}
      </button>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger className="row-more" aria-label={`More for ${chat.title}`}>
          <Ellipsis />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            className="menu"
            align="start"
            sideOffset={4}
            collisionPadding={8}
            onCloseAutoFocus={(e) => {
              if (next.current) (e.preventDefault(), setNaming(true))
              next.current = null
            }}
          >
            <DropdownMenu.Item onSelect={() => (next.current = 'name')}>
              <Pencil />
              Rename
            </DropdownMenu.Item>
            <DropdownMenu.Item className="danger" onSelect={onDelete}>
              <Trash2 />
              Delete
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </li>
  )
}

const THEMES = [
  ['light', 'Light', Sun],
  ['dark', 'Dark', Moon],
  ['system', 'Same as this device', Monitor],
] as const

function ThemeSwitch({ theme: [theme, setTheme] }: { theme: ThemeChoice }) {
  return (
    <ToggleGroup.Root type="single" className="themes" aria-label="Theme" value={theme} onValueChange={(value) => value && setTheme(value as Theme)}>
      {THEMES.map(([value, label, Icon]) => (
        <ToggleGroup.Item key={value} value={value} aria-label={label}>
          <Icon />
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  )
}
