import { describe, expect, it, vi } from 'vitest'
import { createHttpClient } from '@/api/httpClient'
import { ApiError } from '@/types/api'

describe('createHttpClient', () => {
  it('strips trailing slashes, normalizes Bearer header, and serializes JSON body', async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    )

    const client = createHttpClient({
      baseUrl: 'https://api.example.com///',
      getToken: () => '  my-jwt-token  ',
      fetchFn,
    })

    const result = await client.request<{ ok: boolean }>('/api/accounts', {
      method: 'POST',
      body: { ownerName: 'Alice' },
    })

    expect(result).toEqual({ ok: true })
    expect(fetchFn).toHaveBeenCalledTimes(1)
    const [url, init] = fetchFn.mock.calls[0]
    expect(url).toBe('https://api.example.com/api/accounts')
    expect(init?.method).toBe('POST')
    expect(init?.body).toBe(JSON.stringify({ ownerName: 'Alice' }))

    const headers = new Headers(init?.headers)
    expect(headers.get('Authorization')).toBe('Bearer my-jwt-token')
    expect(headers.get('Content-Type')).toBe('application/json')
  })

  it('preserves existing Bearer prefix, omits empty tokens, and handles 204 responses', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )

    let token = 'Bearer already-prefixed'
    const client = createHttpClient({
      baseUrl: '/expense-api',
      getToken: () => token,
      fetchFn,
    })

    const delResult = await client.request<void>('/api/accounts/1', { method: 'DELETE' })
    expect(delResult).toBeUndefined()
    const firstHeaders = new Headers(fetchFn.mock.calls[0][1]?.headers)
    expect(firstHeaders.get('Authorization')).toBe('Bearer already-prefixed')
    expect(firstHeaders.has('Content-Type')).toBe(false)

    token = '   '
    await client.request<unknown[]>('/api/accounts')
    const secondHeaders = new Headers(fetchFn.mock.calls[1][1]?.headers)
    expect(secondHeaders.has('Authorization')).toBe(false)
  })

  it('parses RFC 7807 ProblemDetail payloads into ApiError', async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          title: 'Validation Failed',
          status: 400,
          detail: 'One or more fields are invalid',
          errorCode: 'VALIDATION_ERROR',
          fieldErrors: { amount: 'must be positive' },
        }),
        {
          status: 400,
          headers: { 'Content-Type': 'application/problem+json' },
        }
      )
    )

    const client = createHttpClient({ baseUrl: '/wallet-api', getToken: () => '', fetchFn })

    await expect(client.request('/api/transfers', { method: 'POST', body: {} })).rejects.toMatchObject({
      name: 'ApiError',
      message: 'One or more fields are invalid',
      status: 400,
      errorCode: 'VALIDATION_ERROR',
      fieldErrors: { amount: 'must be positive' },
    })
  })

  it('returns actionable message on 502/504 gateway errors and generic fallback otherwise', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(new Response('Bad Gateway', { status: 502 }))
      .mockResolvedValueOnce(new Response('Server Error', { status: 500 }))

    const client = createHttpClient({ baseUrl: '/expense-api', getToken: () => '', fetchFn })

    await expect(client.request('/api/accounts')).rejects.toThrow(
      new ApiError('Backend service unreachable (HTTP 502). Ensure the Spring Boot service is running.', 502)
    )
    await expect(client.request('/api/accounts')).rejects.toThrow(
      new ApiError('Request failed with status 500', 500)
    )
  })
})
