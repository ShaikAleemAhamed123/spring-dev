import { m } from 'motion/react'
import { ExternalLink } from 'lucide-react'
import { GlassSpotlight } from '@/components/fx/GlassSpotlight'
import { externalLinkProps } from '@/lib/format'
import { cn } from 'cn'
import type { AchievementsContent } from '@/types/portfolio'

interface AchievementsSectionProps {
  achievements: AchievementsContent
}

export function AchievementsSection({ achievements }: AchievementsSectionProps) {
  return (
    <section
      id="achievements"
      aria-labelledby="achievements-heading"
      className="bg-transparent"
    >
      <div className="page-wrap py-10 sm:py-12 lg:py-14">
        <div className="mb-6 space-y-1">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.06em] text-primary">
            {achievements.eyebrow}
          </p>
          <h2
            id="achievements-heading"
            className="font-display font-bold leading-[1.08] tracking-[-0.025em] text-foreground"
            style={{ fontSize: 'clamp(1.9rem, 1.45rem + 1.4vw, 2.75rem)' }}
          >
            {achievements.title}
          </h2>
        </div>

        <GlassSpotlight className="studio-frame rounded-lg">
          <ol className="relative z-10 grid sm:grid-cols-2 lg:grid-cols-4 sm:divide-x sm:divide-border/50">
            {achievements.items.map((item, idx) => (
              <m.li
                key={item.title}
                initial={{ y: 14, scale: 0.985 }}
                whileInView={{ y: 0, scale: 1 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{ type: 'spring', stiffness: 300, damping: 26, delay: idx * 0.055 }}
                className="tech-chip-pop group flex flex-col justify-between gap-5 border-b border-border/45 p-6 transition-colors hover:bg-card/25 lg:border-b-0"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        'inline-block font-display text-2xl font-extrabold tracking-tight transition-transform duration-300 group-hover:scale-105',
                        item.tone === 'cyan' && 'text-primary',
                        item.tone === 'emerald' && 'text-signal-emerald',
                        item.tone === 'amber' && 'text-signal-amber'
                      )}
                    >
                      {item.badge}
                    </span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {item.period}
                    </span>
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-display text-base font-bold text-foreground">
                      {item.title}
                    </h3>
                    <p className="text-[15px] leading-relaxed text-muted-foreground">{item.detail}</p>
                  </div>
                </div>

                {item.links.length > 0 && (
                  <div className="flex flex-wrap gap-3">
                    {item.links.map((link) => (
                      <a
                        key={link.href}
                        href={link.href}
                        {...externalLinkProps(link.external)}
                        className="inline-flex items-center gap-1 font-mono text-xs font-medium text-primary hover:underline"
                      >
                        {link.label}
                        <ExternalLink className="size-3" />
                      </a>
                    ))}
                  </div>
                )}
              </m.li>
            ))}
          </ol>
        </GlassSpotlight>
      </div>
      <div className="section-seam" aria-hidden="true" />
    </section>
  )
}
