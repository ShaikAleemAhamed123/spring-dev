import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { buildJwt } from '@tests/fixtures'
import { makeBankAccount, makeCustomer, makeHealthStatus, makeLedgerEntry, makePoolDiagnostics } from '@tests/fixtures'
import type { BankAccount, LedgerEntry } from '@/types/banking'

async function importFreshApp() {
  vi.resetModules()
  const mod = await import('@/App')
  return mod.App
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function mockBankingBackend() {
  const accounts: BankAccount[] = [
    makeBankAccount(),
    makeBankAccount({
      id: 2,
      accountNumber: 'FNB1000000002',
      nickname: 'Emergency Savings',
      type: 'SAVINGS',
      balance: 100,
    }),
  ]
  const ledgers: Record<number, LedgerEntry[]> = {
    1: [],
    2: [makeLedgerEntry({ id: 9, referenceId: 'OPEN-2', balanceAfter: 100, amount: 100 })],
  }

  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const method = (init?.method ?? 'GET').toUpperCase()
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {}

    if (url.endsWith('/api/auth/session') && method === 'POST') {
      return jsonResponse({
        customer: makeCustomer(),
        defaultAccount: accounts[0],
        newCustomer: true,
        welcomeEmailQueued: true,
      })
    }
    if (url.endsWith('/api/health')) {
      return jsonResponse(makeHealthStatus())
    }
    if (url.endsWith('/api/diagnostics/pools')) {
      return jsonResponse(makePoolDiagnostics())
    }
    if (url.endsWith('/api/accounts') && method === 'GET') {
      return jsonResponse(accounts)
    }
    if (url.endsWith('/api/accounts') && method === 'POST') {
      const created = makeBankAccount({
        id: 3,
        accountNumber: 'FNB1000000003',
        nickname: String(body.nickname ?? 'Savings account'),
        type: 'SAVINGS',
        balance: Number(body.initialDeposit ?? 0),
      })
      accounts.push(created)
      ledgers[3] = []
      return jsonResponse({ account: created, notificationQueued: true }, 201)
    }
    const ledgerMatch = url.match(/\/api\/accounts\/(\d+)\/transactions$/)
    if (ledgerMatch) {
      return jsonResponse(ledgers[Number(ledgerMatch[1])] ?? [])
    }
    const depositMatch = url.match(/\/api\/accounts\/(\d+)\/deposits$/)
    if (depositMatch && method === 'POST') {
      const accountId = Number(depositMatch[1])
      const account = accounts.find((candidate) => candidate.id === accountId)!
      const amount = Number(body.amount)
      account.balance += amount
      const entry = makeLedgerEntry({
        id: Date.now(),
        referenceId: String(body.referenceId),
        amount,
        balanceAfter: account.balance,
        description: String(body.description ?? 'Deposit'),
      })
      ledgers[accountId] = [entry, ...(ledgers[accountId] ?? [])]
      return jsonResponse(
        {
          receipt: {
            referenceId: entry.referenceId,
            type: 'DEPOSIT',
            fromAccountId: null,
            fromAccountNumber: null,
            toAccountId: account.id,
            toAccountNumber: account.accountNumber,
            amount,
            currency: 'USD',
            description: entry.description,
            fromBalanceAfter: null,
            toBalanceAfter: account.balance,
            createdAt: entry.createdAt,
          },
          replay: false,
          notificationQueued: true,
        },
        201
      )
    }
    if (url.endsWith('/api/transfers') && method === 'POST') {
      const source = accounts.find((candidate) => candidate.id === Number(body.fromAccountId))!
      const target = accounts.find(
        (candidate) => candidate.accountNumber === String(body.toAccountNumber)
      )!
      const amount = Number(body.amount)
      source.balance -= amount
      target.balance += amount
      const entry: LedgerEntry = makeLedgerEntry({
        id: Date.now() + 1,
        entryType: 'DEBIT',
        transactionType: 'TRANSFER',
        referenceId: String(body.referenceId),
        amount,
        balanceAfter: source.balance,
        description: 'Transfer',
      })
      ledgers[source.id] = [entry, ...(ledgers[source.id] ?? [])]
      return jsonResponse(
        {
          receipt: {
            referenceId: entry.referenceId,
            type: 'TRANSFER',
            fromAccountId: source.id,
            fromAccountNumber: source.accountNumber,
            toAccountId: target.id,
            toAccountNumber: target.accountNumber,
            amount,
            currency: 'USD',
            description: 'Transfer',
            fromBalanceAfter: source.balance,
            toBalanceAfter: target.balance,
            createdAt: entry.createdAt,
          },
          replay: false,
          notificationQueued: true,
        },
        201
      )
    }
    return jsonResponse({ title: 'Not Found' }, 404)
  })
}

