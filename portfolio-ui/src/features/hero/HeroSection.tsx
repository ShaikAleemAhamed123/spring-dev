import { m } from 'motion/react'
import { MagneticButton } from '@/components/fx/MagneticButton'
import { Button } from '@/components/ui/button'
import { externalLinkProps } from '@/lib/format'
import { resolveIcon } from '@/lib/iconRegistry'
import type { HeroContent, SiteContent } from '@/types/portfolio'

interface HeroSectionProps {
  hero: HeroContent
  site: SiteContent
}

export function HeroSection({ hero, site }: HeroSectionProps) {
  return (
    <section
      id="hero"
      aria-labelledby="hero-title"
      className="relative flex min-h-[78svh] items-center bg-transparent"
    >
      <div className="page-wrap relative z-10 py-14 sm:py-18 lg:py-20">
        <div className="max-w-4xl space-y-6">
          <m.p
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="glass-pill inline-flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-lg border border-border/80 px-3.5 py-1.5 font-mono text-[13px] font-medium text-foreground/85 sm:rounded-full sm:px-4"
          >
            <span className="inline-flex items-center gap-2 whitespace-nowrap">
              <span className="size-2 shrink-0 rounded-full bg-signal-emerald" aria-hidden="true" />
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
            {hero.headlineLead}{' '}
            <span className="text-primary">{hero.headlineAccent}</span>{' '}
            {hero.headlineTail}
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
                  className="tactile-press h-12 gap-2 rounded-md px-6 text-[15px] font-semibold"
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
      </div>
    </section>
  )
}
