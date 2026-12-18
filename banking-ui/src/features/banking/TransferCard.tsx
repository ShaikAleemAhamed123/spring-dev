import { useState, type FormEvent } from 'react'
import { ArrowRightLeft } from 'lucide-react'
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
import type { BankAccount, TransactionResponse, TransferRequest } from '@/types/banking'

interface TransferCardProps {
  accounts: BankAccount[]
  busy: boolean
  onTransfer: (
    fromAccountId: number,
    payload: TransferRequest
  ) => Promise<TransactionResponse | undefined>
}

function nextTransferReference() {
  return `TRF-${Date.now().toString().slice(-6)}`
}

export function TransferCard({ accounts, busy, onTransfer }: TransferCardProps) {
  const [fromAccountId, setFromAccountId] = useState('')
  const [toAccountNumber, setToAccountNumber] = useState('')
  const [amount, setAmount] = useState('10.00')
  const [referenceId, setReferenceId] = useState(nextTransferReference)
  const [description, setDescription] = useState('')

  const effectiveFrom =
    fromAccountId && accounts.some((account) => String(account.id) === fromAccountId)
      ? fromAccountId
      : accounts[0]
        ? String(accounts[0].id)
        : ''

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const fromId = Number.parseInt(effectiveFrom, 10)
    const parsedAmount = Number.parseFloat(amount)
    if (
      Number.isNaN(fromId) ||
      !toAccountNumber.trim() ||
      Number.isNaN(parsedAmount) ||
      parsedAmount <= 0 ||
      !referenceId.trim()
    ) {
      return
    }
    const result = await onTransfer(fromId, {
      fromAccountId: fromId,
      toAccountNumber: toAccountNumber.trim().toUpperCase(),
      amount: parsedAmount,
      referenceId: referenceId.trim(),
      description: description.trim() || undefined,
    })
    if (result) {
      setReferenceId(nextTransferReference())
      setDescription('')
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Transfer Funds</CardTitle>
        <CardDescription>
          Ascending-ID PESSIMISTIC_WRITE locks, double-entry ledger, and debit/credit alerts
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="tr-from">From Account</Label>
            <Select value={effectiveFrom} onValueChange={setFromAccountId}>
              <SelectTrigger id="tr-from" className="w-full">
                <SelectValue placeholder="Source account" />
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
            <Label htmlFor="tr-to">Destination Account Number</Label>
            <Input
              id="tr-to"
              value={toAccountNumber}
              onChange={(event) => setToAccountNumber(event.target.value)}
              placeholder="FNB1234567890"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tr-amount">Transfer Amount</Label>
            <Input
              id="tr-amount"
              type="number"
              step="0.01"
              min="0.01"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tr-reference">Transfer Reference ID</Label>
            <Input
              id="tr-reference"
              value={referenceId}
              onChange={(event) => setReferenceId(event.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="tr-description">Transfer Description</Label>
            <Input
              id="tr-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Rent split, savings sweep..."
            />
          </div>
          <div className="sm:col-span-2">
            <Button
              type="submit"
              disabled={
                busy ||
                !effectiveFrom ||
                !toAccountNumber.trim() ||
                !referenceId.trim() ||
                !amount
              }
            >
              <ArrowRightLeft />
              Transfer
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
