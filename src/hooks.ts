import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { feel } from './touch'

export function useMedia(query: string) {
  return useSyncExternalStore(
    (listener) => {
      const media = matchMedia(query)
      media.addEventListener('change', listener)
      return () => media.removeEventListener('change', listener)
    },
    () => matchMedia(query).matches,
  )
}

export const usePhone = () => useMedia('(max-width: 767.98px)')

const readHash = () => location.hash.match(/^#\/(\w+)$/)?.[1] ?? null

/** The open chat's id lives in the address, so Back, Forward and a reload work. */
export function useOpenChat(): [string | null, (chat: string | null, replace?: boolean) => void] {
  const open = useSyncExternalStore((listener) => {
    addEventListener('hashchange', listener)
    addEventListener('popstate', listener)
    return () => {
      removeEventListener('hashchange', listener)
      removeEventListener('popstate', listener)
    }
  }, readHash)
  const go = useCallback((chat: string | null, replace = false) => {
    if (chat === readHash()) return
    history[replace ? 'replaceState' : 'pushState'](null, '', chat ? `#/${chat}` : location.pathname)
    dispatchEvent(new PopStateEvent('popstate'))
  }, [])
  return [open, go]
}

export type Theme = 'light' | 'dark' | 'system'

function readTheme(): Theme {
  try {
    const saved = localStorage.getItem('theme')
    return saved === 'dark' || saved === 'system' ? saved : 'light'
  } catch {
    return 'light'
  }
}

/** The page's theme. public/theme.js reads the same choice before the first paint. */
export function useTheme(): [Theme, (theme: Theme) => void] {
  const [theme, setTheme] = useState(readTheme)
  const system = useMedia('(prefers-color-scheme: dark)')
  useEffect(() => {
    const dark = theme === 'dark' || (theme === 'system' && system)
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = dark ? '#0c0c0e' : '#fafafa'
    try {
      localStorage.setItem('theme', theme)
    } catch {}
  }, [theme, system])
  return [theme, setTheme]
}

/** Copies text, and says so for a moment. */
export function useCopy(): [boolean, (text: string) => void] {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1600)
    return () => clearTimeout(timer)
  }, [copied])
  return [copied, (text) => void navigator.clipboard.writeText(text).then(() => (feel('light'), setCopied(true)), () => {})]
}
