import { useMemo, useState, type FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatCurrency, formatDateTime } from '@/lib/format'
import type { Account, CreateExpenseRequest, Expense } from '@/types/expense'

const ALL_CATEGORIES = '__ALL__'
const PRESET_CATEGORIES = ['FOOD', 'INFRASTRUCTURE', 'FINANCE', 'EQUIPMENT', 'TRAVEL']

interface ExpensesCardProps {
  accounts: Account[]
  expenses: Expense[]
  categoryFilter: string
  onCategoryFilterChange: (category: string) => void
  busy: boolean
  onCreate: (payload: CreateExpenseRequest) => Promise<unknown>
  onDelete: (id: number) => Promise<void>
}

export function ExpensesCard({
  accounts,
  expenses,
  categoryFilter,
  onCategoryFilterChange,
  busy,
  onCreate,
  onDelete,
}: ExpensesCardProps) {
  const [accountId, setAccountId] = useState('')
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('FOOD')
  const [amount, setAmount] = useState('')

  const effectiveAccountId = accountId || (accounts[0] ? String(accounts[0].id) : '')

  const filterCategories = useMemo(() => {
    const unique = new Set(PRESET_CATEGORIES)
    for (const exp of expenses) {
      if (exp.category) {
        unique.add(exp.category.toUpperCase())
      }
    }
    return Array.from(unique).sort()
  }, [expenses])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const parsedAccountId = Number.parseInt(effectiveAccountId, 10)
    const parsedAmount = Number.parseFloat(amount)
    if (
      Number.isNaN(parsedAccountId) ||
      !title.trim() ||
      !category.trim() ||
      Number.isNaN(parsedAmount) ||
      parsedAmount <= 0
    ) {
      return
    }
    const created = await onCreate({
      accountId: parsedAccountId,
      title: title.trim(),
      category: category.trim().toUpperCase(),
      amount: parsedAmount,
    })
    if (created) {
      setTitle('')
      setAmount('')
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Expenses</CardTitle>
        <CardDescription>Recording an expense deducts from the selected account</CardDescription>
        <CardAction>
          <Select
            value={categoryFilter || ALL_CATEGORIES}
            onValueChange={(value) => onCategoryFilterChange(value === ALL_CATEGORIES ? '' : value)}
          >
            <SelectTrigger aria-label="Filter by category" className="w-44">
              <SelectValue placeholder="All categories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_CATEGORIES}>All categories</SelectItem>
              {filterCategories.map((cat) => (
                <SelectItem key={cat} value={cat}>
                  {cat}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={handleSubmit} className="grid gap-3 sm:grid-cols-5 sm:items-end">
          <div className="space-y-1.5">
            <Label htmlFor="exp-account">Account</Label>
            <Select value={effectiveAccountId} onValueChange={setAccountId}>
              <SelectTrigger id="exp-account" className="w-full">
                <SelectValue placeholder="Select account" />
              </SelectTrigger>
              <SelectContent>
                {accounts.map((acc) => (
                  <SelectItem key={acc.id} value={String(acc.id)}>
                    #{acc.id} {acc.ownerName} ({formatCurrency(acc.balance)})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="exp-title">Title</Label>
            <Input
              id="exp-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Team Lunch"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="exp-category">Category</Label>
            <Input
              id="exp-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="FOOD"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="exp-amount">Amount</Label>
            <Input
              id="exp-amount"
              type="number"
              step="0.01"
              min="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="45.00"
              required
            />
          </div>
          <Button type="submit" disabled={busy || !effectiveAccountId || !title.trim() || !amount}>
            <Plus />
            Record Expense
          </Button>
        </form>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Title</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Account</TableHead>
              <TableHead>Created</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead className="w-12 text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {expenses.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground">
                  No expenses found.
                </TableCell>
              </TableRow>
            ) : (
              expenses.map((expense) => (
                <TableRow key={expense.id}>
                  <TableCell className="font-medium">{expense.title}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{expense.category}</Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {expense.account ? `#${expense.account.id} ${expense.account.ownerName}` : '—'}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatDateTime(expense.createdAt)}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {formatCurrency(expense.amount)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      disabled={busy}
                      aria-label={`Delete expense ${expense.title}`}
                      onClick={() => void onDelete(expense.id)}
                    >
                      <Trash2 />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
