import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import {
  buildJwt,
  makeAccount,
  makeBenchmarkResult,
  makeExpense,
  makeHealthStatus,
  makePoolDiagnostics,
} from '@tests/fixtures'

async function importFreshApp() {
  vi.resetModules()
  const mod = await import('@/App')
  return mod.App
}

function mockBackendFetch() {
  return vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.endsWith('/api/accounts')) {
      return new Response(JSON.stringify([makeAccount()]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    if (url.includes('/api/expenses')) {
      return new Response(JSON.stringify([makeExpense()]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    if (url.endsWith('/api/health')) {
      return new Response(JSON.stringify(makeHealthStatus()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    if (url.endsWith('/api/wallets')) {
      return new Response(JSON.stringify(makeBenchmarkResult()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    if (url.endsWith('/api/diagnostics/pools')) {
      return new Response(JSON.stringify(makePoolDiagnostics()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    return new Response(JSON.stringify({}), { status: 404 })
  })
}

describe('App', () => {
  it('blocks data calls behind Google sign-in prompt when client ID is set and clears expired tokens', async () => {
    const expiredJwt = buildJwt({
      email: 'expired@fintech.example',
      exp: Math.floor(Date.now() / 1000) - 120,
    })
    sessionStorage.setItem('fintech_auth_token', expiredJwt)
    window.__APP_CONFIG__ = { VITE_GOOGLE_CLIENT_ID: 'client-id-123' }
    window.google = {
      accounts: {
        id: { initialize: vi.fn(), renderButton: vi.fn(), disableAutoSelect: vi.fn() },
      },
    }

    const fetchSpy = mockBackendFetch()
    vi.stubGlobal('fetch', fetchSpy)

    const App = await importFreshApp()
    render(<App />)

    expect(screen.getByText('Google authentication required')).toBeInTheDocument()
    expect(sessionStorage.getItem('fintech_auth_token')).toBeNull()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('applies manual Bearer token and switches between Expense Tracker and Wallet Engine tabs', async () => {
    const user = userEvent.setup()
    window.__APP_CONFIG__ = {
      VITE_EXPENSE_API_BASE_URL: 'https://expense.example.com',
      VITE_WALLET_API_BASE_URL: 'https://wallet.example.com',
    }

    const fetchSpy = mockBackendFetch()
    vi.stubGlobal('fetch', fetchSpy)

    const App = await importFreshApp()
    render(<App />)

    expect(await screen.findByText('Team Lunch')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Optional Bearer token'), 'test-perf-token')
    await user.click(screen.getByRole('button', { name: 'Apply' }))

    expect(sessionStorage.getItem('fintech_auth_token')).toBe('test-perf-token')

    await user.click(screen.getByRole('tab', { name: 'Wallet Engine (02)' }))
    expect(await screen.findByText('WAL-001')).toBeInTheDocument()

    await waitFor(() => {
      const walletCalls = fetchSpy.mock.calls.filter(([url]) =>
        String(url).startsWith('https://wallet.example.com')
      )
      expect(walletCalls.length).toBeGreaterThanOrEqual(3)
      for (const [, init] of walletCalls) {
        expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer test-perf-token')
      }
    })
  })
})
