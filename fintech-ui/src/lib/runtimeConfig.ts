export interface AppRuntimeConfig {
  VITE_EXPENSE_API_BASE_URL?: string
  VITE_WALLET_API_BASE_URL?: string
  VITE_GOOGLE_CLIENT_ID?: string
  VITE_FARO_COLLECTOR_URL?: string
  VITE_FARO_APP_NAME?: string
  VITE_FARO_ENV?: string
}

declare global {
  interface Window {
    __APP_CONFIG__?: AppRuntimeConfig
  }
}

/**
 * Resolves configuration from container runtime injection first, then Vite build-time env vars.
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
