import type { HttpClient } from '@/api/httpClient'
import type {
  Account,
  CreateAccountRequest,
  CreateExpenseRequest,
  Expense,
} from '@/types/expense'

export interface ExpenseApi {
  listAccounts(): Promise<Account[]>
  createAccount(payload: CreateAccountRequest): Promise<Account>
  deleteAccount(id: number): Promise<void>
  listExpenses(category?: string): Promise<Expense[]>
  createExpense(payload: CreateExpenseRequest): Promise<Expense>
  deleteExpense(id: number): Promise<void>
}

export function createExpenseApi(client: HttpClient): ExpenseApi {
  return {
    listAccounts: () => client.request<Account[]>('/api/accounts'),
    createAccount: (payload) =>
      client.request<Account>('/api/accounts', { method: 'POST', body: payload }),
    deleteAccount: (id) =>
      client.request<void>(`/api/accounts/${id}`, { method: 'DELETE' }),
    listExpenses: (category) => {
      const query = category ? `?category=${encodeURIComponent(category)}` : ''
      return client.request<Expense[]>(`/api/expenses${query}`)
    },
    createExpense: (payload) =>
      client.request<Expense>('/api/expenses', { method: 'POST', body: payload }),
    deleteExpense: (id) =>
      client.request<void>(`/api/expenses/${id}`, { method: 'DELETE' }),
  }
}
