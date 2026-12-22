import { useEffect, useMemo, useRef, useState } from 'react'
import { m, useScroll, useTransform } from 'motion/react'
import { MagneticButton } from '@/components/fx/MagneticButton'
import { Button } from '@/components/ui/button'
import { useReducedMotion } from '@/hooks/useReducedMotion'
import { externalLinkProps } from '@/lib/format'
import { resolveIcon } from '@/lib/iconRegistry'
import type { HeroContent, SiteContent } from '@/types/portfolio'

interface HeroSectionProps {
  hero: HeroContent
  site: SiteContent
}

interface TypeState {
  index: number
  count: number
  deleting: boolean
}

export function HeroSection({ hero, site }: HeroSectionProps) {
  const sectionRef = useRef<HTMLElement | null>(null)
  const reducedMotion = useReducedMotion()
  const phrases = useMemo(
    () => (hero.headlineCycle && hero.headlineCycle.length > 0 ? hero.headlineCycle : [hero.headlineAccent]),
    [hero.headlineAccent, hero.headlineCycle]
  )
  const [typeState, setTypeState] = useState<TypeState>({
    index: 0,
    count: phrases[0]?.length ?? 0,
    deleting: false,
  })

  useEffect(() => {
    if (reducedMotion || phrases.length === 0) {
      return
    }
    const currentPhrase = phrases[typeState.index % phrases.length] ?? ''
    let delay = typeState.deleting ? 28 : 54

    if (!typeState.deleting && typeState.count >= currentPhrase.length) {
      // Pause on completed phrase so visitors read it comfortably
      delay = 1550
    } else if (typeState.deleting && typeState.count === 0) {
      delay = 240
    }

    const timeout = window.setTimeout(() => {
      setTypeState((prev) => {
        const phrase = phrases[prev.index % phrases.length] ?? ''
        if (!prev.deleting) {
          if (prev.count < phrase.length) {
            return { ...prev, count: prev.count + 1 }
          }
          return { ...prev, deleting: true }
        }
        if (prev.count > 0) {
          return { ...prev, count: prev.count - 1 }
        }
        return { index: (prev.index + 1) % phrases.length, count: 0, deleting: false }
      })
    }, delay)

    return () => window.clearTimeout(timeout)
  }, [phrases, reducedMotion, typeState])

  const activePhrase = reducedMotion
    ? hero.headlineAccent
    : phrases[typeState.index % phrases.length] ?? hero.headlineAccent
  const shownPhrase = reducedMotion ? activePhrase : activePhrase.slice(0, typeState.count)
  const phraseDone = reducedMotion || (!typeState.deleting && typeState.count >= activePhrase.length)

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end start'],
  })
  const parallaxY = useTransform(scrollYProgress, [0, 1], [0, -54])
  const parallaxOpacity = useTransform(scrollYProgress, [0, 0.85], [1, 0.72])

  return (
    <section
      ref={sectionRef}
      id="hero"
      aria-labelledby="hero-title"
      className="relative flex min-h-[78svh] items-center bg-transparent"
    >
      <m.div
        style={{ y: parallaxY, opacity: parallaxOpacity }}
        className="page-wrap relative z-10 py-14 sm:py-18 lg:py-20"
      >
        <div className="max-w-4xl space-y-6">
          <m.p
            initial={{ y: 8 }}
            animate={{ y: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            className="glass-pill inline-flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-lg px-3.5 py-1.5 font-mono text-[13px] font-medium text-foreground/90 sm:rounded-full sm:px-4"
          >
            <span className="inline-flex items-center gap-2 whitespace-nowrap">
              <span className="relative flex size-2 shrink-0" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-signal-emerald opacity-65" />
                <span className="relative inline-flex size-2 rounded-full bg-signal-emerald" />
              </span>
              <span>{hero.eyebrow}</span>
            </span>
            <span className="hidden text-muted-foreground sm:inline" aria-hidden="true">·</span>
            <span className="whitespace-nowrap text-primary">{site.availability}</span>
          </m.p>

          <m.h1
            id="hero-title"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 280, damping: 28, delay: 0.04 }}
            className="font-display font-extrabold leading-[1.03] tracking-[-0.03em] text-foreground"
            style={{ fontSize: 'clamp(2.75rem, 1.8rem + 3.4vw, 5.25rem)' }}
          >
            {site.name}
          </m.h1>

          <m.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 280, damping: 28, delay: 0.1 }}
            className="max-w-[34ch] font-display font-semibold leading-[1.24] tracking-[-0.015em] text-foreground/85"
            style={{ fontSize: 'clamp(1.35rem, 1.05rem + 1vw, 2rem)' }}
          >
            <span className="sr-only">
              {hero.headlineLead} {hero.headlineAccent} {hero.headlineTail}
            </span>
            {/* Line 1: fixed-height cycling phrase so line 2 never wiggles or shifts */}
            <span className="block min-h-[1.35em] print:hidden" aria-hidden="true">
              <span className="relative inline-block whitespace-nowrap text-primary">
                <span>{shownPhrase}</span>
                {phraseDone && (
                  <svg
                    key={typeState.index}
                    viewBox="0 0 180 14"
                    fill="none"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                    className="marker-underline pointer-events-none absolute -bottom-1.5 left-0 h-2.5 w-full overflow-visible"
                  >
                    <path
                      d="M3 10.5 C 44 4, 118 2.5, 177 8.5"
                      stroke="currentColor"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      pathLength="100"
                    />
                  </svg>
                )}
              </span>
              {!reducedMotion && (
                <span
                  className={
                    phraseDone
                      ? 'typewriter-caret typewriter-caret--idle print-hide'
                      : 'typewriter-caret print-hide'
                  }
                  aria-hidden="true"
                />
              )}
            </span>
            <span className="hidden print:inline" aria-hidden="true">
              {hero.headlineLead}{' '}
              <span className="text-primary">{hero.headlineAccent}</span>{' '}
            </span>
            <span className="block text-foreground/85 print:inline" aria-hidden="true">
              {hero.headlineTail}
            </span>
          </m.p>

          <m.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-[56ch] text-lg leading-relaxed text-muted-foreground"
          >
            {hero.statement}
          </m.p>

          <m.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-wrap items-center gap-3 pt-2 print-hide"
          >
            {hero.actions.map((action) => {
              const Icon = resolveIcon(action.icon)
              const isPrimary = action.variant === 'primary'
              const btn = (
                <Button
                  key={action.label}
                  variant={isPrimary ? 'default' : action.variant === 'outline' ? 'outline' : 'ghost'}
                  size="lg"
                  className={
                    action.variant === 'outline'
                      ? 'tactile-press glass-pill h-12 gap-2 rounded-md px-6 text-[15px] font-semibold hover:border-primary/50 hover:text-primary'
                      : isPrimary
                        ? 'tactile-press shimmer-btn h-12 gap-2 rounded-md px-6 text-[15px] font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.34),0_12px_28px_-12px_color-mix(in_srgb,var(--primary)_68%,transparent)]'
                        : 'tactile-press h-12 gap-2 rounded-md px-6 text-[15px] font-semibold'
                  }
                  asChild
                >
                  <a href={action.href} {...externalLinkProps(action.external)}>
                    <span>{action.label}</span>
                    <Icon className="size-4" />
                  </a>
                </Button>
              )
              return isPrimary ? (
                <MagneticButton key={action.label}>{btn}</MagneticButton>
              ) : (
                btn
              )
            })}
          </m.div>

          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4, delay: 0.24 }}
            className="flex flex-wrap items-center gap-6 pt-4 text-[15px] font-medium text-muted-foreground"
          >
            {site.socials.map((social) => {
              const Icon = resolveIcon(social.icon)
              return (
                <a
                  key={social.label}
                  href={social.href}
                  {...externalLinkProps(social.external)}
                  className="tactile-press inline-flex items-center gap-2 hover:text-primary"
                >
                  <Icon className="size-4" />
                  <span>{social.label}</span>
                </a>
              )
            })}
          </m.div>
        </div>
      </m.div>
    </section>
  )
}
