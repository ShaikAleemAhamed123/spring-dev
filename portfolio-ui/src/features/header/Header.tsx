import { useState } from 'react'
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
          <span className="inline-flex size-7 items-center justify-center rounded bg-foreground font-display text-xs font-bold text-background">
            {site.monogram}
          </span>
          <span className="font-display text-sm font-bold tracking-[-0.02em] text-foreground">
            {site.name.split(' ')[0]} {site.name.split(' ').slice(-1)[0]}
          </span>
        </a>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary navigation">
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
                    'tactile-press relative px-3.5 py-1.5 text-[14px] font-medium',
                    active ? 'font-semibold text-primary' : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {item.label}
                  {active && (
                    <span
                      className="absolute right-3.5 bottom-0 left-3.5 h-[2px] bg-primary"
                      aria-hidden="true"
                    />
                  )}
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
            <SheetContent side="right" className="w-80">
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
