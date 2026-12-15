import { useState } from 'react'
import { Check, Pencil, X } from 'lucide-react'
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
import type { QueryBenchmarkResult, QueryStrategy } from '@/types/wallet'

interface WalletsCardProps {
  data: QueryBenchmarkResult | null
  strategy: QueryStrategy
  onStrategyChange: (strategy: QueryStrategy) => void
  busy: boolean
  onUpdateLimit: (walletId: number, dailyLimit: number) => Promise<unknown>
}

export function WalletsCard({
  data,
  strategy,
  onStrategyChange,
  busy,
  onUpdateLimit,
}: WalletsCardProps) {
  const [editingId, setEditingId] = useState<number | null>(null)
  const [limitDraft, setLimitDraft] = useState('')

  const wallets = data?.wallets ?? []

  function startEdit(walletId: number, currentLimit: number) {
    setEditingId(walletId)
    setLimitDraft(String(currentLimit))
  }

  async function saveLimit(walletId: number) {
    const parsed = Number.parseFloat(limitDraft)
    if (Number.isNaN(parsed) || parsed < 1) {
      return
    }
    const updated = await onUpdateLimit(walletId, parsed)
    if (updated) {
      setEditingId(null)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Wallets & Query Strategy</CardTitle>
        <CardDescription>
          Compare SQL prepared statement counts and update daily limits with optimistic locking
        </CardDescription>
        <CardAction className="flex items-center gap-2">
          {data && (
            <Badge variant={data.preparedStatementsExecuted > 1 ? 'destructive' : 'secondary'}>
              {data.preparedStatementsExecuted} SQL statements
            </Badge>
          )}
          <Select value={strategy} onValueChange={(v) => onStrategyChange(v as QueryStrategy)}>
            <SelectTrigger aria-label="Query strategy" className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="JOIN_FETCH">JOIN_FETCH</SelectItem>
              <SelectItem value="ENTITY_GRAPH">ENTITY_GRAPH</SelectItem>
              <SelectItem value="N_PLUS_ONE_NAIVE">N_PLUS_ONE_NAIVE</SelectItem>
            </SelectContent>
          </Select>
        </CardAction>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>ID</TableHead>
              <TableHead>Code</TableHead>
              <TableHead>Owner</TableHead>
              <TableHead className="text-right">Entries</TableHead>
              <TableHead className="text-right">Balance</TableHead>
              <TableHead className="text-right">Daily Limit</TableHead>
              <TableHead className="w-28 text-right">Limit</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {wallets.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center text-muted-foreground">
                  No wallets loaded.
                </TableCell>
              </TableRow>
            ) : (
              wallets.map((wallet) => {
                const isEditing = editingId === wallet.id
                return (
                  <TableRow key={wallet.id}>
                    <TableCell className="tabular-nums text-muted-foreground">
                      #{wallet.id}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{wallet.ownerCode}</Badge>
                    </TableCell>
                    <TableCell className="font-medium">{wallet.ownerName}</TableCell>
                    <TableCell className="text-right tabular-nums text-muted-foreground">
                      {wallet.entryCount}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {formatCurrency(wallet.balance)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {isEditing ? (
                        <Input
                          type="number"
                          step="0.01"
                          min="1"
                          value={limitDraft}
                          onChange={(e) => setLimitDraft(e.target.value)}
                          className="ml-auto h-7 w-28 text-right tabular-nums"
                          aria-label={`Daily limit for ${wallet.ownerName}`}
                        />
                      ) : (
                        formatCurrency(wallet.dailyLimit)
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {isEditing ? (
                        <div className="flex justify-end gap-1">
                          <Button
                            size="icon-xs"
                            disabled={busy}
                            aria-label="Save limit"
                            onClick={() => void saveLimit(wallet.id)}
                          >
                            <Check />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            disabled={busy}
                            aria-label="Cancel limit edit"
                            onClick={() => setEditingId(null)}
                          >
                            <X />
                          </Button>
                        </div>
                      ) : (
                        <Button
                          variant="ghost"
                          size="xs"
                          disabled={busy}
                          onClick={() => startEdit(wallet.id, wallet.dailyLimit)}
                        >
                          <Pencil />
                          Edit
                        </Button>
                      )}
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
