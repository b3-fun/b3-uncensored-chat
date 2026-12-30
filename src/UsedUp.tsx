import { useEffect, useRef, useState } from 'react'
import { Download } from 'lucide-react'
import { saveFile } from './file'
import { useStore } from './store'
import { Button } from './ui/controls'
import { Deploy } from './ui/Deploy'

/** Takes the message box's place once a public demo's free messages for the day are gone. */
export function UsedUp() {
  const chats = useStore((s) => s.chats.length > 0)
  const [saved, setSaved] = useState(false)
  const panel = useRef<HTMLElement>(null)
  // The keyboard was in the message box that has just gone.
  useEffect(() => {
    if (document.activeElement === document.body) panel.current!.focus({ preventScroll: true })
  }, [])
  return (
    <section ref={panel} tabIndex={-1} className="used" aria-labelledby="used-title">
      <h2 id="used-title">Today’s free messages are used up</h2>
      <p>
        Keep going on your own copy: the same private chat at your own address, with no daily limit. New B3IQ accounts can claim $2 of credit. No card needed.
      </p>
      <div className="used-actions">
        <Deploy tone="blue" />
        {chats && (
          <Button onClick={() => (saveFile(), setSaved(true))}>
            <Download />
            Take your chats along
          </Button>
        )}
      </div>
      <p className="used-foot" role="status">
        {saved ? 'Saved as a file. Open it from the chat list in your own copy.' : 'Or come back tomorrow for more.'}
      </p>
    </section>
  )
}
