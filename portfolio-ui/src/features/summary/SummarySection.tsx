import { m } from 'motion/react'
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

        <ol className="grid border-t border-border sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-border">
          {summary.principles.map((principle, idx) => {
            const Icon = resolveIcon(principle.icon)
            return (
              <m.li
                key={principle.title}
                initial={{ y: 8 }}
                whileInView={{ y: 0 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{ type: 'spring', stiffness: 320, damping: 28, delay: idx * 0.04 }}
                className="flex items-start gap-3.5 border-b border-border py-6 sm:pr-6 lg:border-b-0 lg:px-6 lg:first:pl-0 lg:last:pr-0"
              >
                <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded border border-border bg-background text-primary">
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
      </div>
      <div className="section-seam" aria-hidden="true" />
    </section>
  )
}
