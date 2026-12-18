import { useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatCurrency } from '@/lib/format'
import type { AccountOpenResponse, AccountType, BankAccount, OpenAccountRequest } from '@/types/banking'

interface AccountsCardProps {
  accounts: BankAccount[]
  selectedAccountId: number | null
  busy: boolean
  onSelect: (accountId: number) => void
  onOpen: (payload: OpenAccountRequest) => Promise<AccountOpenResponse | undefined>
}

export function AccountsCard({
  accounts,
  selectedAccountId,
  busy,
  onSelect,
  onOpen,
}: AccountsCardProps) {
  const [accountType, setAccountType] = useState<AccountType>('SAVINGS')
  const [currency, setCurrency] = useState('USD')
  const [initialDeposit, setInitialDeposit] = useState('0.00')
  const [nickname, setNickname] = useState('')

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const parsedDeposit = initialDeposit.trim() === '' ? 0 : Number.parseFloat(initialDeposit)
    if (currency.trim().length !== 3 || Number.isNaN(parsedDeposit) || parsedDeposit < 0) {
      return
    }
    const opened = await onOpen({
      type: accountType,
      currency: currency.trim().toUpperCase(),
      initialDeposit: parsedDeposit,
      nickname: nickname.trim() || undefined,
    })
    if (opened) {
      setNickname('')
      setInitialDeposit('0.00')
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Bank Accounts & Balances</CardTitle>
        <CardDescription>
          Open CHECKING or SAVINGS accounts; each number is allocated as FNB + 10 digits
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={handleSubmit} className="grid gap-3 sm:grid-cols-5 sm:items-end">
          <div className="space-y-1.5">
            <Label htmlFor="ba-type">Account Type</Label>
            <Select value={accountType} onValueChange={(value) => setAccountType(value as AccountType)}>
              <SelectTrigger id="ba-type" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="CHECKING">CHECKING</SelectItem>
                <SelectItem value="SAVINGS">SAVINGS</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ba-currency">Currency</Label>
            <Input
              id="ba-currency"
              value={currency}
              maxLength={3}
              onChange={(event) => setCurrency(event.target.value)}
              placeholder="USD"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ba-deposit">Initial Deposit</Label>
            <Input
              id="ba-deposit"
              type="number"
              step="0.01"
              min="0"
              value={initialDeposit}
              onChange={(event) => setInitialDeposit(event.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ba-nickname">Nickname</Label>
            <Input
              id="ba-nickname"
              value={nickname}
              onChange={(event) => setNickname(event.target.value)}
              placeholder="Rainy day fund"
            />
          </div>
          <Button type="submit" disabled={busy || currency.trim().length !== 3}>
            <Plus />
            Open Account
          </Button>
        </form>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>ID</TableHead>
              <TableHead>Account Number</TableHead>
              <TableHead>Nickname</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Balance</TableHead>
              <TableHead className="text-right">Ledger</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {accounts.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center text-muted-foreground">
                  No bank accounts loaded.
                </TableCell>
              </TableRow>
            ) : (
              accounts.map((account) => {
                const selected = account.id === selectedAccountId
                return (
                  <TableRow key={account.id} data-state={selected ? 'selected' : undefined}>
                    <TableCell className="tabular-nums text-muted-foreground">
                      #{account.id}
                    </TableCell>
                    <TableCell className="font-mono text-xs font-medium">
                      {account.accountNumber}
                    </TableCell>
                    <TableCell>{account.nickname ?? '—'}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{account.type}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={account.status === 'ACTIVE' ? 'secondary' : 'destructive'}>
                        {account.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {formatCurrency(account.balance, account.currency)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant={selected ? 'default' : 'ghost'}
                        size="xs"
                        disabled={busy}
                        aria-label={`View ledger for ${account.accountNumber}`}
                        onClick={() => onSelect(account.id)}
                      >
                        {selected ? 'Viewing' : 'View ledger'}
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
