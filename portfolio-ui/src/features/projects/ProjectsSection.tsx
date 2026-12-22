import { useMemo, useRef, useState } from 'react'
import { AnimatePresence, m } from 'motion/react'
import { ArrowUpRight, ExternalLink, Search, Star, X } from 'lucide-react'
import { ArchitectureDiagram } from '@/components/common/ArchitectureDiagram'
import { TechIcon } from '@/components/common/TechIcon'
import { GlassSpotlight } from '@/components/fx/GlassSpotlight'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ProjectDossierDialog } from '@/features/projects/ProjectDossierDialog'
import { externalLinkProps, normalizeSkillKey } from '@/lib/format'
import { recordPortfolioEvent } from '@/lib/telemetry'
import { cn } from 'cn'
import type { GitHubRepoStats, ProjectItem, ProjectsContent } from '@/types/portfolio'

interface ProjectsSectionProps {
  projects: ProjectsContent
  statsByRepo: Record<string, GitHubRepoStats>
  activeSkillFilter: string | null
  onClearSkillFilter: () => void
  onSelectSkillFilter: (skill: string) => void
  selectedSlug: string | null
  onSelectSlug: (slug: string | null) => void
}

export function ProjectsSection({
  projects,
  statsByRepo,
  activeSkillFilter,
  onClearSkillFilter,
  onSelectSkillFilter,
  selectedSlug,
  onSelectSlug,
}: ProjectsSectionProps) {
  const [category, setCategory] = useState(projects.categories[0]?.id ?? 'all')
  const [search, setSearch] = useState('')
  const [focusedSlug, setFocusedSlug] = useState<string | null>(null)
  const [stageView, setStageView] = useState<'overview' | 'architecture'>('overview')
  const lastIdxRef = useRef(0)
  const [direction, setDirection] = useState<1 | -1>(1)

  const visibleItems = useMemo(
    () => projects.items.filter((item) => item.visible),
    [projects.items]
  )

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    const skillKey = activeSkillFilter ? normalizeSkillKey(activeSkillFilter) : null

    return visibleItems.filter((item) => {
      if (category !== 'all' && item.category !== category) {
        return false
      }
      if (skillKey && !item.tags.some((tag) => normalizeSkillKey(tag) === skillKey)) {
        return false
      }
      if (!query) {
        return true
      }
      return (
        item.name.toLowerCase().includes(query) ||
        item.summary.toLowerCase().includes(query) ||
        item.role.toLowerCase().includes(query) ||
        item.tags.some((tag) => tag.toLowerCase().includes(query))
      )
    })
  }, [activeSkillFilter, category, search, visibleItems])

  const previewProject = useMemo(
    () => filtered.find((item) => item.slug === focusedSlug) ?? filtered[0] ?? null,
    [filtered, focusedSlug]
  )

  const activeDialogProject = useMemo(
    () => visibleItems.find((item) => item.slug === selectedSlug) ?? null,
    [selectedSlug, visibleItems]
  )

  function selectPreview(slug: string, idx: number) {
    setDirection(idx >= lastIdxRef.current ? 1 : -1)
    lastIdxRef.current = idx
    setFocusedSlug(slug)
  }

  function openProject(project: ProjectItem) {
    onSelectSlug(project.slug)
    recordPortfolioEvent('project_dossier_open', { slug: project.slug })
  }

  function stepProject(delta: number) {
    if (!activeDialogProject || visibleItems.length <= 1) {
      return
    }
    const idx = visibleItems.findIndex((item) => item.slug === activeDialogProject.slug)
    const next = visibleItems[(idx + delta + visibleItems.length) % visibleItems.length]
    if (next) {
      onSelectSlug(next.slug)
    }
  }

  const previewStats = previewProject?.githubRepo
    ? statsByRepo[previewProject.githubRepo]
    : undefined

  return (
    <section id="projects" aria-labelledby="projects-heading" className="bg-transparent">
      <div className="page-wrap py-10 sm:py-12 lg:py-14">
        <div className="flex flex-col gap-3 border-b border-border pb-4 md:flex-row md:items-end md:justify-between">
          <div className="space-y-1">
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.06em] text-primary">
              {projects.eyebrow}
            </p>
            <h2
              id="projects-heading"
              className="font-display font-bold leading-[1.08] tracking-[-0.025em] text-foreground"
              style={{ fontSize: 'clamp(1.9rem, 1.45rem + 1.4vw, 2.75rem)' }}
            >
              {projects.title}
            </h2>
            <p className="text-[15px] text-muted-foreground">{projects.subtitle}</p>
          </div>

          <div className="relative print-hide">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={projects.searchPlaceholder}
              aria-label={projects.searchPlaceholder}
              className="glass-pill h-10 w-full rounded-md pr-3 pl-9 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-primary sm:w-64"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 py-4 print-hide">
          <div className="tab-scroller gap-2 py-0.5" role="tablist" aria-label="Project categories">
            {projects.categories.map((cat) => {
              const selected = cat.id === category
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setCategory(cat.id)}
                  className={cn(
                    'tactile-press relative shrink-0 snap-start rounded-md px-4 py-2 text-sm font-medium',
                    selected
                      ? 'text-primary-foreground'
                      : 'glass-pill text-muted-foreground hover:border-foreground/30 hover:text-foreground'
                  )}
                >
                  {selected && (
                    <m.span
                      layoutId="projects-cat-pill"
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      className="absolute inset-0 rounded-md bg-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">{cat.label}</span>
                </button>
              )
            })}
          </div>

          {activeSkillFilter && (
            <button
              type="button"
              onClick={onClearSkillFilter}
              className="tactile-press inline-flex shrink-0 items-center gap-1.5 rounded-md bg-foreground px-3 py-1.5 text-sm font-medium text-background hover:bg-primary hover:text-primary-foreground"
            >
              <TechIcon name={activeSkillFilter} tinted={false} />
              <span>{activeSkillFilter}</span>
              <X className="size-3.5" />
            </button>
          )}
        </div>

        {filtered.length === 0 ? (
          <p className="rounded-md border border-dashed border-border bg-card py-12 text-center text-[15px] text-muted-foreground">
            {projects.emptyState}
          </p>
        ) : (
          <div className="studio-frame grid overflow-hidden rounded-md lg:grid-cols-12">
            {/* Hairline selector rail */}
            <div className="divide-y divide-border lg:col-span-5 lg:border-r" role="list" aria-label="Project list">
              {filtered.map((project, idx) => {
                const isSelected = previewProject?.slug === project.slug
                const leadMetric = project.metrics[0]
                return (
                  <div
                    key={project.slug}
                    role="listitem"
                    className={cn(
                      'relative transition-colors',
                      isSelected ? 'bg-accent/70' : 'hover:bg-subtle/60'
                    )}
                  >
                    {isSelected && (
                      <m.span
                        layoutId="projects-active-rail"
                        transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                        className="absolute inset-y-0 left-0 w-1 bg-primary"
                        aria-hidden="true"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        selectPreview(project.slug, idx)
                        if (window.innerWidth < 1024) {
                          openProject(project)
                        }
                      }}
                      aria-current={isSelected ? 'true' : undefined}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-muted-foreground">
                          <span className={isSelected ? 'font-semibold text-primary' : undefined}>
                            {project.index}
                          </span>
                          <span>{project.year}</span>
                          {project.placement && (
                            <Badge className="rounded-sm border border-signal-amber/25 bg-amber-soft px-2 py-0 text-xs font-semibold text-signal-amber">
                              {project.placement}
                            </Badge>
                          )}
                        </div>
                        <h3 className="font-display text-lg font-bold tracking-[-0.015em] text-foreground">
                          {project.name}
                        </h3>
                        <div className="flex flex-wrap items-center gap-2.5">
                          {leadMetric && (
                            <span className="text-[13px] font-medium text-signal-emerald">
                              {leadMetric.value} · {leadMetric.label}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                            {project.tags.slice(0, 3).map((tag) => (
                              <TechIcon key={tag} name={tag} className="size-4" />
                            ))}
                          </span>
                        </div>
                      </div>
                      <ArrowUpRight
                        className={cn(
                          'size-5 shrink-0 transition-transform duration-150',
                          isSelected
                            ? 'translate-x-0.5 -translate-y-0.5 text-primary'
                            : 'text-muted-foreground/55'
                        )}
                      />
                    </button>
                  </div>
                )
              })}
            </div>

            {/* Clean flat preview stage — aurora-tinted glass with sliding view pill */}
            {previewProject && (
              <GlassSpotlight className="hidden bg-card/18 lg:col-span-7 lg:flex lg:flex-col">
                <div className="liquid-inset relative z-10 flex flex-wrap items-center justify-between gap-3 border-b px-6 py-3.5">
                  <span className="font-mono text-xs font-semibold text-primary">
                    Case {previewProject.index}
                    <span className="font-normal text-muted-foreground">
                      {' '}· {previewProject.role}
                    </span>
                  </span>
                  <div className="liquid-chip inline-flex rounded-md border p-0.5">
                    {(['overview', 'architecture'] as const).map((view) => {
                      const active = stageView === view
                      return (
                        <button
                          key={view}
                          type="button"
                          onClick={() => setStageView(view)}
                          className={cn(
                            'tactile-press relative rounded px-3 py-1 text-xs font-semibold capitalize',
                            active ? 'text-background' : 'text-muted-foreground hover:text-foreground'
                          )}
                        >
                          {active && (
                            <m.span
                              layoutId="stage-view-pill"
                              transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                              className="absolute inset-0 rounded bg-foreground"
                              aria-hidden="true"
                            />
                          )}
                          <span className="relative z-10">{view}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <AnimatePresence mode="wait" initial={false}>
                  <m.article
                    key={previewProject.slug}
                    initial={{ opacity: 0, x: direction * 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: direction * -16 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    className="relative z-10 flex flex-1 flex-col gap-5 p-6"
                  >
                    <div>
                      <h3 className="font-display text-2xl font-bold tracking-[-0.02em] text-foreground">
                        {previewProject.name}
                      </h3>
                      <p className="mt-1.5 max-w-[66ch] text-[15px] leading-relaxed text-muted-foreground">
                        {previewProject.summary}
                      </p>
                    </div>

                    {stageView === 'overview' ? (
                      <>
                        {previewProject.metrics.length > 0 && (
                          <div className="liquid-inset grid divide-y divide-border/70 rounded border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                            {previewProject.metrics.map((metric) => (
                              <div key={metric.label} className="px-4 py-3">
                                <p className="font-display text-xl font-bold tracking-tight text-foreground tabular-nums">
                                  {metric.value}
                                </p>
                                <p className="text-[13px] text-muted-foreground">{metric.label}</p>
                              </div>
                            ))}
                          </div>
                        )}

                        <ArchitectureDiagram
                          data={previewProject.diagram}
                          ariaLabel={`${previewProject.name} architecture schematic`}
                          compact
                        />
                      </>
                    ) : (
                      <div className="space-y-4">
                        <ArchitectureDiagram
                          data={previewProject.diagram}
                          ariaLabel={`${previewProject.name} architecture schematic`}
                        />
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div className="space-y-1 border-l-2 border-border pl-3.5">
                            <p className="font-mono text-xs font-semibold uppercase tracking-[0.04em] text-muted-foreground">
                              Problem
                            </p>
                            <p className="text-[15px] leading-relaxed text-foreground/90">
                              {previewProject.problem}
                            </p>
                          </div>
                          <div className="space-y-1 border-l-2 border-primary pl-3.5">
                            <p className="font-mono text-xs font-semibold uppercase tracking-[0.04em] text-primary">
                              Solution
                            </p>
                            <p className="text-[15px] leading-relaxed text-foreground/90">
                              {previewProject.solution}
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2">
                      {previewProject.tags.slice(0, 6).map((tag) => {
                        const isFiltered =
                          activeSkillFilter !== null &&
                          normalizeSkillKey(activeSkillFilter) === normalizeSkillKey(tag)
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => onSelectSkillFilter(tag)}
                            className={cn(
                              'tech-chip-pop inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-[13px] font-medium',
                              isFiltered
                                ? 'border-primary bg-primary text-primary-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]'
                                : 'liquid-chip border text-foreground hover:border-primary'
                            )}
                          >
                            <TechIcon name={tag} tinted={!isFiltered} className="size-3.5" />
                            <span>{tag}</span>
                          </button>
                        )
                      })}
                      {previewProject.tags.length > 6 && (
                        <span className="self-center px-1 text-[13px] text-muted-foreground">
                          +{previewProject.tags.length - 6}
                        </span>
                      )}
                    </div>

                    <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <Button
                          type="button"
                          onClick={() => openProject(previewProject)}
                          className="tactile-press shimmer-btn gap-1.5 rounded-md text-sm font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]"
                        >
                          <span>Full case study</span>
                          <ArrowUpRight className="size-4" />
                        </Button>
                        {previewProject.links.length > 0 ? (
                          previewProject.links.slice(0, 2).map((link) => (
                            <Button
                              key={link.href}
                              variant="outline"
                              className="tactile-press rounded-md text-sm"
                              asChild
                            >
                              <a href={link.href} {...externalLinkProps(link.external)}>
                                <span>{link.label}</span>
                                <ExternalLink className="size-3.5" />
                              </a>
                            </Button>
                          ))
                        ) : (
                          <span className="rounded-md border border-border bg-muted/60 px-3 py-1.5 text-[13px] font-medium text-muted-foreground">
                            {projects.noPublicLinkLabel}
                          </span>
                        )}
                      </div>

                      {previewStats && (previewStats.stars > 0 || previewStats.language) && (
                        <span className="inline-flex items-center gap-1.5 font-mono text-[13px] text-muted-foreground tabular-nums">
                          {previewStats.stars > 0 && (
                            <>
                              <Star className="size-3.5 text-signal-amber" />
                              <span>{previewStats.stars}</span>
                            </>
                          )}
                          {previewStats.stars > 0 && previewStats.language ? ' · ' : ''}
                          {previewStats.language ?? ''}
                        </span>
                      )}
                    </div>
                  </m.article>
                </AnimatePresence>
              </GlassSpotlight>
            )}
          </div>
        )}
      </div>

      <ProjectDossierDialog
        project={activeDialogProject}
        repoStats={
          activeDialogProject?.githubRepo ? statsByRepo[activeDialogProject.githubRepo] : undefined
        }
        noPublicLinkLabel={projects.noPublicLinkLabel}
        onClose={() => onSelectSlug(null)}
        onPrev={() => stepProject(-1)}
        onNext={() => stepProject(1)}
        hasMultiple={visibleItems.length > 1}
      />
      <div className="section-seam" aria-hidden="true" />
    </section>
  )
}
