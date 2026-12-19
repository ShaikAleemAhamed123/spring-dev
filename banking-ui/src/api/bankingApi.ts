import type { HttpClient } from '@/api/httpClient'
import type {
  AccountOpenResponse,
  AuthSessionResponse,
  BankAccount,
  Customer,
  HealthStatus,
  LedgerEntry,
  OpenAccountRequest,
  PoolDiagnostics,
  SessionRequest,
  TransactionRequest,
  TransactionResponse,
  TransferRequest,
} from '@/types/banking'

export interface BankingApi {
  establishSession(payload?: SessionRequest): Promise<AuthSessionResponse>
  getMe(): Promise<Customer>
  getHealth(): Promise<HealthStatus>
  getPoolDiagnostics(): Promise<PoolDiagnostics>
  listAccounts(): Promise<BankAccount[]>
  openAccount(payload: OpenAccountRequest): Promise<AccountOpenResponse>
  getAccount(accountId: number): Promise<BankAccount>
  updateNickname(accountId: number, nickname: string): Promise<BankAccount>
  listTransactions(accountId: number): Promise<LedgerEntry[]>
  deposit(accountId: number, payload: TransactionRequest): Promise<TransactionResponse>
  withdraw(accountId: number, payload: TransactionRequest): Promise<TransactionResponse>
  transfer(payload: TransferRequest): Promise<TransactionResponse>
}

export function createBankingApi(client: HttpClient): BankingApi {
  return {
    establishSession: (payload = {}) => {
      const fullName = payload.fullName?.trim()
      return client.request<AuthSessionResponse>('/api/auth/session', {
        method: 'POST',
        body: fullName ? { fullName } : {},
      })
    },
    getMe: () => client.request<Customer>('/api/auth/me'),
    getHealth: () => client.request<HealthStatus>('/api/health'),
    getPoolDiagnostics: () => client.request<PoolDiagnostics>('/api/diagnostics/pools'),
    listAccounts: () => client.request<BankAccount[]>('/api/accounts'),
    openAccount: (payload) =>
      client.request<AccountOpenResponse>('/api/accounts', { method: 'POST', body: payload }),
    getAccount: (accountId) => client.request<BankAccount>(`/api/accounts/${accountId}`),
    updateNickname: (accountId, nickname) =>
      client.request<BankAccount>(`/api/accounts/${accountId}`, {
        method: 'PATCH',
        body: { nickname },
      }),
    listTransactions: (accountId) =>
      client.request<LedgerEntry[]>(`/api/accounts/${accountId}/transactions`),
    deposit: (accountId, payload) =>
      client.request<TransactionResponse>(`/api/accounts/${accountId}/deposits`, {
        method: 'POST',
        body: payload,
      }),
    withdraw: (accountId, payload) =>
      client.request<TransactionResponse>(`/api/accounts/${accountId}/withdrawals`, {
        method: 'POST',
        body: payload,
      }),
    transfer: (payload) =>
      client.request<TransactionResponse>('/api/transfers', { method: 'POST', body: payload }),
  }
}
