import { faro, getWebInstrumentations, initializeFaro, type Faro } from '@grafana/faro-web-sdk'
import { TracingInstrumentation } from '@grafana/faro-web-tracing'

export interface TelemetryOptions {
  collectorUrl: string
  appName?: string
  environment?: string
  backendUrls?: string[]
}

export interface ApiTelemetryEvent {
  method: string
  path: string
  status: number
  durationMs: number
  errorCode?: string
}

let activeFaro: Faro | null = null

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
 * Initializes Grafana Faro RUM + OpenTelemetry Fetch tracing when a collector URL is provided.
 * Safe no-op in local/test runs where VITE_FARO_COLLECTOR_URL is unset.
 */
export function initTelemetry(options: TelemetryOptions): Faro | null {
  const url = options.collectorUrl.trim()
  if (!url || activeFaro) {
    return activeFaro
  }

  const corsUrls = buildCorsTraceMatchers(options.backendUrls ?? [])
  activeFaro = initializeFaro({
    url,
    app: {
      name: options.appName?.trim() || 'fintech-console-ui',
      version: '1.0.0',
      environment: options.environment?.trim() || 'local',
    },
    instrumentations: [
      ...getWebInstrumentations(),
      new TracingInstrumentation({
        instrumentationOptions: {
          propagateTraceHeaderCorsUrls: corsUrls,
        },
      }),
    ],
  })
  return activeFaro
}

export function resetTelemetryForTest(): void {
  activeFaro = null
}

function resolveFaroApi() {
  return activeFaro?.api ?? faro?.api
}

export function recordApiTelemetry(event: ApiTelemetryEvent): void {
  const api = resolveFaroApi()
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

export function recordUiError(error: Error, context?: Record<string, string>): void {
  const api = resolveFaroApi()
  if (!api) {
    return
  }
  api.pushError(error, context ? { context } : undefined)
}
