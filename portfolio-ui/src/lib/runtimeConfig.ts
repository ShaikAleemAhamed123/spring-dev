export interface AppRuntimeConfig {
  VITE_SITE_URL?: string
  VITE_DEFAULT_THEME?: string
  VITE_GITHUB_USERNAME?: string
  VITE_ENABLE_LIVE_GITHUB?: string
  VITE_CONTACT_MODE?: string
  VITE_CONTACT_API_BASE_URL?: string
  VITE_FARO_COLLECTOR_URL?: string
  VITE_FARO_APP_NAME?: string
  VITE_FARO_ENV?: string
  VITE_FARO_TRACK_GEOLOCATION?: string
}

declare global {
  interface Window {
    __APP_CONFIG__?: AppRuntimeConfig
  }
}

/**
 * Resolves configuration from `/env-config.js` (`window.__APP_CONFIG__`) first,
 * then Vite build-time `import.meta.env`, falling back to `fallback`.
 */
export function getConfigValue(key: keyof AppRuntimeConfig, fallback = ''): string {
  const runtimeValue = window.__APP_CONFIG__?.[key]
  if (typeof runtimeValue === 'string' && runtimeValue.trim().length > 0) {
    return runtimeValue.trim()
  }

  const buildValue = import.meta.env[key]
  if (typeof buildValue === 'string' && buildValue.trim().length > 0) {
    return buildValue.trim()
  }

  return fallback
}

export function getBooleanConfig(key: keyof AppRuntimeConfig, fallback: boolean): boolean {
  const raw = getConfigValue(key)
  if (!raw) {
    return fallback
  }
  return ['true', '1', 'yes', 'on'].includes(raw.toLowerCase())
}
