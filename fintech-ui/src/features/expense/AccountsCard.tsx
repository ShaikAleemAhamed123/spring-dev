import { useState, type FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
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
import type { Account, CreateAccountRequest } from '@/types/expense'

interface AccountsCardProps {
  accounts: Account[]
  busy: boolean
  onCreate: (payload: CreateAccountRequest) => Promise<unknown>
  onDelete: (id: number) => Promise<void>
}

export function AccountsCard({ accounts, busy, onCreate, onDelete }: AccountsCardProps) {
  const [ownerName, setOwnerName] = useState('')
  const [accountType, setAccountType] = useState('CHECKING')
  const [balance, setBalance] = useState('1000.00')

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const parsedBalance = Number.parseFloat(balance)
    if (!ownerName.trim() || Number.isNaN(parsedBalance) || parsedBalance < 0) {
      return
    }
    const created = await onCreate({
      ownerName: ownerName.trim(),
      accountType,
      balance: parsedBalance,
    })
    if (created) {
      setOwnerName('')
      setBalance('1000.00')
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Accounts</CardTitle>
        <CardDescription>Manage accounts stored in 01-junior-expense-tracker</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={handleSubmit} className="grid gap-3 sm:grid-cols-4 sm:items-end">
          <div className="space-y-1.5">
            <Label htmlFor="acc-owner">Owner</Label>
            <Input
              id="acc-owner"
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              placeholder="Charlie"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="acc-type">Type</Label>
            <Select value={accountType} onValueChange={setAccountType}>
              <SelectTrigger id="acc-type" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="CHECKING">CHECKING</SelectItem>
                <SelectItem value="SAVINGS">SAVINGS</SelectItem>
                <SelectItem value="BUSINESS">BUSINESS</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="acc-balance">Opening Balance</Label>
            <Input
              id="acc-balance"
              type="number"
              step="0.01"
              min="0"
              value={balance}
              onChange={(e) => setBalance(e.target.value)}
              required
            />
          </div>
          <Button type="submit" disabled={busy || !ownerName.trim()}>
            <Plus />
            Add Account
          </Button>
        </form>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>ID</TableHead>
              <TableHead>Owner</TableHead>
              <TableHead>Type</TableHead>
              <TableHead className="text-right">Balance</TableHead>
              <TableHead className="w-12 text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {accounts.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-muted-foreground">
                  No accounts loaded.
                </TableCell>
              </TableRow>
            ) : (
              accounts.map((account) => (
                <TableRow key={account.id}>
                  <TableCell className="tabular-nums text-muted-foreground">#{account.id}</TableCell>
                  <TableCell className="font-medium">{account.ownerName}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{account.accountType}</Badge>
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {formatCurrency(account.balance)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      disabled={busy}
                      aria-label={`Delete account ${account.ownerName}`}
                      onClick={() => void onDelete(account.id)}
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
