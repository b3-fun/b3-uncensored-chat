import { lazy, memo, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowDown, Check, Copy, Pencil, RotateCcw } from 'lucide-react'
import { MAX_MESSAGE } from './config'
import { useCopy } from './hooks'
import { ask, askAgain, useStore, type Chat, type Message, type Run } from './store'
import { feel } from './touch'
import { Button, IconButton } from './ui/controls'
import { Deploy } from './ui/Deploy'
import { Fallback } from './ui/Fallback'
import { RedactedLine } from './ui/Redaction'

const markdown = () => import('./Markdown')
const Markdown = lazy(markdown)
void markdown()

/** Within this many pixels of the end counts as the end. */
const NEAR = 80

export function Conversation({ chat, run }: { chat: Chat; run?: Run }) {
  const scroller = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  // What the page follows while a reply grows: the end, or the end until the question reaches the top, so that a long
  // reply can be read from its start. A scroll by hand turns it off.
  const follow = useRef<'end' | 'question' | null>('end')
  const placed = useRef(0)
  const [away, setAway] = useState(false)

  const look = () => {
    const el = scroller.current!
    setAway(el.scrollHeight - el.scrollTop - el.clientHeight > NEAR)
  }
  useLayoutEffect(() => {
    const el = scroller.current!
    const place = () => {
      if (follow.current) {
        const end = el.scrollHeight - el.clientHeight
        const question = [...el.querySelectorAll<HTMLElement>('.question')].at(-1)
        el.scrollTop = follow.current === 'question' && question ? Math.min(end, question.offsetTop - 16) : end
        placed.current = el.scrollTop
      }
      look()
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(inner.current!)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  // A new question is always in view.
  const asked = chat.messages.filter((m) => m.role === 'user').at(-1)?.id
  const writing = Boolean(run)
  const end = chat.messages.at(-1)!
  // For a screen reader: a reply is read out when it was written while the chat was open.
  const wrote = useRef(false)
  wrote.current ||= writing
  const none = useStore((s) => s.left === 0)
  useEffect(() => {
    if (writing || !wrote.current || end.end === 'stopped') return
    feel(none ? 'warning' : end.end && end.end !== 'cut' ? 'error' : 'success')
  }, [writing])
  useLayoutEffect(() => {
    if (!writing) return
    follow.current = 'question'
    scroller.current!.scrollTop = scroller.current!.scrollHeight
    placed.current = scroller.current!.scrollTop
  }, [asked, writing])
  const toEnd = () => {
    const el = scroller.current!
    // A reply that grows would stop a smooth scroll on its way.
    const jump = writing || matchMedia('(prefers-reduced-motion: reduce)').matches
    follow.current = 'end'
    el.scrollTo({ top: el.scrollHeight, behavior: jump ? 'instant' : 'smooth' })
  }

  return (
    <>
      <div
        ref={scroller}
        className="talk"
        tabIndex={-1}
        onScroll={(e) => {
          const el = e.currentTarget
          if (Math.abs(el.scrollTop - placed.current) > 2) follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR ? 'end' : null
          look()
        }}
      >
        <div ref={inner} className="talk-inner">
          {chat.messages.map((m, i) => {
            const last = i === chat.messages.length - 1
            return m.role === 'user' ? (
              <Question key={m.id} chat={chat.id} message={m} still={writing || none} />
            ) : (
              <Reply key={m.id} chat={chat.id} message={m} last={last} phase={last ? run?.phase : undefined} still={writing || none} />
            )
          })}
          {!run && end.role === 'user' && (
            <p className="end">
              This question has no reply.
              {!none && <TryAgain chat={chat.id} message={end.id} />}
            </p>
          )}
        </div>
      </div>
      <p className="hidden" role="status">
        {run ? (run.phase === 'waiting' ? 'Waiting for a free place' : 'Writing a reply') : wrote.current && end.text}
      </p>
      <div className="to-end" data-shown={away} inert={!away}>
        <IconButton label="Go to the end" tone="pale" onClick={toEnd}>
          <ArrowDown />
        </IconButton>
      </div>
    </>
  )
}

const Question = memo(function Question({ chat, message, still }: { chat: string; message: Message; still: boolean }) {
  const [editing, setEditing] = useState(false)
  if (editing) return <Edit chat={chat} message={message} onClose={() => setEditing(false)} />
  return (
    <article className="question" aria-label="You">
      <p dir="auto">{message.text}</p>
      <div className="actions">
        <CopyText text={message.text} />
        {!still && (
          <IconButton label="Edit" onClick={() => setEditing(true)}>
            <Pencil />
          </IconButton>
        )}
      </div>
    </article>
  )
})

function Edit({ chat, message, onClose }: { chat: string; message: Message; onClose: () => void }) {
  const [text, setText] = useState(message.text)
  const field = useRef<HTMLTextAreaElement>(null)
  const ready = Boolean(text.trim()) && text.length <= MAX_MESSAGE
  const save = () => {
    if (!ready) return
    onClose()
    askAgain(chat, message.id, text)
  }
  useEffect(() => {
    field.current!.focus()
    field.current!.setSelectionRange(text.length, text.length)
  }, [])
  return (
    <form className="edit" onSubmit={(e) => (e.preventDefault(), save())}>
      <textarea
        ref={field}
        dir="auto"
        aria-label="Edit your message"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose()
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && !matchMedia('(pointer: coarse)').matches) (e.preventDefault(), save())
        }}
      />
      <div className="edit-actions">
        <span>This replaces everything after it.</span>
        <Button onClick={onClose}>Cancel</Button>
        <Button tone="blue" type="submit" disabled={!ready}>
          Send
        </Button>
      </div>
    </form>
  )
}

