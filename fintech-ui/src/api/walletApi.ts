import type { HttpClient } from '@/api/httpClient'
import type {
  HealthStatus,
  LimitUpdateResponse,
  PoolDiagnostics,
  QueryBenchmarkResult,
  QueryStrategy,
  TransferApiResponse,
  TransferRequest,
  UpdateLimitRequest,
} from '@/types/wallet'

const STRATEGY_PATHS: Record<QueryStrategy, string> = {
  JOIN_FETCH: '/api/wallets',
  ENTITY_GRAPH: '/api/wallets/entity-graph-demo',
  N_PLUS_ONE_NAIVE: '/api/wallets/n-plus-one-demo',
}

export interface WalletApi {
  getHealth(): Promise<HealthStatus>
  listWallets(strategy?: QueryStrategy): Promise<QueryBenchmarkResult>
  transfer(payload: TransferRequest): Promise<TransferApiResponse>
  updateDailyLimit(walletId: number, payload: UpdateLimitRequest): Promise<LimitUpdateResponse>
  getPoolDiagnostics(): Promise<PoolDiagnostics>
}

export function createWalletApi(client: HttpClient): WalletApi {
  return {
    getHealth: () => client.request<HealthStatus>('/api/health'),
    listWallets: (strategy = 'JOIN_FETCH') =>
      client.request<QueryBenchmarkResult>(STRATEGY_PATHS[strategy]),
    transfer: (payload) =>
      client.request<TransferApiResponse>('/api/transfers', { method: 'POST', body: payload }),
    updateDailyLimit: (walletId, payload) =>
      client.request<LimitUpdateResponse>(`/api/wallets/${walletId}/limit`, {
        method: 'PATCH',
        body: payload,
      }),
    getPoolDiagnostics: () => client.request<PoolDiagnostics>('/api/diagnostics/pools'),
  }
}
