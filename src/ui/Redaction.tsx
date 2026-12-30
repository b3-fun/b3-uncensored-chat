import { useLayoutEffect, useRef } from 'react'

const CELL = 5
const CLEAR = 900

/**
 * Words under a censor's black bar, which breaks up into pixels and is gone. The words are always in the page: only the
 * bar over them is drawn. A mouse brings it back. With reduced motion there is no bar.
 */
export function Redaction({ children }: { children: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const frame = useRef(0)

  const play = (hold: number) => {
    if (frame.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const el = canvas.current!
    const box = el.getBoundingClientRect()
    const ratio = Math.min(devicePixelRatio, 3)
    const columns = Math.ceil(box.width / CELL)
    const rows = Math.ceil(box.height / CELL)
    el.width = columns * CELL * ratio
    el.height = rows * CELL * ratio
    const pen = el.getContext('2d')!
    pen.scale(ratio, ratio)
    pen.fillStyle = getComputedStyle(el).color
    // Each pixel leaves at its own moment: from left to right, with some chance in it.
    const leaves = Array.from({ length: columns * rows }, (_, i) => ((i % columns) / columns) * 0.62 + Math.random() * 0.38)
    const start = performance.now() + hold
    const draw = () => {
      const progress = (performance.now() - start) / CLEAR
      pen.clearRect(0, 0, el.width, el.height)
      leaves.forEach((at, i) => {
        if (progress < at) pen.fillRect((i % columns) * CELL, Math.floor(i / columns) * CELL, CELL, CELL)
      })
      frame.current = progress < 1 ? requestAnimationFrame(draw) : 0
    }
    draw()
  }
  useLayoutEffect(() => {
    play(450)
    return () => {
      cancelAnimationFrame(frame.current)
      frame.current = 0
    }
  }, [])
  return (
    <span className="redaction" onPointerEnter={(e) => e.pointerType === 'mouse' && play(250)}>
      {children}
      <canvas ref={canvas} aria-hidden="true" />
    </span>
  )
}

/** The same bar while a reply is on its way, its pixels blinking. */
export function RedactedLine() {
  return (
    <span className="redacted-line" aria-hidden="true">
      {Array.from({ length: 48 }, (_, i) => (
        <i key={i} style={{ animationDelay: `${((i * 37) % 48) * -40}ms` }} />
      ))}
    </span>
  )
}