const ENDS: Record<NonNullable<Message['end']>, string> = {
  stopped: 'You stopped this reply.',
  left: 'The page was closed before this reply was done.',
  cut: 'This reply reached its longest length.',
  busy: 'The model is busy. Try again in a moment.',
  limit: 'This chat has used its budget for the month.',
  slow_down: 'You sent many messages in a short time. Try again in a few minutes.',
  refused: 'This message could not be sent. It may be too long.',
  used: 'This network has used its free messages for today.',
  down: 'The connection to the model broke off.',
  offline: 'You are offline.',
}

const Reply = memo(function Reply({ chat, message, last, phase, still }: { chat: string; message: Message; last: boolean; phase?: Run['phase']; still: boolean }) {
  const { text, end, speed } = message
  const failed = end && !['stopped', 'left', 'cut'].includes(end)
  return (
    <article className="reply" aria-label="Reply" aria-busy={Boolean(phase)}>
      {text && (
        <div className="prose" data-live={Boolean(phase)} dir="auto">
          <Fallback plain={<p className="plain">{text}</p>}>
            <Suspense fallback={<p className="plain">{text}</p>}>
              <Markdown text={text} />
            </Suspense>
          </Fallback>
        </div>
      )}
      {phase && !text && (
        <p className="wait">
          <RedactedLine />
          {phase === 'waiting' && 'Waiting for a free place'}
        </p>
      )}
      {!phase && end && (
        <p className="end" data-failed={Boolean(failed) && end !== 'limit'} role={failed ? 'alert' : undefined}>
          {ENDS[end]}
          {last && !still && (failed || !text) && end !== 'limit' && <TryAgain chat={chat} message={message.id} />}
          {last && end === 'limit' && <Deploy />}
          {last && !still && end === 'cut' && <Button onClick={() => ask(chat, 'Go on')}>Go on</Button>}
        </p>
      )}
      {!phase && text && (
        <div className="actions" data-kept={last}>
          <CopyText text={text} />
          {last && !still && (
            <IconButton label="Write it again" onClick={() => askAgain(chat, message.id)}>
              <RotateCcw />
            </IconButton>
          )}
          {speed && <span className="speed">{speed} tokens/s</span>}
        </div>
      )}
    </article>
  )
})

function TryAgain({ chat, message }: { chat: string; message: string }) {
  return (
    <Button onClick={() => askAgain(chat, message)}>
      <RotateCcw />
      Try again
    </Button>
  )
}

function CopyText({ text }: { text: string }) {
  const [copied, copy] = useCopy()
  return (
    <IconButton label={copied ? 'Copied' : 'Copy'} onClick={() => copy(text)}>
      {copied ? <Check /> : <Copy />}
    </IconButton>
  )
}
