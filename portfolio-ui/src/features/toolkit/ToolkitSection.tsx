import { useMemo, useState } from 'react'
import { AnimatePresence, m } from 'motion/react'
import { ArrowUpRight } from 'lucide-react'
import { TechIcon } from '@/components/common/TechIcon'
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

export function ToolkitSection({
  toolkit,
  projects,
  experience,
  highlightedSkill,
  onSelectSkill,
}: ToolkitSectionProps) {
  const [activeNo, setActiveNo] = useState(toolkit.groups[0]?.no ?? '')
  const activeGroup = toolkit.groups.find((g) => g.no === activeNo) ?? toolkit.groups[0]
  const skillKey = highlightedSkill ? normalizeSkillKey(highlightedSkill) : null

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
            <h2
              id="toolkit-heading"
              className="font-display font-bold leading-[1.08] tracking-[-0.025em] text-foreground"
              style={{ fontSize: 'clamp(1.9rem, 1.45rem + 1.4vw, 2.75rem)' }}
            >
              {toolkit.title}
            </h2>
          </div>
          <p className="text-[15px] text-muted-foreground">{toolkit.subtitle}</p>
        </div>

        {/* Distinct, unmistakable 4-domain selector buttons above the skill grid */}
        <p className="mt-5 mb-2.5 font-mono text-xs font-medium uppercase tracking-[0.05em] text-muted-foreground">
          Choose a domain ({toolkit.groups.length})
        </p>
        <div
          className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4"
          role="tablist"
          aria-label="Skill domains"
        >
          {toolkit.groups.map((group) => {
            const selected = group.no === activeGroup?.no
            const Icon = resolveIcon(group.icon)
            return (
              <button
                key={group.no}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveNo(group.no)}
                className={cn(
                  'tactile-press relative flex items-center justify-between gap-3 rounded-md border-2 px-4 py-3.5 text-left',
                  selected
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-card/85 text-foreground hover:border-primary/60 hover:bg-accent/55'
                )}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={cn(
                      'inline-flex size-8 shrink-0 items-center justify-center rounded',
                      selected
                        ? 'bg-primary-foreground/20 text-primary-foreground'
                        : 'bg-accent text-primary'
                    )}
                  >
                    <Icon className="size-4" />
                  </span>
                  <span className="truncate font-display text-[15px] font-bold">{group.title}</span>
                </span>
                <span
                  className={cn(
                    'shrink-0 rounded px-2 py-0.5 font-mono text-xs font-semibold tabular-nums',
                    selected
                      ? 'bg-primary-foreground/20 text-primary-foreground'
                      : 'bg-muted text-muted-foreground'
                  )}
                >
                  {group.items.length}
                </span>
              </button>
            )
          })}
        </div>

        <div className="studio-frame mt-4 overflow-hidden rounded-md">
          {activeGroup && (
            <AnimatePresence mode="wait" initial={false}>
              <m.div
                key={activeGroup.no}
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="p-5 sm:p-6"
                role="tabpanel"
              >
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                  {activeGroup.items.map((item) => {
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
                          'tech-chip-pop flex items-center justify-between gap-2 rounded-md border px-3.5 py-2.5 text-left text-sm font-medium',
                          active
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-background/80 text-foreground hover:border-primary hover:bg-card'
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <TechIcon name={item} tinted={!active} className="size-4" />
                          <span className="truncate">{item}</span>
                        </span>
                        {count > 0 && (
                          <span
                            className={cn(
                              'shrink-0 font-mono text-xs tabular-nums',
                              active ? 'text-primary-foreground/85' : 'text-muted-foreground'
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

                {highlightedSkill && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-sm">
                    <span className="text-muted-foreground">
                      Filtered:{' '}
                      <strong className="font-semibold text-foreground">{highlightedSkill}</strong>
                    </span>
                    <a
                      href="#projects"
                      className="tactile-press inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                    >
                      View projects
                      <ArrowUpRight className="size-4" />
                    </a>
                  </div>
                )}
              </m.div>
            </AnimatePresence>
          )}
        </div>
      </div>
      <div className="section-seam" aria-hidden="true" />
    </section>
  )
}
