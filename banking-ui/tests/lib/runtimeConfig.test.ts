import { describe, expect, it, vi } from 'vitest'
import { getConfigValue } from '@/lib/runtimeConfig'

describe('getConfigValue', () => {
  it('prefers trimmed container runtime config over Vite build env and fallback', () => {
    vi.stubEnv('VITE_BANKING_API_BASE_URL', 'https://build-time.example.com')
    window.__APP_CONFIG__ = {
      VITE_BANKING_API_BASE_URL: '  https://runtime.example.com  ',
    }

    expect(getConfigValue('VITE_BANKING_API_BASE_URL', '/banking-api')).toBe(
      'https://runtime.example.com'
    )
  })

  it('falls back to Vite build env when runtime config is blank', () => {
    vi.stubEnv('VITE_BANKING_API_BASE_URL', ' https://build-banking.example.com ')
    window.__APP_CONFIG__ = {
      VITE_BANKING_API_BASE_URL: '   ',
    }

    expect(getConfigValue('VITE_BANKING_API_BASE_URL', '/banking-api')).toBe(
      'https://build-banking.example.com'
    )
  })

  it('returns fallback when neither runtime nor build-time value is set', () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '')

    expect(getConfigValue('VITE_GOOGLE_CLIENT_ID', 'default-val')).toBe('default-val')
    expect(getConfigValue('VITE_GOOGLE_CLIENT_ID')).toBe('')
  })
})
