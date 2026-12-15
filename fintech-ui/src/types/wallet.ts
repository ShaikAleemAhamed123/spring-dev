export type QueryStrategy = 'JOIN_FETCH' | 'ENTITY_GRAPH' | 'N_PLUS_ONE_NAIVE'

export interface WalletSummary {
  id: number
  ownerCode: string
  ownerName: string
  balance: number
  dailyLimit: number
  entryCount: number
}

export interface QueryBenchmarkResult {
  strategy: QueryStrategy | string
  preparedStatementsExecuted: number
  wallets: WalletSummary[]
}

export interface TransferRequest {
  fromWalletId: number
  toWalletId: number
  amount: number
  referenceId: string
}

export interface TransferReceipt {
  referenceId: string
  fromWalletId: number
  toWalletId: number
  amount: number
  fromNewBalance: number
  toNewBalance: number
}

export interface TransferApiResponse {
  receipt: TransferReceipt
  asyncNotificationDispatched: boolean
}

export interface UpdateLimitRequest {
  dailyLimit: number
}

export interface LimitUpdateResponse {
  walletId: number
  dailyLimit: number
  version: number
}

export interface HikariDiagnostics {
  poolName: string
  maximumPoolSize: number
  minimumIdle: number
  connectionTimeoutMs: number
  activeConnections?: number
  idleConnections?: number
  totalConnections?: number
  threadsAwaitingConnection?: number
}

export interface PoolDiagnostics {
  tomcatMaxWorkerThreads: number
  hikariCP?: HikariDiagnostics
  asyncNotificationPool: {
    corePoolSize: number
    maxPoolSize: number
    activeThreads: number
    queuedTasks: number
  }
}

export interface HealthStatus {
  status: string
  service: string
}
