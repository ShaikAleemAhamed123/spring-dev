import type { Faro } from '@grafana/faro-web-sdk'

export interface TelemetryOptions {
  collectorUrl: string
  appName?: string
  environment?: string
  backendUrls?: string[]
  trackGeolocation?: boolean
}

export interface ApiTelemetryEvent {
  method: string
  path: string
  status: number
  durationMs: number
  errorCode?: string
}

let activeFaro: Faro | null = null
let initPromise: Promise<Faro | null> | null = null

function buildCorsTraceMatchers(backendUrls: string[]): RegExp[] {
  const matchers: RegExp[] = []
  for (const rawUrl of backendUrls) {
    const trimmed = rawUrl.trim()
    if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
      continue
    }
    try {
      const origin = new URL(trimmed).origin
      const escaped = origin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      matchers.push(new RegExp(`^${escaped}`))
    } catch {
      // skip invalid URLs
    }
  }
  return matchers
}

/**
 * Lazily initializes Grafana Faro RUM + Web Vitals + optional Fetch tracing when a collector URL
 * is provided. Keeps the initial JS bundle lean and is a safe no-op when unconfigured.
 */
export function initTelemetry(options: TelemetryOptions): Promise<Faro | null> {
  const url = options.collectorUrl.trim()
  if (!url) {
    return Promise.resolve(null)
  }
  if (activeFaro) {
    return Promise.resolve(activeFaro)
  }
  if (initPromise) {
    return initPromise
  }

  const corsUrls = buildCorsTraceMatchers(options.backendUrls ?? [])
  initPromise = Promise.all([
    import('@grafana/faro-web-sdk'),
    import('@grafana/faro-web-tracing'),
  ])
    .then(([faroSdk, faroTracing]) => {
      activeFaro = faroSdk.initializeFaro({
        url,
        trackGeolocation: options.trackGeolocation ?? false,
        app: {
          name: options.appName?.trim() || 'portfolio-ui',
          version: '1.0.0',
          environment: options.environment?.trim() || 'local',
        },
        instrumentations: [
          ...faroSdk.getWebInstrumentations(),
          new faroTracing.TracingInstrumentation({
            instrumentationOptions: {
              propagateTraceHeaderCorsUrls: corsUrls,
            },
          }),
        ],
      })
      return activeFaro
    })
    .catch(() => {
      initPromise = null
      return null
    })

  return initPromise
}

export function resetTelemetryForTest(): void {
  activeFaro = null
  initPromise = null
}

export function recordApiTelemetry(event: ApiTelemetryEvent): void {
  const api = activeFaro?.api
  if (!api) {
    return
  }

  const normalizedPath = event.path.split('?')[0] || '/'
  const context: Record<string, string> = {
    method: event.method,
    path: normalizedPath,
    status: String(event.status),
    outcome: event.status >= 200 && event.status < 400 ? 'success' : 'error',
  }
  if (event.errorCode) {
    context.error_code = event.errorCode
  }

  api.pushMeasurement({
    type: 'api_request',
    values: { duration_ms: Math.round(event.durationMs) },
    context,
  })

  if (event.status === 0 || event.status >= 400) {
    api.pushEvent('api_error', context)
  }
}

export function recordPortfolioEvent(name: string, attributes?: Record<string, string>): void {
  activeFaro?.api.pushEvent(name, attributes)
}

export function recordUiError(error: Error, context?: Record<string, string>): void {
  activeFaro?.api.pushError(error, context ? { context } : undefined)
}
