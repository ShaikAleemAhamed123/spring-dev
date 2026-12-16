import { describe, expect, it, vi } from 'vitest'
import { createWalletApi } from '@/api/walletApi'
import type { HttpClient } from '@/api/httpClient'

describe('createWalletApi', () => {
  function setup() {
    const request = vi.fn().mockResolvedValue({})
    const client: HttpClient = { request }
    return { api: createWalletApi(client), request }
  }

  it('routes query strategies, transfers, limit updates, and diagnostics accurately', async () => {
    const { api, request } = setup()

    await api.getHealth()
    expect(request).toHaveBeenCalledWith('/api/health')

    await api.listWallets()
    expect(request).toHaveBeenCalledWith('/api/wallets')

    await api.listWallets('ENTITY_GRAPH')
    expect(request).toHaveBeenCalledWith('/api/wallets/entity-graph-demo')

    await api.listWallets('N_PLUS_ONE_NAIVE')
    expect(request).toHaveBeenCalledWith('/api/wallets/n-plus-one-demo')

    await api.transfer({ fromWalletId: 1, toWalletId: 2, amount: 50, referenceId: 'TXN-1' })
    expect(request).toHaveBeenCalledWith('/api/transfers', {
      method: 'POST',
      body: { fromWalletId: 1, toWalletId: 2, amount: 50, referenceId: 'TXN-1' },
    })

    await api.updateDailyLimit(4, { dailyLimit: 2500 })
    expect(request).toHaveBeenCalledWith('/api/wallets/4/limit', {
      method: 'PATCH',
      body: { dailyLimit: 2500 },
    })

    await api.getPoolDiagnostics()
    expect(request).toHaveBeenCalledWith('/api/diagnostics/pools')
  })
})
