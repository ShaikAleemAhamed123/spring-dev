import { RefreshCw } from 'lucide-react'
import type { BankingApi } from '@/api/bankingApi'
import { ProblemDetailAlert } from '@/components/ProblemDetailAlert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { AccountOperationsCard } from '@/features/banking/AccountOperationsCard'
import { AccountsCard } from '@/features/banking/AccountsCard'
import { DiagnosticsCard } from '@/features/banking/DiagnosticsCard'
import { LedgerCard } from '@/features/banking/LedgerCard'
import { LastTransactionAlert, SessionCard } from '@/features/banking/SessionCard'
import { TransferCard } from '@/features/banking/TransferCard'
import { useBankingConsole } from '@/hooks/useBankingConsole'

interface BankingConsoleViewProps {
  api: BankingApi
}

export function BankingConsoleView({ api }: BankingConsoleViewProps) {
  const {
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
  } = useBankingConsole(api)

  const selectedAccount = accounts.find((account) => account.id === selectedAccountId) ?? null

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold">Banking Core (Port 8083)</h2>
            {health && <Badge variant="secondary">{health.status}</Badge>}
          </div>
          <p className="text-sm text-muted-foreground">
            Accounts, balances, deposits, withdrawals, transfers, ledger and mail notifications
          </p>
        </div>
        <Button variant="outline" size="sm" disabled={busy} onClick={() => void refresh()}>
          <RefreshCw className={busy ? 'animate-spin' : undefined} />
          Refresh
        </Button>
      </div>

      <ProblemDetailAlert error={error} serviceName="Banking Core" />

      {session && <SessionCard session={session} health={health} />}

      {lastTransaction && (
        <LastTransactionAlert
          label={lastTransaction.label}
          response={lastTransaction.response}
        />
      )}

      <AccountsCard
        accounts={accounts}
        selectedAccountId={selectedAccountId}
        busy={busy}
        onSelect={selectAccount}
        onOpen={openAccount}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <AccountOperationsCard
          accounts={accounts}
          busy={busy}
          onDeposit={deposit}
          onWithdraw={withdraw}
        />
        <TransferCard accounts={accounts} busy={busy} onTransfer={transfer} />
      </div>

      <LedgerCard account={selectedAccount} entries={ledger} />
      <DiagnosticsCard diagnostics={diagnostics} />
    </div>
  )
}
