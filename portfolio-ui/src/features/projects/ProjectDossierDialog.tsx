import { useEffect } from 'react'
import { ArrowLeft, ArrowRight, ExternalLink, Star } from 'lucide-react'
import { ArchitectureDiagram } from '@/components/common/ArchitectureDiagram'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Separator } from '@/components/ui/separator'
import { externalLinkProps, formatRelativeYear } from '@/lib/format'
import type { GitHubRepoStats, ProjectItem } from '@/types/portfolio'

interface ProjectDossierDialogProps {
  project: ProjectItem | null
  repoStats?: GitHubRepoStats
  noPublicLinkLabel: string
  onClose: () => void
  onPrev: () => void
  onNext: () => void
  hasMultiple: boolean
}

export function ProjectDossierDialog({
  project,
  repoStats,
  noPublicLinkLabel,
  onClose,
  onPrev,
  onNext,
  hasMultiple,
}: ProjectDossierDialogProps) {
  useEffect(() => {
    if (!project || !hasMultiple) {
      return
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft') {
        onPrev()
      } else if (event.key === 'ArrowRight') {
        onNext()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [hasMultiple, onNext, onPrev, project])

  return (
    <Dialog
      open={project !== null}
      onOpenChange={(open) => {
        if (!open) {
          onClose()
        }
      }}
    >
      <DialogContent className="liquid-modal max-h-[90vh] max-w-3xl gap-5 overflow-y-auto rounded-[22px] p-6 sm:p-8">
        {project && (
          <>
            <DialogHeader className="pr-8">
              <div className="mb-1 flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted-foreground">
                <span className="font-semibold text-primary">Case {project.index}</span>
                <span>·</span>
                <span>{project.role}</span>
                {project.placement && (
                  <Badge className="rounded-md bg-amber-soft text-signal-amber border border-signal-amber/20 font-medium text-[10px]">
                    {project.placement}
                  </Badge>
                )}
                <span>· {project.year}</span>
              </div>
              <DialogTitle className="font-display text-2xl font-bold tracking-tight sm:text-[1.75rem]">
                {project.name}
              </DialogTitle>
              <DialogDescription className="text-sm leading-relaxed">
                {project.summary}
              </DialogDescription>
            </DialogHeader>

            <ArchitectureDiagram
              data={project.diagram}
              ariaLabel={`${project.name} architecture schematic`}
            />

            {project.metrics.length > 0 && (
              <div className="grid gap-3 rounded-lg border border-border bg-subtle/40 p-4 sm:grid-cols-3">
                {project.metrics.map((metric) => (
                  <div key={metric.label}>
                    <p className="font-display text-lg font-bold text-foreground tabular-nums">
                      {metric.value}
                    </p>
                    <p className="text-xs text-muted-foreground">{metric.label}</p>
                  </div>
                ))}
              </div>
            )}

            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-1">
                <p className="font-mono text-[11px] font-medium uppercase tracking-[0.05em] text-muted-foreground">
                  Problem
                </p>
                <p className="text-sm leading-relaxed text-foreground/90">{project.problem}</p>
              </div>
              <div className="space-y-1">
                <p className="font-mono text-[11px] font-medium uppercase tracking-[0.05em] text-primary">
                  Solution
                </p>
                <p className="text-sm leading-relaxed text-foreground/90">{project.solution}</p>
              </div>
            </div>

            <div className="grid gap-4 rounded-lg border border-border bg-card p-4 sm:grid-cols-2">
              <div className="space-y-2">
                <p className="font-mono text-[11px] font-medium uppercase tracking-[0.05em] text-foreground">
                  Key highlights
                </p>
                <ul className="space-y-1.5 text-[13px] leading-relaxed text-foreground/90">
                  {project.highlights.map((item) => (
                    <li key={item} className="flex gap-2">
                      <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              {project.tradeoffs.length > 0 && (
                <div className="space-y-2">
                  <p className="font-mono text-[11px] font-medium uppercase tracking-[0.05em] text-muted-foreground">
                    Trade-offs
                  </p>
                  <ul className="space-y-1.5 text-[13px] leading-relaxed text-muted-foreground">
                    {project.tradeoffs.map((item) => (
                      <li key={item} className="flex gap-2">
                        <span
                          className="mt-2 size-1.5 shrink-0 rounded-full bg-muted-foreground/60"
                          aria-hidden="true"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <dl className="grid gap-3 border-t border-border pt-4 sm:grid-cols-3">
              {project.facts.map((fact) => (
                <div key={fact.label}>
                  <dt className="font-mono text-[10px] uppercase tracking-[0.05em] text-muted-foreground">
                    {fact.label}
                  </dt>
                  <dd className="mt-0.5 text-xs font-medium text-foreground">{fact.value}</dd>
                </div>
              ))}
            </dl>

            <div className="flex flex-wrap gap-1.5">
              {project.tags.map((tag) => (
                <Badge key={tag} variant="secondary" className="rounded-md font-mono text-[10px]">
                  {tag}
                </Badge>
              ))}
            </div>

            <Separator />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {project.links.length > 0 ? (
                  project.links.map((link) => (
                    <Button key={link.href} variant="outline" size="sm" className="rounded-lg" asChild>
                      <a href={link.href} {...externalLinkProps(link.external)}>
                        <span>{link.label}</span>
                        <ExternalLink className="size-3.5" />
                      </a>
                    </Button>
                  ))
                ) : (
                  <span className="rounded-md border border-border bg-muted/60 px-2.5 py-1 text-xs font-medium text-muted-foreground">
                    {noPublicLinkLabel}
                  </span>
                )}
                {repoStats && (repoStats.stars > 0 || repoStats.language) && (
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                    {repoStats.stars > 0 && (
                      <>
                        <Star className="size-3 text-signal-amber" />
                        <span>{repoStats.stars}</span>
                      </>
                    )}
                    {repoStats.stars > 0 && repoStats.language ? ' · ' : ''}
                    {repoStats.language ?? ''}
                    {` · ${formatRelativeYear(repoStats.pushedAt)}`}
                  </span>
                )}
              </div>

              {hasMultiple && (
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    className="rounded-lg"
                    onClick={onPrev}
                    aria-label="Previous project"
                  >
                    <ArrowLeft className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    className="rounded-lg"
                    onClick={onNext}
                    aria-label="Next project"
                  >
                    <ArrowRight className="size-4" />
                  </Button>
                </div>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
