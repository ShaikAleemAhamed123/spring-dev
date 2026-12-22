import { m } from 'motion/react'
import { GlassSpotlight } from '@/components/fx/GlassSpotlight'
import { resolveIcon } from '@/lib/iconRegistry'
import type { SummaryContent } from '@/types/portfolio'

interface SummarySectionProps {
  summary: SummaryContent
}

export function SummarySection({ summary }: SummarySectionProps) {
  return (
    <section id="summary" aria-labelledby="summary-heading" className="bg-transparent">
      <div className="page-wrap py-9 sm:py-11">
        <div className="mb-6 flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
          <div className="space-y-1">
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.06em] text-primary">
              {summary.eyebrow}
            </p>
            <h2
              id="summary-heading"
              className="font-display font-bold leading-[1.1] tracking-[-0.02em] text-foreground"
              style={{ fontSize: 'clamp(1.65rem, 1.35rem + 0.9vw, 2.25rem)' }}
            >
              {summary.title}
            </h2>
          </div>
          <p className="text-[15px] text-muted-foreground">{summary.copy}</p>
        </div>

        <GlassSpotlight className="studio-frame rounded-lg">
          <ol className="relative z-10 grid sm:grid-cols-2 lg:grid-cols-4 sm:divide-x sm:divide-border/50">
            {summary.principles.map((principle, idx) => {
              const Icon = resolveIcon(principle.icon)
              return (
                <m.li
                  key={principle.title}
                  initial={{ y: 14, scale: 0.985 }}
                  whileInView={{ y: 0, scale: 1 }}
                  viewport={{ once: true, amount: 'some' }}
                  transition={{ type: 'spring', stiffness: 300, damping: 26, delay: idx * 0.055 }}
                  className="group flex items-start gap-3.5 border-b border-border/45 p-5 transition-colors hover:bg-card/20 sm:p-6 lg:border-b-0"
                >
                  <span className="liquid-chip mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-md border text-primary transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6">
                    <Icon className="size-4" />
                  </span>
                  <div>
                    <h3 className="font-display text-base font-bold text-foreground">
                      {principle.title}
                    </h3>
                    <p className="mt-0.5 text-[15px] text-muted-foreground">{principle.body}</p>
                  </div>
                </m.li>
              )
            })}
          </ol>
        </GlassSpotlight>
      </div>
      <div className="section-seam" aria-hidden="true" />
    </section>
  )
}
