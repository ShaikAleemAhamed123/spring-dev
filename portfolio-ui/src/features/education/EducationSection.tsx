import { m } from 'motion/react'
import { resolveIcon } from '@/lib/iconRegistry'
import type { EducationContent } from '@/types/portfolio'

interface EducationSectionProps {
  education: EducationContent
}

export function EducationSection({ education }: EducationSectionProps) {
  return (
    <section id="education" aria-labelledby="education-heading" className="bg-transparent">
      <div className="page-wrap py-10 sm:py-12">
        <div className="mb-5 space-y-1">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.06em] text-primary">
            {education.eyebrow}
          </p>
          <h2
            id="education-heading"
            className="font-display font-bold leading-[1.1] tracking-[-0.02em] text-foreground"
            style={{ fontSize: 'clamp(1.65rem, 1.35rem + 0.9vw, 2.25rem)' }}
          >
            {education.title}
          </h2>
        </div>

        <dl className="grid border-t border-border pt-6 md:grid-cols-3 md:divide-x md:divide-border">
          {education.items.map((item, idx) => {
            const Icon = resolveIcon(item.icon)
            return (
              <m.div
                key={item.heading}
                initial={{ y: 8 }}
                whileInView={{ y: 0 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{ type: 'spring', stiffness: 320, damping: 28, delay: idx * 0.04 }}
                className="space-y-2 pb-6 md:px-7 md:pb-0 md:first:pl-0 md:last:pr-0"
              >
                <dt className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-[0.05em] text-primary">
                  <Icon className="size-4" />
                  <span>{item.label}</span>
                </dt>
                <dd className="space-y-1">
                  <p className="font-display text-lg font-bold text-foreground">{item.heading}</p>
                  <p className="font-mono text-[13px] text-muted-foreground">{item.meta}</p>
                  <p className="text-[15px] text-muted-foreground">{item.body}</p>
                </dd>
              </m.div>
            )
          })}
        </dl>
      </div>
      <div className="section-seam" aria-hidden="true" />
    </section>
  )
}
