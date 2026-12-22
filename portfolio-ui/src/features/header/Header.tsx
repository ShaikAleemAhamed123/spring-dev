import { useState } from 'react'
import { m } from 'motion/react'
import { Menu, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { ThemeSwitcher } from '@/components/common/ThemeSwitcher'
import { cn } from 'cn'
import type { SiteContent, ThemePreset } from '@/types/portfolio'

interface HeaderProps {
  site: SiteContent
  activeSection: string
  themeId: string
  presets: Array<[string, ThemePreset]>
  onSelectTheme: (id: string) => void
  onOpenCommand: () => void
}

export function Header({
  site,
  activeSection,
  themeId,
  presets,
  onSelectTheme,
  onOpenCommand,
}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false)

  return (
    <header className="site-header print-hide">
      <div className="site-header-inner page-wrap flex items-center justify-between gap-4">
        <a
          href="#hero"
          className="tactile-press inline-flex items-center gap-2.5"
        >
          <svg
            viewBox="0 0 64 64"
            className="size-8 shrink-0 rounded-[7px]"
            role="img"
            aria-label={site.monogram}
          >
            <rect width="64" height="64" rx="14" className="fill-foreground" />
            <path
              d="M11 44 L19.6 18 H24.4 L33 44 H27.9 L26.2 38.2 H17.8 L16.1 44 Z M19.2 33.8 H24.8 L22 24.4 Z"
              className="fill-background"
            />
            <path
              d="M43.9 17.6 C48.7 17.6 52.1 19.8 53 23.8 L48.2 25.1 C47.6 22.9 46.1 21.8 43.8 21.8 C41.6 21.8 40.2 22.8 40.2 24.4 C40.2 26 41.3 26.8 44.6 27.6 L46.2 28 C51.1 29.2 53.5 31.6 53.5 36.1 C53.5 41.3 49.5 44.4 43.8 44.4 C38.5 44.4 35.1 41.9 34 37.8 L38.8 36.4 C39.5 38.9 41.2 40.2 43.9 40.2 C46.7 40.2 48.4 39 48.4 36.8 C48.4 34.8 47.2 33.9 43.8 33.1 L42.2 32.7 C37.6 31.6 35.1 29.1 35.1 24.9 C35.1 20.5 38.7 17.6 43.9 17.6 Z"
              className="fill-background"
            />
            <rect x="11" y="50" width="42" height="3.5" rx="1.75" className="fill-primary" />
          </svg>
          <span className="font-display text-sm font-bold tracking-[-0.02em] text-foreground">
            {site.name.split(' ')[0]} {site.name.split(' ').slice(-1)[0]}
          </span>
        </a>

        <nav
          className="ios-nav-track hidden items-center gap-0.5 rounded-full p-1 lg:flex"
          aria-label="Primary navigation"
        >
          {site.nav
            .filter((item) => item.sectionId !== 'summary' && item.sectionId !== 'education')
            .map((item) => {
              const active = activeSection === item.sectionId
              return (
                <a
                  key={item.sectionId}
                  href={item.href}
                  aria-current={active ? 'location' : undefined}
                  className={cn(
                    'tactile-press relative rounded-full px-3.5 py-1.5 text-[14px] font-medium transition-colors',
                    active
                      ? 'font-semibold text-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {active && (
                    <m.span
                      layoutId="nav-active-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="ios-active-pill absolute inset-0 rounded-full"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                </a>
              )
            })}
        </nav>

        <div className="flex items-center gap-2">
          {site.features.commandPalette && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onOpenCommand}
              aria-label={site.labels.commandTrigger}
              className="tactile-press glass-pill h-8 gap-2 rounded px-3 font-mono text-[11px] text-muted-foreground hover:text-foreground"
            >
              <Search className="size-3.5" />
              <span className="hidden sm:inline">{site.labels.commandTrigger}</span>
              <kbd className="rounded border border-border bg-subtle px-1.5 py-0.5 text-[10px] leading-none text-muted-foreground">
                {site.labels.commandShortcut}
              </kbd>
            </Button>
          )}

          {site.features.themeSwitcher && (
            <div className="hidden sm:block">
              <ThemeSwitcher
                presets={presets}
                activeId={themeId}
                onSelect={onSelectTheme}
                label={site.labels.themeLabel}
              />
            </div>
          )}

          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                className="rounded bg-card lg:hidden"
                aria-label={site.labels.menuLabel}
              >
                <Menu className="size-4" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="liquid-modal w-80">
              <SheetTitle className="font-display text-lg font-semibold">{site.name}</SheetTitle>
              <p className="font-mono text-[11px] text-muted-foreground">
                {site.company} · {site.location}
              </p>
              <nav className="mt-6 flex flex-col divide-y divide-border" aria-label="Mobile navigation">
                {site.nav.map((item) => (
                  <SheetClose asChild key={item.sectionId}>
                    <a
                      href={item.href}
                      className={cn(
                        'py-3 font-display text-lg font-semibold transition-colors',
                        activeSection === item.sectionId
                          ? 'text-primary'
                          : 'text-foreground hover:text-primary'
                      )}
                    >
                      {item.label}
                    </a>
                  </SheetClose>
                ))}
              </nav>
              {site.features.themeSwitcher && (
                <div className="mt-auto border-t border-border pt-4">
                  <p className="mb-2 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                    {site.labels.themeLabel}
                  </p>
                  <ThemeSwitcher
                    presets={presets}
                    activeId={themeId}
                    onSelect={onSelectTheme}
                    label={site.labels.themeLabel}
                  />
                </div>
              )}
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  )
}