describe('App', () => {
  it('blocks data calls behind Google sign-in prompt when client ID is set and clears expired tokens', async () => {
    const expiredJwt = buildJwt({
      email: 'expired@example.com',
      exp: Math.floor(Date.now() / 1000) - 120,
    })
    sessionStorage.setItem('banking_auth_token', expiredJwt)
    window.__APP_CONFIG__ = { VITE_GOOGLE_CLIENT_ID: 'client-id-123' }
    window.google = {
      accounts: {
        id: { initialize: vi.fn(), renderButton: vi.fn(), disableAutoSelect: vi.fn() },
      },
    }

    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)

    const App = await importFreshApp()
    render(<App />)

    expect(screen.getByText('Google authentication required')).toBeInTheDocument()
    expect(sessionStorage.getItem('banking_auth_token')).toBeNull()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('establishes sessions with applied bearer tokens and drives accounts, deposits, transfers, and ledger views', async () => {
    const user = userEvent.setup()
    window.__APP_CONFIG__ = { VITE_BANKING_API_BASE_URL: 'https://banking.example.com' }

    const fetchSpy = mockBankingBackend()
    vi.stubGlobal('fetch', fetchSpy)

    const App = await importFreshApp()
    render(<App />)

    expect(await screen.findByText('Grace Hopper')).toBeInTheDocument()
    expect(await screen.findByText(/Welcome aboard — CHECKING account ready/)).toBeInTheDocument()
    expect(screen.getAllByText('Everyday Checking').length).toBeGreaterThan(0)
    expect(screen.getByText('FintechBankingHikariPool')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Optional Bearer token'), 'test-perf-token')
    await user.click(screen.getByRole('button', { name: 'Apply' }))

    expect(sessionStorage.getItem('banking_auth_token')).toBe('test-perf-token')
    await waitFor(() => {
      const sessionCalls = fetchSpy.mock.calls.filter(([url]) =>
        String(url).endsWith('/api/auth/session')
      )
      expect(sessionCalls.length).toBeGreaterThanOrEqual(2)
      const [, init] = sessionCalls[sessionCalls.length - 1]
      expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer test-perf-token')
    })

    await user.clear(screen.getByLabelText('Amount'))
    await user.type(screen.getByLabelText('Amount'), '50')
    await user.type(screen.getByLabelText('Reference ID'), 'UI-DEP-1')
    await user.type(screen.getByLabelText('Description'), 'Paycheck')
    await user.click(screen.getByRole('button', { name: 'Deposit' }))

    expect(await screen.findByText(/Deposit UI-DEP-1/)).toBeInTheDocument()
    expect(screen.getByText('Paycheck')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Destination Account Number'), 'FNB1000000002')
    await user.clear(screen.getByLabelText('Transfer Amount'))
    await user.type(screen.getByLabelText('Transfer Amount'), '10')
    await user.clear(screen.getByLabelText('Transfer Reference ID'))
    await user.type(screen.getByLabelText('Transfer Reference ID'), 'UI-TRF-1')
    await user.type(screen.getByLabelText('Transfer Description'), 'Savings sweep')
    await user.click(screen.getByRole('button', { name: 'Transfer' }))

    expect(await screen.findByText(/Transfer UI-TRF-1/)).toBeInTheDocument()
    await waitFor(() => {
      const transferCalls = fetchSpy.mock.calls.filter(([url]) =>
        String(url).endsWith('/api/transfers')
      )
      expect(transferCalls.length).toBe(1)
      const [, init] = transferCalls[0]
      expect(JSON.parse(String(init?.body))).toMatchObject({
        fromAccountId: 1,
        toAccountNumber: 'FNB1000000002',
        amount: 10,
        referenceId: 'UI-TRF-1',
      })
    })

    await user.type(screen.getByLabelText('Nickname'), 'Rainy Day')
    await user.click(screen.getByRole('button', { name: 'Open Account' }))
    expect(await screen.findByText('FNB1000000003')).toBeInTheDocument()

    const ledgerButtons = screen.getAllByRole('button', { name: /View ledger for/ })
    const savingsLedgerButton = ledgerButtons.find((button) =>
      button.getAttribute('aria-label')?.includes('FNB1000000002')
    )
    expect(savingsLedgerButton).toBeDefined()
    await user.click(savingsLedgerButton!)
    expect(await screen.findByText('OPEN-2')).toBeInTheDocument()
  })
})
