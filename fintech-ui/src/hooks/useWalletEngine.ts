import { useCallback, useEffect, useState } from 'react'
import type { WalletApi } from '@/api/walletApi'
import { useAsyncAction } from '@/hooks/useAsyncAction'
import type {
  HealthStatus,
  PoolDiagnostics,
  QueryBenchmarkResult,
  QueryStrategy,
  TransferApiResponse,
  TransferRequest,
} from '@/types/wallet'

export function useWalletEngine(api: WalletApi) {
  const [strategy, setStrategy] = useState<QueryStrategy>('JOIN_FETCH')
  const [walletData, setWalletData] = useState<QueryBenchmarkResult | null>(null)
  const [diagnostics, setDiagnostics] = useState<PoolDiagnostics | null>(null)
  const [health, setHealth] = useState<HealthStatus | null>(null)
  const [lastTransfer, setLastTransfer] = useState<TransferApiResponse | null>(null)
  const { busy, error, clearError, run } = useAsyncAction()

  const refresh = useCallback(
    (activeStrategy = strategy) =>
      run(async () => {
        const [nextHealth, nextWallets, nextDiagnostics] = await Promise.all([
          api.getHealth(),
          api.listWallets(activeStrategy),
          api.getPoolDiagnostics(),
        ])
        setHealth(nextHealth)
        setWalletData(nextWallets)
        setDiagnostics(nextDiagnostics)
      }),
    [api, run, strategy]
  )

  useEffect(() => {
    void refresh(strategy)
  }, [refresh, strategy])

  const executeTransfer = useCallback(
    async (payload: TransferRequest) => {
      const response = await run(() => api.transfer(payload))
      if (response) {
        setLastTransfer(response)
        await refresh()
      }
      return response
    },
    [api, refresh, run]
  )

  const updateDailyLimit = useCallback(
    async (walletId: number, dailyLimit: number) => {
      const updated = await run(() => api.updateDailyLimit(walletId, { dailyLimit }))
      if (updated) {
        await refresh()
      }
      return updated
    },
    [api, refresh, run]
  )

  return {
    strategy,
    setStrategy,
    walletData,
    diagnostics,
    health,
    lastTransfer,
    busy,
    error,
    clearError,
    refresh,
    executeTransfer,
    updateDailyLimit,
  }
}
