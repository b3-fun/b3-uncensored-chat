import { useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from 'react'
import { ArrowUp, Check, Copy, Info, Square } from 'lucide-react'
import { Popover } from 'radix-ui'
import { config, MAX_MESSAGE } from './config'
import { useCopy } from './hooks'
import { stop, useStore } from './store'
import { feel } from './touch'
import { IconButton } from './ui/controls'

/** A press on a button leaves the cursor, and a phone's keyboard, in the message box. */
const keepFocus = (e: PointerEvent) => e.preventDefault()

/** Puts the cursor in the message box, except where that would open a phone's keyboard. */
export const focusField = (field: HTMLTextAreaElement | null) => {
  if (matchMedia('(pointer: fine)').matches) field?.focus()
}

/** What was typed and not sent yet, for each chat, until the page closes. */
const drafts = new Map<string | null, string>()

export function Composer({ field, chat, busy, onSend }: { field: RefObject<HTMLTextAreaElement | null>; chat: string | null; busy: boolean; onSend: (text: string) => void }) {
  const box = useRef<HTMLFormElement>(null)
  const [text, setText] = useState(() => drafts.get(chat) ?? '')
  const over = text.length - MAX_MESSAGE
  const left = useStore((s) => s.left)
  const ready = Boolean(text.trim()) && over <= 0 && !busy

  const write = (value: string) => {
    setText(value)
    drafts.set(chat, value)
  }
  useLayoutEffect(() => {
    const el = field.current!
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [text, field])

  const send = () => {
    if (!ready) return
    write('')
    onSend(text)
  }

  return (
    <form
      ref={box}
      className="composer"
      onSubmit={(e) => (e.preventDefault(), send())}
      onPointerDown={(e) => {
        // A press on the box's empty parts goes to the field.
        if (e.target === e.currentTarget) (e.preventDefault(), field.current?.focus())
      }}
    >
      <textarea
        ref={field}
        rows={1}
        dir="auto"
        aria-label="Message"
        placeholder={chat ? 'Reply' : 'Ask anything'}
        value={text}
        onChange={(e) => write(e.target.value)}
        onKeyDown={(e) => {
          const touch = matchMedia('(pointer: coarse)').matches
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && !touch) (e.preventDefault(), send())
          if (e.key === 'Escape' && busy && chat) stop(chat)
        }}
      />
      <div className="composer-row">
        <About over={box} />
        {over <= -1000 && left <= 5 && <span className="count">{left === 1 ? 'Last free message today' : `${left} free messages left today`}</span>}
        {over > -1000 && (
          <span className="count" data-over={over > 0} role="status">
            {over > 0 ? `${over.toLocaleString('en-US')} characters too long` : `${(-over).toLocaleString('en-US')} left`}
          </span>
        )}
        {busy ? (
          <IconButton label="Stop" tone="pale" className="send" onPointerDown={keepFocus} onClick={() => (feel('light'), stop(chat!), focusField(field.current))}>
            <Square className="filled" />
          </IconButton>
        ) : (
          <IconButton label="Send" tone="blue" className="send" type="submit" disabled={!ready} onPointerDown={keepFocus}>
            <ArrowUp />
          </IconButton>
        )}
      </div>
    </form>
  )
}

/** The model's name. Opens what it is, over the message box. */
function About({ over }: { over: RefObject<HTMLFormElement | null> }) {
  const [copied, copy] = useCopy()
  return (
    <Popover.Root>
      <Popover.Trigger className="model">
        {config.name}
        <Info aria-hidden="true" />
      </Popover.Trigger>
      <Popover.Anchor virtualRef={over as RefObject<HTMLFormElement>} />
      <Popover.Portal>
        <Popover.Content className="popover" side="top" align="start" sideOffset={8} collisionPadding={12}>
          <h3>{config.name}, abliterated</h3>
          <p>Its refusals were edited out of the weights, so it rarely says no. It still makes things up. Check what matters.</p>
          <button type="button" className="model-id" onClick={() => copy(config.model)} aria-label={`Copy ${config.model}`}>
            <code>{config.model}</code>
            {copied ? <Check /> : <Copy />}
          </button>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
