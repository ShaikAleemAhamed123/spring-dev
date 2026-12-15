import { RefreshCw } from 'lucide-react'
import type { ExpenseApi } from '@/api/expenseApi'
import { ProblemDetailAlert } from '@/components/ProblemDetailAlert'
import { Button } from '@/components/ui/button'
import { AccountsCard } from '@/features/expense/AccountsCard'
import { ExpensesCard } from '@/features/expense/ExpensesCard'
import { useExpenseTracker } from '@/hooks/useExpenseTracker'

interface ExpenseTrackerViewProps {
  api: ExpenseApi
}

export function ExpenseTrackerView({ api }: ExpenseTrackerViewProps) {
  const {
    accounts,
    expenses,
    categoryFilter,
    setCategoryFilter,
    busy,
    error,
    refresh,
    createAccount,
    deleteAccount,
    createExpense,
    deleteExpense,
  } = useExpenseTracker(api)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">Expense Tracker (Port 8081)</h2>
          <p className="text-sm text-muted-foreground">
            Account and expense CRUD backed by 01-junior-expense-tracker
          </p>
        </div>
        <Button variant="outline" size="sm" disabled={busy} onClick={() => void refresh()}>
          <RefreshCw className={busy ? 'animate-spin' : undefined} />
          Refresh
        </Button>
      </div>

      <ProblemDetailAlert error={error} serviceName="Expense Tracker" />

      <AccountsCard
        accounts={accounts}
        busy={busy}
        onCreate={createAccount}
        onDelete={deleteAccount}
      />

      <ExpensesCard
        accounts={accounts}
        expenses={expenses}
        categoryFilter={categoryFilter}
        onCategoryFilterChange={setCategoryFilter}
        busy={busy}
        onCreate={createExpense}
        onDelete={deleteExpense}
      />
    </div>
  )
}
