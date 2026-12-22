import { describe, expect, it, vi } from 'vitest'
import {
  buildMailtoUrl,
  createContactTransport,
  resolveContactMode,
} from '@/api/contactTransport'
import { createHttpClient } from '@/api/httpClient'
import { ApiError } from '@/types/api'

const sampleSubmission = {
  name: 'Recruiter Name',
  email: 'recruiter@example.com',
  message: 'We would love to interview you for an SDE-2 role.',
  website: '',
  startedAt: Date.now() - 5000,
}

describe('contactTransport', () => {
  it('falls back to mailto when api/webhook endpoint is empty', () => {
    expect(resolveContactMode('api', '')).toBe('mailto')
    expect(resolveContactMode('webhook', '   ')).toBe('mailto')
    expect(resolveContactMode('api', 'https://api.example.com')).toBe('api')
    expect(resolveContactMode('webhook', 'https://formspree.io/f/xyz')).toBe('webhook')
  })

  it('builds a clean mailto draft URL in mailto mode', async () => {
    const openMailto = vi.fn()
    const transport = createContactTransport({
      mode: 'mailto',
      endpoint: '',
      recipientEmail: 'shaikaleemahamed786@gmail.com',
      openMailto,
    })

    const result = await transport.submit(sampleSubmission)
    expect(result.mode).toBe('mailto')
    expect(openMailto).toHaveBeenCalledOnce()
    const url = buildMailtoUrl('shaikaleemahamed786@gmail.com', sampleSubmission)
    expect(url).toContain('mailto:shaikaleemahamed786@gmail.com?')
    expect(url).toContain('Recruiter%20Name')
  })

  it('posts JSON to /api/contact and surfaces RFC 9457 ProblemDetail errors', async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          title: 'Validation failed',
          status: 422,
          detail: 'Message rejected by server.',
          errorCode: 'CONTACT_INVALID',
          fieldErrors: { email: 'Invalid domain' },
        }),
        { status: 422, headers: { 'content-type': 'application/problem+json' } }
      )
    )

    const transport = createContactTransport({
      mode: 'api',
      endpoint: 'https://portfolio-api.example.com',
      recipientEmail: 'shaikaleemahamed786@gmail.com',
      httpClient: createHttpClient({ baseUrl: 'https://portfolio-api.example.com', fetchFn }),
    })

    await expect(transport.submit(sampleSubmission)).rejects.toThrow(ApiError)
    expect(fetchFn).toHaveBeenCalledWith(
      'https://portfolio-api.example.com/api/contact',
      expect.objectContaining({ method: 'POST' })
    )
  })

  it('posts webhook payload directly in webhook mode', async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    )

    const transport = createContactTransport({
      mode: 'webhook',
      endpoint: 'https://formspree.io/f/demo',
      recipientEmail: 'shaikaleemahamed786@gmail.com',
      httpClient: createHttpClient({ fetchFn }),
    })

    const result = await transport.submit(sampleSubmission)
    expect(result.mode).toBe('webhook')
    expect(fetchFn).toHaveBeenCalledWith(
      'https://formspree.io/f/demo',
      expect.objectContaining({ method: 'POST' })
    )
  })
})
