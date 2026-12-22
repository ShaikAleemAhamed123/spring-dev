import { createHttpClient, type HttpClient } from '@/api/httpClient'

export type ContactMode = 'mailto' | 'webhook' | 'api'

export interface ContactSubmission {
  name: string
  email: string
  message: string
  website: string
  startedAt: number
}

export interface ContactResult {
  mode: ContactMode
  mailtoUrl?: string
}

export interface ContactTransport {
  readonly mode: ContactMode
  submit(payload: ContactSubmission): Promise<ContactResult>
}

export interface ContactTransportConfig {
  mode: string
  endpoint: string
  recipientEmail: string
  httpClient?: HttpClient
  openMailto?: (url: string) => void
}

export function resolveContactMode(rawMode: string, endpoint: string): ContactMode {
  const normalized = rawMode.trim().toLowerCase()
  const hasEndpoint = endpoint.trim().length > 0
  if (normalized === 'api' && hasEndpoint) {
    return 'api'
  }
  if (normalized === 'webhook' && hasEndpoint) {
    return 'webhook'
  }
  return 'mailto'
}

export function buildMailtoUrl(recipientEmail: string, payload: ContactSubmission): string {
  const subject = `Portfolio inquiry from ${payload.name.trim()}`
  const body = [
    payload.message.trim(),
    '',
    '—',
    payload.name.trim(),
    payload.email.trim(),
  ].join('\n')
  const params = new URLSearchParams({ subject, body })
  return `mailto:${recipientEmail}?${params.toString().replaceAll('+', '%20')}`
}

/**
 * Factory returning the active contact transport adapter (`mailto`, `webhook`, or `api`).
 * Allows upgrading to a dedicated backend (e.g. `04-portfolio-api`) with zero UI changes.
 */
export function createContactTransport(config: ContactTransportConfig): ContactTransport {
  const endpoint = config.endpoint.trim()
  const mode = resolveContactMode(config.mode, endpoint)
  const client = config.httpClient ?? createHttpClient({ baseUrl: endpoint })

  if (mode === 'mailto') {
    return {
      mode,
      async submit(payload) {
        const mailtoUrl = buildMailtoUrl(config.recipientEmail, payload)
        if (config.openMailto) {
          config.openMailto(mailtoUrl)
        } else if (typeof window !== 'undefined') {
          window.location.href = mailtoUrl
        }
        return { mode, mailtoUrl }
      },
    }
  }

  if (mode === 'webhook') {
    return {
      mode,
      async submit(payload) {
        await client.request(endpoint, {
          method: 'POST',
          body: {
            name: payload.name.trim(),
            email: payload.email.trim(),
            message: payload.message.trim(),
            _gotcha: payload.website,
          },
        })
        return { mode }
      },
    }
  }

  return {
    mode,
    async submit(payload) {
      await client.request('/api/contact', {
        method: 'POST',
        body: {
          name: payload.name.trim(),
          email: payload.email.trim(),
          message: payload.message.trim(),
          website: payload.website,
          startedAt: payload.startedAt,
        },
      })
      return { mode }
    },
  }
}
