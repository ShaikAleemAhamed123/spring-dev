import { useState } from 'react'
import { AnimatePresence, m } from 'motion/react'
import { Briefcase, ChevronDown, MapPin } from 'lucide-react'
import { CountUp } from '@/components/common/CountUp'
import { TechIcon } from '@/components/common/TechIcon'
import { GlassSpotlight } from '@/components/fx/GlassSpotlight'
import { normalizeSkillKey } from '@/lib/format'
import { cn } from 'cn'
import type { ExperienceContent } from '@/types/portfolio'

interface ExperienceSectionProps {
  experience: ExperienceContent
  highlightedSkill: string | null
  onSelectSkill: (skill: string) => void
}

export function ExperienceSection({
  experience,
  highlightedSkill,
  onSelectSkill,
}: ExperienceSectionProps) {
  const [selectedIdx, setSelectedIdx] = useState(0)
  const [showAll, setShowAll] = useState(false)
  const skillKey = highlightedSkill ? normalizeSkillKey(highlightedSkill) : null
  const activeItem = experience.items[selectedIdx] ?? experience.items[0]

  function renderRoleCard(item: ExperienceContent['items'][number], idx: number) {
    const matchesSkill =
      skillKey !== null && item.chips.some((chip) => normalizeSkillKey(chip) === skillKey)
    const scanLines = item.quickPoints ?? item.highlights.slice(0, 3)

    return (
      <GlassSpotlight
        id={`role-${idx}`}
        className={cn(
          'studio-frame rounded-lg p-6 sm:p-7',
          matchesSkill && 'ring-2 ring-primary/50'
        )}
      >
        <div className="relative z-10">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 pb-4">
          <div>
            <h3 className="font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              {item.role}
            </h3>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
              <span className="font-semibold text-foreground/90">{item.company}</span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3.5" />
                {item.location}
              </span>
            </p>
          </div>
          <span className="glass-pill inline-flex items-center gap-2 rounded-full border-primary/25 px-3 py-1 font-mono text-xs font-semibold text-accent-foreground">
            {item.period.includes('Present') && (
              <span className="relative flex size-2 shrink-0" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-signal-emerald opacity-65" />
                <span className="relative inline-flex size-2 rounded-full bg-signal-emerald" />
              </span>
            )}
            {item.period}
          </span>
        </div>

        {item.stats.length > 0 && (
          <dl className="liquid-inset mt-5 grid grid-cols-2 divide-y divide-border/55 rounded-md border sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            {item.stats.map((stat, statIdx) => (
              <m.div
                key={stat.label}
                initial={{ y: 8, scale: 0.96 }}
                animate={{ y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 360, damping: 24, delay: statIdx * 0.045 }}
                className="px-4 py-3"
              >
                <dd className="font-display text-2xl font-extrabold tracking-tight text-foreground tabular-nums">
                  <CountUp value={stat.value} prefix={stat.prefix} suffix={stat.suffix} />
                </dd>
                <dt className="mt-0.5 text-[13px] font-medium text-muted-foreground">
                  {stat.label}
                </dt>
              </m.div>
            ))}
          </dl>
        )}

        <ul className="mt-5 space-y-2.5">
          {scanLines.map((line) => (
            <li key={line} className="flex gap-2.5 text-[15px] leading-snug text-foreground/90">
              <span className="mt-2 size-1.5 shrink-0 bg-primary" aria-hidden="true" />
              <span>{line}</span>
            </li>
          ))}
        </ul>

        <details className="disclosure-smooth liquid-inset group mt-5 rounded border">
          <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
            <span>Full impact details ({item.highlights.length})</span>
            <ChevronDown className="size-4 transition-transform duration-200 group-open:rotate-180" />
          </summary>
          <ul className="space-y-2.5 border-t border-border px-4 py-3.5 text-[15px] leading-relaxed text-foreground/85">
            {item.highlights.map((bullet) => (
              <li key={bullet} className="flex gap-2.5">
                <span className="mt-2 size-1 shrink-0 bg-primary/70" aria-hidden="true" />
                <span>{bullet}</span>
              </li>
            ))}
          </ul>
        </details>

        <div className="mt-5 flex flex-wrap gap-2 border-t border-border pt-4">
          {item.chips.slice(0, 8).map((chip) => {
            const active = skillKey === normalizeSkillKey(chip)
            return (
              <button
                key={chip}
                type="button"
                onClick={() => onSelectSkill(chip)}
                className={cn(
                  'tech-chip-pop inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-[13px] font-medium',
                  active
                    ? 'border-primary bg-primary text-primary-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]'
                    : 'liquid-chip border text-foreground hover:border-primary'
                )}
              >
                <TechIcon name={chip} tinted={!active} className="size-3.5" />
                <span>{chip}</span>
              </button>
            )
          })}
          {item.chips.length > 8 && (
            <span className="self-center px-1.5 text-[13px] text-muted-foreground">
              +{item.chips.length - 8}
            </span>
          )}
        </div>
        </div>
      </GlassSpotlight>
    )
  }

  return (
    <section
      id="experience"
      aria-labelledby="experience-heading"
      className="bg-transparent"
    >
      <div className="page-wrap py-10 sm:py-12 lg:py-14">
        <div className="flex flex-col gap-3 border-b border-border pb-4 md:flex-row md:items-end md:justify-between">
          <div className="space-y-1">
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.06em] text-primary">
              {experience.eyebrow}
            </p>
            <h2
              id="experience-heading"
              className="font-display font-bold leading-[1.08] tracking-[-0.025em] text-foreground"
              style={{ fontSize: 'clamp(1.9rem, 1.45rem + 1.4vw, 2.75rem)' }}
            >
              {experience.title}
            </h2>
            <p className="text-[15px] text-muted-foreground">{experience.subtitle}</p>
          </div>

          <button
            type="button"
            onClick={() => setShowAll((prev) => !prev)}
            className="tactile-press glass-pill print-hide shrink-0 rounded-md px-3.5 py-2 text-sm font-medium text-foreground hover:border-primary"
          >
            {showAll ? 'Focus role' : `Show all (${experience.items.length})`}
          </button>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-12 lg:items-start">
          {/* Vertical role switcher rail */}
          <div
            className="relative space-y-2 border-l-2 border-border pl-4 lg:col-span-4 print-hide"
            role="tablist"
            aria-label="Career roles"
          >
            {experience.items.map((item, idx) => {
              const active = showAll || idx === selectedIdx
              const matchesSkill =
                skillKey !== null &&
                item.chips.some((chip) => normalizeSkillKey(chip) === skillKey)

              return (
                <button
                  key={`${item.company}-${item.role}`}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setShowAll(false)
                    setSelectedIdx(idx)
                  }}
                  className={cn(
                    'tactile-press relative block w-full rounded border p-4 text-left',
                    active
                      ? 'glass-pill border-primary/45'
                      : 'border-transparent hover:border-border/70 hover:bg-card/45',
                    matchesSkill && 'ring-1 ring-primary'
                  )}
                >
                  {!showAll && idx === selectedIdx ? (
                    <m.span
                      layoutId="experience-active-dot"
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      className="absolute top-5 -left-[23px] size-3 rounded-full border-2 border-primary bg-primary"
                      aria-hidden="true"
                    />
                  ) : (
                    <span
                      className={cn(
                        'absolute top-5 -left-[23px] size-3 rounded-full border-2 bg-background',
                        active ? 'border-primary bg-primary' : 'border-border'
                      )}
                      aria-hidden="true"
                    />
                  )}
                  <p className="font-mono text-xs font-semibold text-primary">{item.period}</p>
                  <p className="mt-1 font-display text-[17px] font-bold text-foreground">
                    {item.role}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
                    <Briefcase className="size-3.5" />
                    <span>{item.company}</span>
                  </p>
                </button>
              )
            })}
          </div>

          {/* Stable role panel slot — single keyed AnimatePresence mode="wait" prevents vertical jump/stutter */}
          <div className="min-h-[360px] lg:col-span-8">
            {showAll ? (
              <div className="space-y-5">
                {experience.items.map((item, idx) => (
                  <div key={`${item.company}-${item.role}-all`}>{renderRoleCard(item, idx)}</div>
                ))}
              </div>
            ) : (
              activeItem && (
                <AnimatePresence mode="wait" initial={false}>
                  <m.div
                    key={`${activeItem.company}-${activeItem.role}`}
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -10 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <article>{renderRoleCard(activeItem, selectedIdx)}</article>
                  </m.div>
                </AnimatePresence>
              )
            )}

            {/* Print-only sibling roles */}
            {!showAll &&
              experience.items
                .filter((_, idx) => idx !== selectedIdx)
                .map((item) => (
                  <article
                    key={`${item.company}-${item.role}-print`}
                    className="hidden studio-frame mt-5 rounded-md p-6 print:block"
                  >
                    <h3 className="font-display text-lg font-bold">{item.role}</h3>
                    <p className="text-xs text-muted-foreground">
                      {item.company} · {item.period} · {item.location}
                    </p>
                    <ul className="mt-3 space-y-1.5 text-xs">
                      {item.highlights.map((bullet) => (
                        <li key={bullet}>• {bullet}</li>
                      ))}
                    </ul>
                  </article>
                ))}
          </div>
        </div>
      </div>
      <div className="section-seam" aria-hidden="true" />
    </section>
  )
}
