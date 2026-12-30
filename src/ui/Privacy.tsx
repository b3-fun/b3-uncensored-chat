import type { ReactNode } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { Popover } from 'radix-ui'
import { config, REPO } from '../config'

/** Opens what happens to a message. */
export function Privacy({ className, children }: { className: string; children: ReactNode }) {
  return (
    <Popover.Root>
      <Popover.Trigger className={className}>{children}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="popover" side="top" sideOffset={8} collisionPadding={12}>
          <h3>What happens to a message</h3>
          <ul className="points">
            <li>There’s no account and no tracker. Your chats are saved in this browser and nowhere else.</li>
            <li>The model runs on B3IQ, which drops a message once it’s answered. It’s never logged or used for training.</li>
            <li>
              We count messages and tokens, never what’s in them. Your network address is held in memory for {config.free ? 'a day, to share out the free messages' : 'ten minutes, to stop floods'}.
            </li>
          </ul>
          <a className="more" href={`${REPO}#privacy`} target="_blank" rel="noreferrer">
            Check it in the code
            <ArrowUpRight />
          </a>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
