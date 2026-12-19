import { describe, expect, it, vi } from 'vitest'
import { createBankingApi } from '@/api/bankingApi'
import type { HttpClient } from '@/api/httpClient'

describe('createBankingApi', () => {
  function setup() {
    const request = vi.fn().mockResolvedValue({})
    const client: HttpClient = { request }
    return { api: createBankingApi(client), request }
  }

  it('routes Google session, profile, health, diagnostics, and account reads', async () => {
    const { api, request } = setup()

    await api.establishSession({ fullName: '  Grace Hopper  ' })
    expect(request).toHaveBeenCalledWith('/api/auth/session', {
      method: 'POST',
      body: { fullName: 'Grace Hopper' },
    })

    await api.establishSession()
    expect(request).toHaveBeenCalledWith('/api/auth/session', { method: 'POST', body: {} })

    await api.getMe()
    expect(request).toHaveBeenCalledWith('/api/auth/me')
    await api.getHealth()
    expect(request).toHaveBeenCalledWith('/api/health')
    await api.getPoolDiagnostics()
    expect(request).toHaveBeenCalledWith('/api/diagnostics/pools')
    await api.listAccounts()
    expect(request).toHaveBeenCalledWith('/api/accounts')
    await api.getAccount(7)
    expect(request).toHaveBeenCalledWith('/api/accounts/7')
    await api.listTransactions(7)
    expect(request).toHaveBeenCalledWith('/api/accounts/7/transactions')
  })

  it('routes account opening, nickname updates, deposits, withdrawals, and transfers', async () => {
    const { api, request } = setup()

    await api.openAccount({
      type: 'SAVINGS',
      currency: 'USD',
      initialDeposit: 100,
      nickname: 'Rainy day',
    })
    expect(request).toHaveBeenCalledWith('/api/accounts', {
      method: 'POST',
      body: { type: 'SAVINGS', currency: 'USD', initialDeposit: 100, nickname: 'Rainy day' },
    })

    await api.updateNickname(3, 'Emergency fund')
    expect(request).toHaveBeenCalledWith('/api/accounts/3', {
      method: 'PATCH',
      body: { nickname: 'Emergency fund' },
    })

    await api.deposit(3, { amount: 50, referenceId: 'DEP-1', description: 'Paycheck' })
    expect(request).toHaveBeenCalledWith('/api/accounts/3/deposits', {
      method: 'POST',
      body: { amount: 50, referenceId: 'DEP-1', description: 'Paycheck' },
    })

    await api.withdraw(3, { amount: 20, referenceId: 'WDR-1' })
    expect(request).toHaveBeenCalledWith('/api/accounts/3/withdrawals', {
      method: 'POST',
      body: { amount: 20, referenceId: 'WDR-1' },
    })

    await api.transfer({
      fromAccountId: 3,
      toAccountNumber: 'FNB1000000001',
      amount: 10,
      referenceId: 'TRF-1',
    })
    expect(request).toHaveBeenCalledWith('/api/transfers', {
      method: 'POST',
      body: {
        fromAccountId: 3,
        toAccountNumber: 'FNB1000000001',
        amount: 10,
        referenceId: 'TRF-1',
      },
    })
  })
})
