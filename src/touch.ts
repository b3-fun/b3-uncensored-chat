import { WebHaptics } from 'web-haptics'

const haptics = new WebHaptics()

/**
 * A small tap on a phone, at the moment something changes on the screen. The words are the same as in Apple's guidelines:
 * `light` for a press, `selection` for a switch, `success`, `warning` and `error` for how something ended.
 */
export function feel(kind: 'light' | 'selection' | 'success' | 'warning' | 'error') {
  if (matchMedia('(pointer: coarse)').matches && document.visibilityState === 'visible') void haptics.trigger(kind)
}
