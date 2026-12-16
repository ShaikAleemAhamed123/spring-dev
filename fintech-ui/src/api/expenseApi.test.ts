import { describe, expect, it, vi } from 'vitest'
import { createExpenseApi } from '@/api/expenseApi'
import type { HttpClient } from '@/api/httpClient'

describe('createExpenseApi', () => {
  function setup() {
    const request = vi.fn().mockResolvedValue([])
    const client: HttpClient = { request }
    return { api: createExpenseApi(client), request }
  }

  it('calls expected endpoints and encodes category query filters', async () => {
    const { api, request } = setup()

    await api.listAccounts()
    expect(request).toHaveBeenCalledWith('/api/accounts')

    await api.createAccount({ ownerName: 'Alice', accountType: 'SAVINGS', balance: 500 })
    expect(request).toHaveBeenCalledWith('/api/accounts', {
      method: 'POST',
      body: { ownerName: 'Alice', accountType: 'SAVINGS', balance: 500 },
    })

    await api.listExpenses()
    expect(request).toHaveBeenCalledWith('/api/expenses')

    await api.listExpenses('FOOD & DRINKS')
    expect(request).toHaveBeenCalledWith('/api/expenses?category=FOOD%20%26%20DRINKS')

    await api.createExpense({ accountId: 1, title: 'Lunch', category: 'FOOD', amount: 15 })
    expect(request).toHaveBeenCalledWith('/api/expenses', {
      method: 'POST',
      body: { accountId: 1, title: 'Lunch', category: 'FOOD', amount: 15 },
    })

    await api.deleteExpense(7)
    expect(request).toHaveBeenCalledWith('/api/expenses/7', { method: 'DELETE' })

    await api.deleteAccount(3)
    expect(request).toHaveBeenCalledWith('/api/accounts/3', { method: 'DELETE' })
  })
})
