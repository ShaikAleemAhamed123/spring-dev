export type AccountType = 'CHECKING' | 'SAVINGS'
export type AccountStatus = 'ACTIVE' | 'FROZEN' | 'CLOSED'

export interface Customer {
  id: number
  fullName: string
  email: string
  pictureUrl: string | null
  createdAt: string
  lastLoginAt: string
}

export interface BankAccount {
  id: number
  accountNumber: string
  nickname: string | null
  type: AccountType
  status: AccountStatus
  currency: string
  balance: number
  createdAt: string
  updatedAt: string
}

export interface AuthSessionResponse {
  customer: Customer
  defaultAccount: BankAccount | null
  newCustomer: boolean
  welcomeEmailQueued: boolean
}

export interface SessionRequest {
  fullName?: string
}

export interface OpenAccountRequest {
  type: AccountType
  currency: string
  initialDeposit: number
  nickname?: string
}

export interface AccountOpenResponse {
  account: BankAccount
  notificationQueued: boolean
}

export interface UpdateNicknameRequest {
  nickname: string
}

export interface TransactionRequest {
  amount: number
  referenceId?: string
  description?: string
}

export interface TransferRequest {
  fromAccountId: number
  toAccountNumber: string
  amount: number
  referenceId: string
  description?: string
}

export interface LedgerEntry {
  id: number
  transactionId: number
  entryType: 'DEBIT' | 'CREDIT'
  amount: number
  balanceAfter: number
  referenceId: string
  transactionType: string
  description: string | null
  createdAt: string
}

export interface TransactionReceipt {
  referenceId: string
  type: string
  fromAccountId: number | null
  fromAccountNumber: string | null
  toAccountId: number | null
  toAccountNumber: string | null
  amount: number
  currency: string
  description: string | null
  fromBalanceAfter: number | null
  toBalanceAfter: number | null
  createdAt: string
}

export interface TransactionResponse {
  receipt: TransactionReceipt
  replay: boolean
  notificationQueued: boolean
}

export interface HealthStatus {
  status: string
  service: string
}

export interface HikariPoolDiagnostics {
  poolName: string
  maximumPoolSize: number
  minimumIdle: number
  connectionTimeoutMs: number
  activeConnections?: number
  idleConnections?: number
  totalConnections?: number
  threadsAwaitingConnection?: number
}

export interface AsyncPoolDiagnostics {
  corePoolSize: number
  maxPoolSize: number
  activeThreads: number
  queuedTasks: number
}

export interface PoolDiagnostics {
  tomcatMaxWorkerThreads: number
  hikariCP?: HikariPoolDiagnostics
  asyncNotificationPool: AsyncPoolDiagnostics
}
