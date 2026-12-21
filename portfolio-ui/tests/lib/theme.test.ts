import { describe, expect, it } from 'vitest'
import themesJson from '@content/themes.json'
import { applyThemePreset, resolveInitialThemeId } from '@/lib/theme/theme'
import type { ThemesConfig } from '@/types/portfolio'

const themes = themesJson as ThemesConfig

describe('theme resolver', () => {
  it('prefers stored user choice, then runtime env default, then config default', () => {
    expect(resolveInitialThemeId(themes, 'graphite', 'sandstone', false)).toBe('sandstone')
    expect(resolveInitialThemeId(themes, 'graphite', 'missing', false)).toBe('graphite')
    expect(resolveInitialThemeId(themes, 'invalid', null, false)).toBe('alabaster')
  })

  it('respects system light preference when enabled', () => {
    const sysThemes: ThemesConfig = { ...themes, default: 'graphite', respectSystemPreference: true }
    expect(resolveInitialThemeId(sysThemes, '', null, true)).toBe('alabaster')
    expect(resolveInitialThemeId(sysThemes, '', null, false)).toBe('graphite')
  })

  it('applies CSS custom properties and polarity class on root element', () => {
    const root = document.createElement('div')
    applyThemePreset('alabaster', themes.presets.alabaster, root)
    expect(root.dataset.theme).toBe('alabaster')
    expect(root.classList.contains('dark')).toBe(false)
    expect(root.style.getPropertyValue('--primary')).toBe(themes.presets.alabaster.tokens['--primary'])

    applyThemePreset('graphite', themes.presets.graphite, root)
    expect(root.classList.contains('dark')).toBe(true)
  })
})
