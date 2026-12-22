import { useEffect } from 'react'

/**
 * Progressive-enhancement companion to CSS scroll-driven progress & shrinking sticky header.
 * Runs JS scroll listeners ONLY when native CSS scroll-timeline support is absent.
 */
export function ScrollChrome() {
  useEffect(() => {
    const cleanups: Array<() => void> = []

    const supportsScrollTimeline =
      typeof CSS !== 'undefined' &&
      typeof CSS.supports === 'function' &&
      CSS.supports('(animation-timeline: scroll()) and (animation-range: 0% 100%)')

    if (!supportsScrollTimeline) {
      const header = document.querySelector('.site-header')
      const updateScroll = () => {
        const scrollable = document.documentElement.scrollHeight - window.innerHeight
        const pct = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0
        document.documentElement.style.setProperty('--scroll-fallback', String(pct))
        header?.classList.toggle('is-scrolled', window.scrollY > 36)
      }
      updateScroll()
      window.addEventListener('scroll', updateScroll, { passive: true })
      cleanups.push(() => window.removeEventListener('scroll', updateScroll))
    }

    return () => {
      for (const cleanup of cleanups) {
        cleanup()
      }
    }
  }, [])

  return <div className="scroll-progress print-hide" aria-hidden="true" />
}
