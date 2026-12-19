import { recordApiTelemetry } from '@/lib/telemetry'
import { ApiError, type ProblemDetail } from '@/types/api'

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  signal?: AbortSignal
}

export interface HttpClient {
  request<T>(path: string, options?: RequestOptions): Promise<T>
}

export interface HttpClientConfig {
  baseUrl: string
  getToken: () => string
  fetchFn?: typeof fetch
}

export function createHttpClient({
  baseUrl,
  getToken,
  fetchFn = fetch,
}: HttpClientConfig): HttpClient {
  const normalizedBase = baseUrl.replace(/\/+$/, '')

  return {
    async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
      const headers = new Headers()
      const token = getToken().trim()
      if (token) {
        headers.set('Authorization', token.startsWith('Bearer ') ? token : `Bearer ${token}`)
      }
      if (options.body !== undefined) {
        headers.set('Content-Type', 'application/json')
      }

      const method = options.method ?? 'GET'
      const startedAt = performance.now()
      let status = 0
      let errorCode: string | undefined

      try {
        const response = await fetchFn(`${normalizedBase}${path}`, {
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
      const data = (await response.json()) as ProblemDetail
      return ApiError.fromProblemDetail(data, response.status)
    } catch {
      // fall through to generic status error
    }
  }
  if (response.status === 502 || response.status === 504) {
    return new ApiError(
      `Backend service unreachable (HTTP ${response.status}). Ensure the Spring Boot service is running.`,
      response.status
    )
  }
  return new ApiError(`Request failed with status ${response.status}`, response.status)
}
