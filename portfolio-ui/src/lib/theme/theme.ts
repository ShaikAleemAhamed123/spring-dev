import type { ThemePreset, ThemesConfig } from '@/types/portfolio'

export const THEME_STORAGE_KEY = 'portfolio-ui:theme-preset'

export function resolveInitialThemeId(
  themes: ThemesConfig,
  envDefault = '',
  storedId: string | null = null,
  prefersLight = false
): string {
  if (storedId && themes.presets[storedId]) {
    return storedId
  }
  const normalizedEnv = envDefault.trim()
  if (normalizedEnv && themes.presets[normalizedEnv]) {
    return normalizedEnv
  }
  if (themes.respectSystemPreference && prefersLight) {
    const lightPreset = Object.entries(themes.presets).find(([, preset]) => preset.mode === 'light')
    if (lightPreset) {
      return lightPreset[0]
    }
  }
  return themes.default
}

export function readStoredTheme(): string | null {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY)
  } catch {
    return null
  }
}

export function persistTheme(presetId: string): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, presetId)
  } catch {
    // ignore storage quota/privacy mode failures
  }
}

export function applyThemePreset(
  presetId: string,
  preset: ThemePreset,
  root: HTMLElement = document.documentElement
): void {
  root.dataset.theme = presetId
  root.classList.toggle('dark', preset.mode === 'dark')
  root.style.colorScheme = preset.mode

  for (const [token, value] of Object.entries(preset.tokens)) {
    root.style.setProperty(token, value)
  }

  const themeMeta = document.querySelector('meta[name="theme-color"]')
  const bg = preset.tokens['--background']
  if (themeMeta && bg) {
    themeMeta.setAttribute('content', bg)
  }
}
