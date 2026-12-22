import { describe, expect, it, vi } from 'vitest'
import { getBooleanConfig, getConfigValue } from '@/lib/runtimeConfig'

describe('runtimeConfig', () => {
  it('prefers window.__APP_CONFIG__ over Vite build env', () => {
    vi.stubEnv('VITE_DEFAULT_THEME', 'paper')
    window.__APP_CONFIG__ = { VITE_DEFAULT_THEME: 'signal' }
    expect(getConfigValue('VITE_DEFAULT_THEME', 'obsidian')).toBe('signal')
  })

  it('falls back to build env and then explicit fallback', () => {
    vi.stubEnv('VITE_FARO_APP_NAME', 'portfolio-env')
    expect(getConfigValue('VITE_FARO_APP_NAME', 'fallback')).toBe('portfolio-env')
    expect(getConfigValue('VITE_SITE_URL', 'https://example.com')).toBe('https://example.com')
  })

  it('parses boolean flags cleanly', () => {
    window.__APP_CONFIG__ = { VITE_ENABLE_LIVE_GITHUB: 'false' }
    expect(getBooleanConfig('VITE_ENABLE_LIVE_GITHUB', true)).toBe(false)
    window.__APP_CONFIG__ = { VITE_ENABLE_LIVE_GITHUB: 'TRUE' }
    expect(getBooleanConfig('VITE_ENABLE_LIVE_GITHUB', false)).toBe(true)
    expect(getBooleanConfig('VITE_FARO_TRACK_GEOLOCATION', false)).toBe(false)
    window.__APP_CONFIG__ = { VITE_FARO_TRACK_GEOLOCATION: 'true' }
    expect(getBooleanConfig('VITE_FARO_TRACK_GEOLOCATION', false)).toBe(true)
  })
})
