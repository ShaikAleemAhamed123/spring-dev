import { useCallback, useEffect, useState } from 'react'
import type { ExpenseApi } from '@/api/expenseApi'
import { useAsyncAction } from '@/hooks/useAsyncAction'
import type {
  Account,
  CreateAccountRequest,
  CreateExpenseRequest,
  Expense,
} from '@/types/expense'

export function useExpenseTracker(api: ExpenseApi) {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [categoryFilter, setCategoryFilter] = useState<string>('')
  const { busy, error, clearError, run } = useAsyncAction()

  const refresh = useCallback(
    (category = categoryFilter) =>
      run(async () => {
        const [nextAccounts, nextExpenses] = await Promise.all([
          api.listAccounts(),
          api.listExpenses(category || undefined),
        ])
        setAccounts(nextAccounts)
        setExpenses(nextExpenses)
      }),
    [api, categoryFilter, run]
  )

  useEffect(() => {
    void refresh(categoryFilter)
  }, [refresh, categoryFilter])

  const createAccount = useCallback(
    async (payload: CreateAccountRequest) => {
      const created = await run(() => api.createAccount(payload))
      if (created) {
        await refresh()
      }
      return created
    },
    [api, refresh, run]
  )

  const deleteAccount = useCallback(
    async (id: number) => {
      await run(async () => {
        await api.deleteAccount(id)
        const [nextAccounts, nextExpenses] = await Promise.all([
          api.listAccounts(),
          api.listExpenses(categoryFilter || undefined),
        ])
        setAccounts(nextAccounts)
        setExpenses(nextExpenses)
      })
    },
    [api, categoryFilter, run]
  )

  const createExpense = useCallback(
    async (payload: CreateExpenseRequest) => {
      const created = await run(() => api.createExpense(payload))
      if (created) {
        await refresh()
      }
      return created
    },
    [api, refresh, run]
  )

  const deleteExpense = useCallback(
    async (id: number) => {
      await run(async () => {
        await api.deleteExpense(id)
        const [nextAccounts, nextExpenses] = await Promise.all([
          api.listAccounts(),
          api.listExpenses(categoryFilter || undefined),
        ])
        setAccounts(nextAccounts)
        setExpenses(nextExpenses)
      })
    },
    [api, categoryFilter, run]
  )

  return {
    accounts,
    expenses,
    categoryFilter,
    setCategoryFilter,
    busy,
    error,
    clearError,
    refresh,
    createAccount,
    deleteAccount,
    createExpense,
    deleteExpense,
  }
}
