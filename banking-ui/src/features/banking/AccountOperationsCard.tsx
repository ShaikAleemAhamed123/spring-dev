import { useState, type FormEvent } from 'react'
import { ArrowDownToLine, ArrowUpFromLine } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Card,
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
import { formatCurrency } from '@/lib/format'
import type { BankAccount, TransactionRequest, TransactionResponse } from '@/types/banking'

interface AccountOperationsCardProps {
  accounts: BankAccount[]
  busy: boolean
  onDeposit: (
    accountId: number,
    payload: TransactionRequest
  ) => Promise<TransactionResponse | undefined>
  onWithdraw: (
    accountId: number,
    payload: TransactionRequest
  ) => Promise<TransactionResponse | undefined>
}

function nextReferenceId(prefix: string) {
  return `${prefix}-${Date.now().toString().slice(-6)}`
}

export function AccountOperationsCard({
  accounts,
  busy,
  onDeposit,
  onWithdraw,
}: AccountOperationsCardProps) {
  const [accountId, setAccountId] = useState('')
  const [amount, setAmount] = useState('25.00')
  const [referenceId, setReferenceId] = useState('')
  const [description, setDescription] = useState('')

  const effectiveAccountId = accountId || (accounts[0] ? String(accounts[0].id) : '')

  function buildPayload(fallbackPrefix: string): TransactionRequest | null {
    const parsedAmount = Number.parseFloat(amount)
    if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      return null
    }
    const reference = referenceId.trim() || nextReferenceId(fallbackPrefix)
    return {
      amount: parsedAmount,
      referenceId: reference,
      description: description.trim() || undefined,
    }
  }

  async function handleDeposit(event: FormEvent) {
    event.preventDefault()
    const parsedAccountId = Number.parseInt(effectiveAccountId, 10)
    const payload = buildPayload('DEP')
    if (Number.isNaN(parsedAccountId) || !payload) {
      return
    }
    const result = await onDeposit(parsedAccountId, payload)
    if (result) {
      setReferenceId('')
      setDescription('')
    }
  }

  async function handleWithdraw() {
    const parsedAccountId = Number.parseInt(effectiveAccountId, 10)
    const payload = buildPayload('WDR')
    if (Number.isNaN(parsedAccountId) || !payload) {
      return
    }
    const result = await onWithdraw(parsedAccountId, payload)
    if (result) {
      setReferenceId('')
      setDescription('')
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Deposit & Withdraw</CardTitle>
        <CardDescription>
          Row-locked balance mutations with idempotent reference IDs and async email receipts
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleDeposit} className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="op-account">Operation Account</Label>
            <Select value={effectiveAccountId} onValueChange={setAccountId}>
              <SelectTrigger id="op-account" className="w-full">
                <SelectValue placeholder="Select account" />
              </SelectTrigger>
              <SelectContent>
                {accounts.map((account) => (
                  <SelectItem key={account.id} value={String(account.id)}>
                    {account.accountNumber} ({formatCurrency(account.balance, account.currency)})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="op-amount">Amount</Label>
            <Input
              id="op-amount"
              type="number"
              step="0.01"
              min="0.01"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="op-reference">Reference ID</Label>
            <Input
              id="op-reference"
              value={referenceId}
              onChange={(event) => setReferenceId(event.target.value)}
              placeholder="Leave blank to generate"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="op-description">Description</Label>
            <Input
              id="op-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Paycheck, rent, cash..."
            />
          </div>
          <div className="flex gap-2 sm:col-span-2">
            <Button type="submit" disabled={busy || !effectiveAccountId}>
              <ArrowDownToLine />
              Deposit
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy || !effectiveAccountId}
              onClick={() => void handleWithdraw()}
            >
              <ArrowUpFromLine />
              Withdraw
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
