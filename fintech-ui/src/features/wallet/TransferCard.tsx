import { useState, type FormEvent } from 'react'
import { ArrowRightLeft, CheckCircle2 } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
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
import type { TransferApiResponse, TransferRequest, WalletSummary } from '@/types/wallet'

interface TransferCardProps {
  wallets: WalletSummary[]
  lastTransfer: TransferApiResponse | null
  busy: boolean
  onTransfer: (payload: TransferRequest) => Promise<TransferApiResponse | undefined>
}

function nextReferenceId() {
  return `TXN-${Date.now().toString().slice(-6)}`
}

export function TransferCard({ wallets, lastTransfer, busy, onTransfer }: TransferCardProps) {
  const [fromWalletId, setFromWalletId] = useState('')
  const [toWalletId, setToWalletId] = useState('')
  const [amount, setAmount] = useState('100.00')
  const [referenceId, setReferenceId] = useState(nextReferenceId)

  const effectiveFrom = fromWalletId || (wallets[0] ? String(wallets[0].id) : '')
  const effectiveTo = toWalletId || (wallets[1] ? String(wallets[1].id) : '')

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const fromId = Number.parseInt(effectiveFrom, 10)
    const toId = Number.parseInt(effectiveTo, 10)
    const parsedAmount = Number.parseFloat(amount)
    if (
      Number.isNaN(fromId) ||
      Number.isNaN(toId) ||
      Number.isNaN(parsedAmount) ||
      parsedAmount <= 0 ||
      !referenceId.trim()
    ) {
      return
    }
    const result = await onTransfer({
      fromWalletId: fromId,
      toWalletId: toId,
      amount: parsedAmount,
      referenceId: referenceId.trim(),
    })
    if (result) {
      setReferenceId(nextReferenceId())
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Transfer Funds</CardTitle>
        <CardDescription>
          Executes with PESSIMISTIC_WRITE ordering, REQUIRES_NEW audit log, and async receipt
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={handleSubmit} className="grid gap-3 sm:grid-cols-5 sm:items-end">
          <div className="space-y-1.5">
            <Label htmlFor="txn-from">From Wallet</Label>
            <Select value={effectiveFrom} onValueChange={setFromWalletId}>
              <SelectTrigger id="txn-from" className="w-full">
                <SelectValue placeholder="Source wallet" />
              </SelectTrigger>
              <SelectContent>
                {wallets.map((w) => (
                  <SelectItem key={w.id} value={String(w.id)}>
                    #{w.id} {w.ownerName} ({formatCurrency(w.balance)})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="txn-to">To Wallet</Label>
            <Select value={effectiveTo} onValueChange={setToWalletId}>
              <SelectTrigger id="txn-to" className="w-full">
                <SelectValue placeholder="Destination wallet" />
              </SelectTrigger>
              <SelectContent>
                {wallets.map((w) => (
                  <SelectItem key={w.id} value={String(w.id)}>
                    #{w.id} {w.ownerName} ({formatCurrency(w.balance)})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="txn-amount">Amount</Label>
            <Input
              id="txn-amount"
              type="number"
              step="0.01"
              min="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="txn-ref">Reference ID</Label>
            <Input
              id="txn-ref"
              value={referenceId}
              onChange={(e) => setReferenceId(e.target.value)}
              required
            />
          </div>
          <Button
            type="submit"
            disabled={busy || !effectiveFrom || !effectiveTo || !referenceId.trim()}
          >
            <ArrowRightLeft />
            Transfer
          </Button>
        </form>

        {lastTransfer && (
          <Alert>
            <CheckCircle2 />
            <AlertTitle>
              Transfer {lastTransfer.receipt.referenceId} completed (
              {formatCurrency(lastTransfer.receipt.amount)})
            </AlertTitle>
            <AlertDescription>
              Wallet #{lastTransfer.receipt.fromWalletId} balance:{' '}
              {formatCurrency(lastTransfer.receipt.fromNewBalance)} · Wallet #
              {lastTransfer.receipt.toWalletId} balance:{' '}
              {formatCurrency(lastTransfer.receipt.toNewBalance)} · Async notification:{' '}
              {lastTransfer.asyncNotificationDispatched ? 'dispatched' : 'skipped'}
            </AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  )
}
