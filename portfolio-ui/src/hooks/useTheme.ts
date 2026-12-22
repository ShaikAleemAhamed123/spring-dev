import { useCallback, useEffect, useState } from 'react'
import { getConfigValue } from '@/lib/runtimeConfig'
import {
  applyThemePreset,
  persistTheme,
  readStoredTheme,
  resolveInitialThemeId,
} from '@/lib/theme/theme'
import { recordPortfolioEvent } from '@/lib/telemetry'
import type { ThemesConfig } from '@/types/portfolio'

export function useTheme(themes: ThemesConfig) {
  const [themeId, setThemeId] = useState<string>(() => {
    const prefersLight =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: light)').matches
    return resolveInitialThemeId(
      themes,
      getConfigValue('VITE_DEFAULT_THEME'),
      typeof window !== 'undefined' ? readStoredTheme() : null,
      prefersLight
    )
  })

  useEffect(() => {
    const preset = themes.presets[themeId] ?? themes.presets[themes.default]
    if (preset) {
      applyThemePreset(themeId, preset)
    }
  }, [themeId, themes])

  const selectTheme = useCallback(
    (nextId: string) => {
      if (!themes.presets[nextId]) {
        return
      }
      setThemeId(nextId)
      persistTheme(nextId)
      recordPortfolioEvent('theme_switch', { theme: nextId })
    },
    [themes]
  )

  return {
    themeId,
    preset: themes.presets[themeId] ?? themes.presets[themes.default],
    presets: Object.entries(themes.presets),
    selectTheme,
  }
}
