import { useEffect, useState } from 'react'

/**
 * Deterministic scroll-position spy picking the section spanning the upper reading line
 * (and pinning the final section when scrolled to the bottom of the page).
 */
export function useScrollSpy(sectionIds: string[]): string {
  const [activeId, setActiveId] = useState<string>(sectionIds[0] ?? '')

  useEffect(() => {
    if (typeof window === 'undefined' || sectionIds.length === 0) {
      return
    }

    let rafId = 0
    const computeActive = () => {
      rafId = 0
      const scrollBottom = window.scrollY + window.innerHeight
      const docHeight = document.documentElement.scrollHeight
      if (docHeight - scrollBottom <= 48) {
        setActiveId(sectionIds[sectionIds.length - 1] ?? '')
        return
      }

      const probeY = window.innerHeight * 0.34
      let current = sectionIds[0] ?? ''
      for (const id of sectionIds) {
        const el = document.getElementById(id)
        if (!el) continue
        const top = el.getBoundingClientRect().top
        if (top <= probeY) {
          current = id
        } else {
          break
        }
      }
      setActiveId(current)
    }

    const onScroll = () => {
      if (!rafId) {
        rafId = requestAnimationFrame(computeActive)
      }
    }

    computeActive()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })

    return () => {
      if (rafId) cancelAnimationFrame(rafId)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [sectionIds])

  return activeId
}
