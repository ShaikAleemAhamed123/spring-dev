import { cn } from 'cn'
import type { ThemePreset } from '@/types/portfolio'

interface ThemeSwitcherProps {
  presets: Array<[string, ThemePreset]>
  activeId: string
  onSelect: (id: string) => void
  label: string
}

export function ThemeSwitcher({ presets, activeId, onSelect, label }: ThemeSwitcherProps) {
  return (
    <div
      className="glass-pill inline-flex items-center rounded-full p-0.5"
      role="group"
      aria-label={label}
    >
      {presets.map(([id, preset]) => {
        const active = id === activeId
        return (
          <button
            key={id}
            type="button"
            onClick={() => onSelect(id)}
            aria-pressed={active}
            aria-label={`${preset.label} theme`}
            title={`${preset.label} — ${preset.description}`}
            className={cn(
              'tactile-press inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[11px] font-medium',
              active
                ? 'bg-card/90 text-foreground shadow-[inset_0_1px_0_var(--glass-rim),0_2px_8px_-2px_rgba(17,19,24,0.18)]'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <span
              className="size-2.5 rounded-full border border-black/10"
              style={{ backgroundColor: preset.swatch }}
              aria-hidden="true"
            />
            <span className="sr-only xl:not-sr-only">{preset.label}</span>
          </button>
        )
      })}
    </div>
  )
}
