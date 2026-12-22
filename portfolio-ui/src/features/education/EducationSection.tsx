import { m } from 'motion/react'
import { GlassSpotlight } from '@/components/fx/GlassSpotlight'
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

        <GlassSpotlight className="studio-frame rounded-lg">
          <dl className="relative z-10 grid md:grid-cols-3 md:divide-x md:divide-border/50">
            {education.items.map((item, idx) => {
              const Icon = resolveIcon(item.icon)
              return (
                <m.div
                  key={item.heading}
                  initial={{ y: 14, scale: 0.985 }}
                  whileInView={{ y: 0, scale: 1 }}
                  viewport={{ once: true, amount: 'some' }}
                  transition={{ type: 'spring', stiffness: 300, damping: 26, delay: idx * 0.055 }}
                  className="group space-y-2 border-b border-border/45 p-6 last:border-b-0 transition-colors hover:bg-card/20 md:border-b-0"
                >
                  <dt className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-[0.05em] text-primary">
                    <Icon className="size-4 transition-transform duration-300 group-hover:scale-115 group-hover:-rotate-6" />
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
        </GlassSpotlight>
      </div>
      <div className="section-seam" aria-hidden="true" />
    </section>
  )
}
