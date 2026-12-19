import { useCallback, useEffect, useState } from 'react'
import type { BankingApi } from '@/api/bankingApi'
import { useAsyncAction } from '@/hooks/useAsyncAction'
import type {
  AccountOpenResponse,
  AuthSessionResponse,
  BankAccount,
  HealthStatus,
  LedgerEntry,
  OpenAccountRequest,
  PoolDiagnostics,
  TransactionRequest,
  TransactionResponse,
  TransferRequest,
} from '@/types/banking'

export interface CompletedTransaction {
  label: string
  response: TransactionResponse
}

export function useBankingConsole(api: BankingApi) {
  const [session, setSession] = useState<AuthSessionResponse | null>(null)
  const [accounts, setAccounts] = useState<BankAccount[]>([])
  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(null)
  const [ledger, setLedger] = useState<LedgerEntry[]>([])
  const [diagnostics, setDiagnostics] = useState<PoolDiagnostics | null>(null)
  const [health, setHealth] = useState<HealthStatus | null>(null)
  const [lastTransaction, setLastTransaction] = useState<CompletedTransaction | null>(null)
  const { busy, error, run } = useAsyncAction()

  const loadLedger = useCallback(
    async (accountId: number | null) => {
      if (accountId == null) {
        setLedger([])
        return
      }
      setLedger(await api.listTransactions(accountId))
    },
    [api]
  )

  const reload = useCallback(
    async (preferredAccountId?: number | null) => {
      const [nextAccounts, nextDiagnostics] = await Promise.all([
        api.listAccounts(),
        api.getPoolDiagnostics(),
      ])
      setAccounts(nextAccounts)
      setDiagnostics(nextDiagnostics)
      const candidate = preferredAccountId ?? selectedAccountId
      const targetId =
        candidate != null && nextAccounts.some((account) => account.id === candidate)
          ? candidate
          : (nextAccounts[0]?.id ?? null)
      setSelectedAccountId(targetId)
      await loadLedger(targetId)
    },
    [api, loadLedger, selectedAccountId]
  )

  const bootstrap = useCallback(
    () =>
      run(async () => {
        const nextSession = await api.establishSession()
        setSession(nextSession)
        const [nextAccounts, nextDiagnostics, nextHealth] = await Promise.all([
          api.listAccounts(),
          api.getPoolDiagnostics(),
          api.getHealth(),
        ])
        setAccounts(nextAccounts)
        setDiagnostics(nextDiagnostics)
        setHealth(nextHealth)
        const defaultId = nextSession.defaultAccount?.id
        const targetId =
          defaultId != null && nextAccounts.some((account) => account.id === defaultId)
            ? defaultId
            : (nextAccounts[0]?.id ?? null)
        setSelectedAccountId(targetId)
        await loadLedger(targetId)
      }),
    [api, loadLedger, run]
  )

  useEffect(() => {
    void bootstrap()
  }, [bootstrap])

  const refresh = useCallback(() => run(() => reload()), [reload, run])

  const selectAccount = useCallback(
    (accountId: number) => {
      setSelectedAccountId(accountId)
      void run(() => loadLedger(accountId))
    },
    [loadLedger, run]
  )

  const openAccount = useCallback(
    (payload: OpenAccountRequest) =>
      run(async () => {
        const opened: AccountOpenResponse = await api.openAccount(payload)
        setLastTransaction(null)
        await reload(opened.account.id)
        return opened
      }),
    [api, reload, run]
  )

  const deposit = useCallback(
    (accountId: number, payload: TransactionRequest) =>
      run(async () => {
        const response = await api.deposit(accountId, payload)
        setLastTransaction({ label: 'Deposit', response })
        await reload(accountId)
        return response
      }),
    [api, reload, run]
  )

  const withdraw = useCallback(
    (accountId: number, payload: TransactionRequest) =>
      run(async () => {
        const response = await api.withdraw(accountId, payload)
        setLastTransaction({ label: 'Withdrawal', response })
        await reload(accountId)
        return response
      }),
    [api, reload, run]
  )

  const transfer = useCallback(
    (fromAccountId: number, payload: TransferRequest) =>
      run(async () => {
        const response = await api.transfer(payload)
        setLastTransaction({ label: 'Transfer', response })
        await reload(fromAccountId)
        return response
      }),
    [api, reload, run]
  )

  const updateNickname = useCallback(
    (accountId: number, nickname: string) =>
      run(async () => {
        const updated = await api.updateNickname(accountId, nickname)
        await reload(accountId)
        return updated
      }),
    [api, reload, run]
  )

  return {
    session,
    accounts,
    selectedAccountId,
    ledger,
    diagnostics,
    health,
    lastTransaction,
    busy,
    error,
    refresh,
    selectAccount,
    openAccount,
    deposit,
    withdraw,
    transfer,
    updateNickname,
  }
}
