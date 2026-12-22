import { useMemo, useState } from 'react'
import { ArrowUpRight, Copy, FolderGit2, Palette, Printer, Search, Sparkles } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { cn } from 'cn'
import type { PortfolioData } from '@/types/portfolio'

interface CommandEntry {
  id: string
  group: string
  label: string
  hint?: string
  icon: React.ComponentType<{ className?: string }>
  onSelect: () => void
}

interface CommandPaletteProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  data: PortfolioData
  onOpenProject: (slug: string) => void
  onFilterSkill: (skill: string) => void
  onSelectTheme: (themeId: string) => void
  onCopyEmail: () => void
}

export function CommandPalette({
  open,
  onOpenChange,
  data,
  onOpenProject,
  onFilterSkill,
  onSelectTheme,
  onCopyEmail,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)

  const entries = useMemo<CommandEntry[]>(() => {
    const items: CommandEntry[] = []

    for (const navItem of data.site.nav) {
      items.push({
        id: `nav-${navItem.sectionId}`,
        group: 'Navigate',
        label: navItem.label,
        hint: navItem.href,
        icon: ArrowUpRight,
        onSelect: () => {
          document.getElementById(navItem.sectionId)?.scrollIntoView({ behavior: 'smooth' })
        },
      })
    }

    for (const project of data.projects.items.filter((p) => p.visible)) {
      items.push({
        id: `project-${project.slug}`,
        group: 'Projects',
        label: project.name,
        hint: project.placement ?? project.year,
        icon: FolderGit2,
        onSelect: () => onOpenProject(project.slug),
      })
    }

    const skills = Array.from(new Set(data.toolkit.groups.flatMap((group) => group.items)))
    for (const skill of skills) {
      items.push({
        id: `skill-${skill}`,
        group: 'Filter by skill',
        label: skill,
        icon: Sparkles,
        onSelect: () => {
          onFilterSkill(skill)
          document.getElementById('projects')?.scrollIntoView({ behavior: 'smooth' })
        },
      })
    }

    items.push({
      id: 'action-copy-email',
      group: 'Actions',
      label: data.contact.copyEmailLabel,
      hint: data.contact.email,
      icon: Copy,
      onSelect: onCopyEmail,
    })
    items.push({
      id: 'action-open-resume',
      group: 'Actions',
      label: data.contact.resume.label,
      hint: 'PDF',
      icon: ArrowUpRight,
      onSelect: () => {
        window.open(data.contact.resume.href, '_blank', 'noopener,noreferrer')
      },
    })
    if (data.site.features.recruiterPrintMode) {
      items.push({
        id: 'action-print',
        group: 'Actions',
        label: data.site.labels.printResumeLabel,
        hint: 'Print / Save PDF',
        icon: Printer,
        onSelect: () => window.print(),
      })
    }

    for (const [themeId, preset] of Object.entries(data.themes.presets)) {
      items.push({
        id: `theme-${themeId}`,
        group: 'Themes',
        label: `Switch to ${preset.label}`,
        hint: preset.description,
        icon: Palette,
        onSelect: () => onSelectTheme(themeId),
      })
    }

    return items
  }, [data, onCopyEmail, onFilterSkill, onOpenProject, onSelectTheme])

  const filtered = useMemo(() => {
    const trimmed = query.trim().toLowerCase()
    if (!trimmed) {
      return entries.slice(0, 18)
    }
    return entries
      .filter(
        (entry) =>
          entry.label.toLowerCase().includes(trimmed) ||
          entry.group.toLowerCase().includes(trimmed) ||
          (entry.hint?.toLowerCase().includes(trimmed) ?? false)
      )
      .sort((a, b) => {
        const aLabel = a.label.toLowerCase().includes(trimmed) ? 0 : 1
        const bLabel = b.label.toLowerCase().includes(trimmed) ? 0 : 1
        return aLabel - bLabel
      })
  }, [entries, query])

  function runEntry(entry?: CommandEntry) {
    if (!entry) {
      return
    }
    onOpenChange(false)
    setQuery('')
    setActiveIndex(0)
    entry.onSelect()
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((prev) =>
        filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
      )
    } else if (event.key === 'Enter') {
      event.preventDefault()
      runEntry(filtered[activeIndex])
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        onOpenChange(nextOpen)
        if (!nextOpen) {
          setQuery('')
          setActiveIndex(0)
        }
      }}
    >
      <DialogContent className="liquid-modal max-w-xl gap-3 overflow-hidden rounded-[22px] p-0" showCloseButton={false}>
        <DialogHeader className="sr-only">
          <DialogTitle>{data.site.labels.commandTrigger}</DialogTitle>
          <DialogDescription>{data.site.labels.commandPlaceholder}</DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-3 border-b border-border px-4 py-3">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <Input
            autoFocus
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setActiveIndex(0)
            }}
            onKeyDown={handleKeyDown}
            placeholder={data.site.labels.commandPlaceholder}
            className="h-8 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
            aria-label={data.site.labels.commandPlaceholder}
          />
          <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            Esc
          </kbd>
        </div>
        <div className="max-h-80 overflow-y-auto p-2" role="listbox" aria-label="Commands">
          {filtered.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">
              {data.site.labels.commandEmpty}
            </p>
          ) : (
            filtered.map((entry, index) => {
              const Icon = entry.icon
              const isActive = index === activeIndex
              return (
                <button
                  key={entry.id}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => runEntry(entry)}
                  className={cn(
                    'flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors',
                    isActive
                      ? 'bg-accent text-foreground'
                      : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground'
                  )}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="size-4 shrink-0 text-primary" />
                    <span className="truncate font-medium text-foreground">{entry.label}</span>
                  </span>
                  <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                    {entry.hint ?? entry.group}
                  </span>
                </button>
              )
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
