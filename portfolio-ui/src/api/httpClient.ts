import { recordApiTelemetry } from '@/lib/telemetry'
import { ApiError, type ProblemDetail } from '@/types/api'

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  headers?: Record<string, string>
  signal?: AbortSignal
}

export interface HttpClient {
  request<T>(path: string, options?: RequestOptions): Promise<T>
}

export interface HttpClientConfig {
  baseUrl?: string
  fetchFn?: typeof fetch
}

export function createHttpClient({ baseUrl = '', fetchFn = fetch }: HttpClientConfig = {}): HttpClient {
  const normalizedBase = baseUrl.replace(/\/+$/, '')

  return {
    async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
      const headers = new Headers(options.headers)
      if (!headers.has('Accept')) {
        headers.set('Accept', 'application/json')
      }
      if (options.body !== undefined && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json')
      }

      const method = options.method ?? 'GET'
      const url = path.startsWith('http://') || path.startsWith('https://') ? path : `${normalizedBase}${path}`
      const startedAt = performance.now()
      let status = 0
      let errorCode: string | undefined

      try {
        const response = await fetchFn(url, {
          method,
          headers,
          body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
          signal: options.signal,
        })
        status = response.status

        if (!response.ok) {
          const apiErr = await parseError(response)
          errorCode = apiErr.errorCode
          throw apiErr
        }

        if (response.status === 204) {
          return undefined as T
        }

        const contentType = response.headers.get('content-type') ?? ''
        if (!contentType.includes('json')) {
          return undefined as T
        }
        return (await response.json()) as T
      } finally {
        recordApiTelemetry({
          method,
          path,
          status,
          durationMs: performance.now() - startedAt,
          errorCode,
        })
      }
    },
  }
}

async function parseError(response: Response): Promise<ApiError> {
  const contentType = response.headers.get('content-type') ?? ''
  if (contentType.includes('json')) {
    try {
      const data = (await response.json()) as ProblemDetail & { error?: string }
      if (data.detail || data.title || data.errorCode) {
        return ApiError.fromProblemDetail(data, response.status)
      }
      if (data.error) {
        return new ApiError(data.error, response.status)
      }
    } catch {
      // fall through to status message
    }
  }
  return new ApiError(`Request failed with status ${response.status}`, response.status)
}
