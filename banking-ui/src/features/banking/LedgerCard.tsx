import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatCurrency, formatDateTime } from '@/lib/format'
import type { BankAccount, LedgerEntry } from '@/types/banking'

interface LedgerCardProps {
  account: BankAccount | null
  entries: LedgerEntry[]
}

export function LedgerCard({ account, entries }: LedgerCardProps) {
  const currency = account?.currency ?? 'USD'
  return (
    <Card>
      <CardHeader>
        <CardTitle>Ledger & Activity</CardTitle>
        <CardDescription>
          {account
            ? `Double-entry ledger for ${account.accountNumber}${account.nickname ? ` · ${account.nickname}` : ''}`
            : 'Select an account to inspect its ledger entries'}
        </CardDescription>
        <CardAction>
          <Badge variant="outline">{entries.length} entries</Badge>
        </CardAction>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Created</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Entry</TableHead>
              <TableHead>Reference</TableHead>
              <TableHead>Description</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead className="text-right">Balance After</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {entries.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center text-muted-foreground">
                  {account ? 'No ledger entries for this account yet.' : 'No account selected.'}
                </TableCell>
              </TableRow>
            ) : (
              entries.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell className="text-muted-foreground">
                    {formatDateTime(entry.createdAt)}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{entry.transactionType}</Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={entry.entryType === 'CREDIT' ? 'secondary' : 'destructive'}>
                      {entry.entryType}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{entry.referenceId}</TableCell>
                  <TableCell className="max-w-48 truncate text-muted-foreground">
                    {entry.description ?? '—'}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {entry.entryType === 'CREDIT' ? '+' : '−'}
                    {formatCurrency(entry.amount, currency)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatCurrency(entry.balanceAfter, currency)}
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
