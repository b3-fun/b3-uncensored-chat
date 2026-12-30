import { useEffect, type ComponentProps, type ReactNode, type RefObject } from 'react'
import { AlertDialog, Tooltip } from 'radix-ui'
import { feel } from '../touch'

type Tone = 'blue' | 'pale' | 'red' | 'ghost'

export function Button({ tone = 'pale', className = '', ...props }: ComponentProps<'button'> & { tone?: Tone }) {
  return <button type="button" {...props} className={`btn btn-${tone} ${className}`} />
}

/** A round button with only an icon. Its label shows as a tooltip. */
export function IconButton({ label, tone = 'ghost', className = '', ...props }: ComponentProps<'button'> & { label: string; tone?: Tone }) {
  return (
    <Tip label={label}>
      <button type="button" aria-label={label} {...props} className={`btn btn-icon btn-${tone} ${className}`} />
    </Tip>
  )
}

export function Tip({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content className="tip" sideOffset={6} collisionPadding={8}>
          {label}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}

type ConfirmProps = { title: string; body: string; action: string; onConfirm: () => void; onClose: () => void; back: RefObject<HTMLElement | null> }

/** The one dialog that asks before something is deleted. Afterwards the focus goes to `back`. */
export function Confirm({ title, body, action, onConfirm, onClose, back }: ConfirmProps) {
  useEffect(() => feel('warning'), [])
  return (
    <AlertDialog.Root open onOpenChange={(open) => !open && onClose()}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="veil" />
        <AlertDialog.Content className="dialog" onCloseAutoFocus={(e) => (e.preventDefault(), back.current?.focus())}>
          <AlertDialog.Title className="dialog-title">{title}</AlertDialog.Title>
          <AlertDialog.Description className="dialog-body">{body}</AlertDialog.Description>
          <div className="dialog-actions">
            <AlertDialog.Cancel asChild>
              <Button>Cancel</Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action asChild>
              <Button tone="red" onClick={onConfirm}>
                {action}
              </Button>
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}
