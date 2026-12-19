import type {
  AuthSessionResponse,
  BankAccount,
  Customer,
  HealthStatus,
  LedgerEntry,
  PoolDiagnostics,
  TransactionResponse,
} from '@/types/banking'

export function makeCustomer(overrides: Partial<Customer> = {}): Customer {
  return {
    id: 1,
    fullName: 'Grace Hopper',
    email: 'grace.hopper@example.com',
    pictureUrl: null,
    createdAt: '2026-12-15T10:30:00Z',
    lastLoginAt: '2026-12-18T09:00:00Z',
    ...overrides,
  }
}

export function makeBankAccount(overrides: Partial<BankAccount> = {}): BankAccount {
  return {
    id: 1,
    accountNumber: 'FNB1000000001',
    nickname: 'Everyday Checking',
    type: 'CHECKING',
    status: 'ACTIVE',
    currency: 'USD',
    balance: 0,
    createdAt: '2026-12-15T10:30:00Z',
    updatedAt: '2026-12-15T10:30:00Z',
    ...overrides,
  }
}

export function makeSession(overrides: Partial<AuthSessionResponse> = {}): AuthSessionResponse {
  const account = makeBankAccount()
  return {
    customer: makeCustomer(),
    defaultAccount: account,
    newCustomer: true,
    welcomeEmailQueued: true,
    ...overrides,
  }
}

export function makeLedgerEntry(overrides: Partial<LedgerEntry> = {}): LedgerEntry {
  return {
    id: 1,
    transactionId: 1,
    entryType: 'CREDIT',
    amount: 25,
    balanceAfter: 25,
    referenceId: 'UI-DEP-0',
    transactionType: 'DEPOSIT',
    description: 'Initial funding',
    createdAt: '2026-12-15T10:31:00Z',
    ...overrides,
  }
}

export function makeTransactionResponse(
  overrides: Partial<TransactionResponse> = {}
): TransactionResponse {
  return {
    receipt: {
      referenceId: 'UI-DEP-1',
      type: 'DEPOSIT',
      fromAccountId: null,
      fromAccountNumber: null,
      toAccountId: 1,
      toAccountNumber: 'FNB1000000001',
      amount: 50,
      currency: 'USD',
      description: 'Paycheck',
      fromBalanceAfter: null,
      toBalanceAfter: 50,
      createdAt: '2026-12-15T10:32:00Z',
    },
    replay: false,
    notificationQueued: true,
    ...overrides,
  }
}

export function makeHealthStatus(overrides: Partial<HealthStatus> = {}): HealthStatus {
  return {
    status: 'UP',
    service: 'fintech-banking-core',
    ...overrides,
  }
}

export function buildJwt(payload: Record<string, unknown>): string {
  const encodeBase64Url = (value: unknown) =>
    btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  return `${encodeBase64Url({ alg: 'RS256', typ: 'JWT' })}.${encodeBase64Url(payload)}.signature`
}

export function makePoolDiagnostics(overrides: Partial<PoolDiagnostics> = {}): PoolDiagnostics {
  return {
    tomcatMaxWorkerThreads: 20,
    hikariCP: {
      poolName: 'FintechBankingHikariPool',
      maximumPoolSize: 10,
      minimumIdle: 5,
      connectionTimeoutMs: 2000,
      activeConnections: 1,
    },
    asyncNotificationPool: {
      corePoolSize: 4,
      maxPoolSize: 8,
      activeThreads: 0,
      queuedTasks: 0,
    },
    ...overrides,
  }
}
