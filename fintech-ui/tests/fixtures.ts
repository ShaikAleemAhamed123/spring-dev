import { vi } from 'vitest'
import type { ExpenseApi } from '@/api/expenseApi'
import type { WalletApi } from '@/api/walletApi'
import type { Account, Expense } from '@/types/expense'
import type {
  HealthStatus,
  PoolDiagnostics,
  QueryBenchmarkResult,
  TransferApiResponse,
  WalletSummary,
} from '@/types/wallet'

export function makeAccount(overrides: Partial<Account> = {}): Account {
  return {
    id: 1,
    ownerName: 'Alice',
    accountType: 'CHECKING',
    balance: 1500,
    ...overrides,
  }
}

export function makeExpense(overrides: Partial<Expense> = {}): Expense {
  return {
    id: 10,
    title: 'Team Lunch',
    category: 'FOOD',
    amount: 42.5,
    createdAt: '2026-12-15T10:30:00Z',
    account: makeAccount(),
    ...overrides,
  }
}

export function makeWallet(overrides: Partial<WalletSummary> = {}): WalletSummary {
  return {
    id: 1,
    ownerCode: 'WAL-001',
    ownerName: 'Alice',
    balance: 2500,
    dailyLimit: 1000,
    entryCount: 4,
    ...overrides,
  }
}

export function makeBenchmarkResult(
  overrides: Partial<QueryBenchmarkResult> = {}
): QueryBenchmarkResult {
  return {
    strategy: 'JOIN_FETCH',
    preparedStatementsExecuted: 1,
    wallets: [
      makeWallet(),
      makeWallet({ id: 2, ownerCode: 'WAL-002', ownerName: 'Bob', balance: 1200, entryCount: 2 }),
    ],
    ...overrides,
  }
}

export function makePoolDiagnostics(overrides: Partial<PoolDiagnostics> = {}): PoolDiagnostics {
  return {
    tomcatMaxWorkerThreads: 200,
    hikariCP: {
      poolName: 'HikariPool-1',
      maximumPoolSize: 20,
      minimumIdle: 5,
      connectionTimeoutMs: 3000,
      activeConnections: 1,
    },
    asyncNotificationPool: {
      corePoolSize: 2,
      maxPoolSize: 4,
      activeThreads: 0,
      queuedTasks: 0,
    },
    ...overrides,
  }
}

export function makeHealthStatus(overrides: Partial<HealthStatus> = {}): HealthStatus {
  return {
    status: 'UP',
    service: 'mid-sde2-fintech-wallet',
    ...overrides,
  }
}

export function makeTransferResponse(
  overrides: Partial<TransferApiResponse> = {}
): TransferApiResponse {
  return {
    receipt: {
      referenceId: 'TXN-1001',
      fromWalletId: 1,
      toWalletId: 2,
      amount: 100,
      fromNewBalance: 2400,
      toNewBalance: 1300,
    },
    asyncNotificationDispatched: true,
    ...overrides,
  }
}

export function createMockExpenseApi(overrides: Partial<ExpenseApi> = {}): ExpenseApi {
  return {
    listAccounts: vi.fn().mockResolvedValue([makeAccount()]),
    createAccount: vi.fn().mockResolvedValue(makeAccount({ id: 2, ownerName: 'Charlie' })),
    deleteAccount: vi.fn().mockResolvedValue(undefined),
    listExpenses: vi.fn().mockResolvedValue([makeExpense()]),
    createExpense: vi.fn().mockResolvedValue(makeExpense({ id: 11, title: 'Coffee' })),
    deleteExpense: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

export function createMockWalletApi(overrides: Partial<WalletApi> = {}): WalletApi {
  return {
    getHealth: vi.fn().mockResolvedValue(makeHealthStatus()),
    listWallets: vi.fn().mockResolvedValue(makeBenchmarkResult()),
    transfer: vi.fn().mockResolvedValue(makeTransferResponse()),
    updateDailyLimit: vi
      .fn()
      .mockResolvedValue({ walletId: 1, dailyLimit: 2000, version: 2 }),
    getPoolDiagnostics: vi.fn().mockResolvedValue(makePoolDiagnostics()),
    ...overrides,
  }
}

export function buildJwt(payload: Record<string, unknown>): string {
  const encodeBase64Url = (value: unknown) =>
    btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  return `${encodeBase64Url({ alg: 'RS256', typ: 'JWT' })}.${encodeBase64Url(payload)}.signature`
}
