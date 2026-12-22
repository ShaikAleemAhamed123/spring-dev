import { useMemo } from 'react'
import { AnimatePresence, m } from 'motion/react'
import { ArrowUpRight, X } from 'lucide-react'
import { TechIcon } from '@/components/common/TechIcon'
import { GlassSpotlight } from '@/components/fx/GlassSpotlight'
import { normalizeSkillKey } from '@/lib/format'
import { resolveIcon } from '@/lib/iconRegistry'
import { cn } from 'cn'
import type { ExperienceContent, ProjectsContent, ToolkitContent } from '@/types/portfolio'

interface ToolkitSectionProps {
  toolkit: ToolkitContent
  projects: ProjectsContent
  experience: ExperienceContent
  highlightedSkill: string | null
  onSelectSkill: (skill: string) => void
}

const TONE_ACCENT: Record<string, string> = {
  cyan: 'bg-signal-soft text-signal-primary',
  emerald: 'bg-emerald-soft text-signal-emerald',
  amber: 'bg-amber-soft text-signal-amber',
}

export function ToolkitSection({
  toolkit,
  projects,
  experience,
  highlightedSkill,
  onSelectSkill,
}: ToolkitSectionProps) {
  const skillKey = highlightedSkill ? normalizeSkillKey(highlightedSkill) : null
  const totalSkills = useMemo(
    () => toolkit.groups.reduce((sum, group) => sum + group.items.length, 0),
    [toolkit.groups]
  )

  const usageCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const p of projects.items) {
      if (!p.visible) continue
      for (const tag of p.tags) {
        const key = normalizeSkillKey(tag)
        counts.set(key, (counts.get(key) ?? 0) + 1)
      }
    }
    for (const role of experience.items) {
      for (const chip of role.chips) {
        const key = normalizeSkillKey(chip)
        counts.set(key, (counts.get(key) ?? 0) + 1)
      }
    }
    return counts
  }, [experience.items, projects.items])

  return (
    <section id="toolkit" aria-labelledby="toolkit-heading" className="bg-transparent">
      <div className="page-wrap py-10 sm:py-12 lg:py-14">
        <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
          <div className="space-y-1">
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.06em] text-primary">
              {toolkit.eyebrow}
            </p>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2
                id="toolkit-heading"
                className="font-display font-bold leading-[1.08] tracking-[-0.025em] text-foreground"
                style={{ fontSize: 'clamp(1.9rem, 1.45rem + 1.4vw, 2.75rem)' }}
              >
                {toolkit.title}
              </h2>
              <span className="font-mono text-xs font-medium text-muted-foreground tabular-nums">
                {totalSkills} tools · {toolkit.groups.length} domains
              </span>
            </div>
          </div>
          <p className="text-[15px] text-muted-foreground">{toolkit.subtitle}</p>
        </div>

        {/* All 4 domains visible at once — balanced 2×2 liquid-glass matrix */}
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          {toolkit.groups.map((group, groupIdx) => {
            const Icon = resolveIcon(group.icon)
            const badgeTone = TONE_ACCENT[group.tone] ?? TONE_ACCENT.cyan
            return (
              <m.article
                key={group.no}
                aria-labelledby={`toolkit-group-${group.no}`}
                initial={{ y: 16, scale: 0.985 }}
                whileInView={{ y: 0, scale: 1 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{ type: 'spring', stiffness: 280, damping: 26, delay: groupIdx * 0.06 }}
              >
                <GlassSpotlight className="studio-frame flex h-full flex-col rounded-lg p-5 sm:p-6">
                  <div className="relative z-10 mb-4 flex items-center justify-between gap-3 border-b border-border/55 pb-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={cn(
                          'inline-flex size-8 shrink-0 items-center justify-center rounded-md shadow-[inset_0_1px_0_rgba(255,255,255,0.4)]',
                          badgeTone
                        )}
                      >
                        <Icon className="size-4" />
                      </span>
                      <div className="flex min-w-0 items-baseline gap-2">
                        <span className="font-mono text-xs font-semibold text-muted-foreground tabular-nums">
                          {group.no}
                        </span>
                        <h3
                          id={`toolkit-group-${group.no}`}
                          className="truncate font-display text-[17px] font-bold tracking-[-0.015em] text-foreground"
                        >
                          {group.title}
                        </h3>
                      </div>
                    </div>
                    <span className="liquid-chip shrink-0 rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold text-muted-foreground tabular-nums">
                      {group.items.length}
                    </span>
                  </div>

                  <div className="skill-cloud relative z-10">
                    {group.items.map((item) => {
                      const key = normalizeSkillKey(item)
                      const active = skillKey === key
                      const count = usageCounts.get(key) ?? 0
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => onSelectSkill(item)}
                          aria-pressed={active}
                          className={cn(
                            'tech-chip-pop shimmer-btn inline-flex items-center gap-2 rounded-md border px-3 py-2 text-left text-[13.5px] font-medium leading-none',
                            active
                              ? 'border-primary bg-primary text-primary-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.34),0_8px_20px_-8px_color-mix(in_srgb,var(--primary)_65%,transparent)]'
                              : 'liquid-chip border text-foreground hover:border-primary'
                          )}
                        >
                          <TechIcon name={item} tinted={!active} className="size-4 shrink-0" />
                          <span>{item}</span>
                          {count > 0 && (
                            <span
                              className={cn(
                                'rounded px-1.5 py-0.5 font-mono text-[11px] leading-none tabular-nums',
                                active
                                  ? 'bg-primary-foreground/20 text-primary-foreground'
                                  : 'bg-muted/70 text-muted-foreground'
                              )}
                            >
                              <span aria-hidden="true">{count}</span>
                              <span className="sr-only"> ({count} entries)</span>
                            </span>
                          )}
                        </button>
                      )
                    })}
                  </div>
                </GlassSpotlight>
              </m.article>
            )
          })}
        </div>

        <AnimatePresence initial={false}>
          {highlightedSkill && (
            <m.div
              key="active-skill-bar"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ type: 'spring', stiffness: 380, damping: 28 }}
              className="glass-surface mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg px-4 py-3 text-sm"
            >
              <span className="text-muted-foreground">
                Filtering Work by{' '}
                <strong className="font-semibold text-foreground">{highlightedSkill}</strong>
              </span>
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => onSelectSkill(highlightedSkill)}
                  className="tactile-press inline-flex items-center gap-1 font-medium text-muted-foreground hover:text-foreground"
                >
                  <X className="size-3.5" />
                  Clear
                </button>
                <a
                  href="#projects"
                  className="tactile-press inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                >
                  View Work
                  <ArrowUpRight className="size-4" />
                </a>
              </div>
            </m.div>
          )}
        </AnimatePresence>
      </div>
      <div className="section-seam" aria-hidden="true" />
    </section>
  )
}
