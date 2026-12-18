import { ArrowRightLeft, CheckCircle2 } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { formatCurrency, formatDateTime } from '@/lib/format'
import type { AuthSessionResponse, HealthStatus } from '@/types/banking'

interface SessionCardProps {
  session: AuthSessionResponse
  health: HealthStatus | null
}

export function SessionCard({ session, health }: SessionCardProps) {
  const { customer, defaultAccount } = session
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Customer Session</CardTitle>
        <CardDescription>
          Google signup/signin exchanged through POST /api/auth/session
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">Signed in as</p>
            <p className="mt-1 text-sm font-semibold">{customer.fullName}</p>
            <p className="text-xs text-muted-foreground">{customer.email}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge variant={session.newCustomer ? 'default' : 'secondary'}>
                {session.newCustomer ? 'New customer' : 'Returning customer'}
              </Badge>
              {health && <Badge variant="outline">{health.status}</Badge>}
            </div>
          </div>
          <div className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">Profile timeline</p>
            <p className="mt-1 text-xs text-muted-foreground">Joined</p>
            <p className="text-sm font-medium">{formatDateTime(customer.createdAt)}</p>
            <p className="mt-1 text-xs text-muted-foreground">Last sign-in</p>
            <p className="text-sm font-medium">{formatDateTime(customer.lastLoginAt)}</p>
          </div>
          <div className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">Onboarding</p>
            {defaultAccount ? (
              <>
                <p className="mt-1 text-sm font-semibold">
                  {defaultAccount.nickname ?? 'Default checking'} opened
                </p>
                <p className="text-xs text-muted-foreground">
                  {defaultAccount.accountNumber} · {defaultAccount.type} ·{' '}
                  {formatCurrency(defaultAccount.balance, defaultAccount.currency)}
                </p>
              </>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">
                Returning session — no new account provisioned.
              </p>
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              Welcome email:{' '}
              {session.welcomeEmailQueued ? 'queued asynchronously' : 'not queued'}
            </p>
          </div>
        </div>
        {defaultAccount && (
          <Alert>
            <CheckCircle2 />
            <AlertTitle>
              Welcome aboard — {defaultAccount.type} account ready
            </AlertTitle>
            <AlertDescription>
              Default account {defaultAccount.accountNumber} is active in{' '}
              {defaultAccount.currency}. Deposits, withdrawals, and transfers are ledgered with
              idempotent reference IDs.
            </AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  )
}

export function LastTransactionAlert({
  label,
  response,
}: {
  label: string
  response: {
    receipt: {
      referenceId: string
      amount: number
      currency: string
      type: string
      fromAccountNumber: string | null
      toAccountNumber: string | null
      fromBalanceAfter: number | null
      toBalanceAfter: number | null
    }
    replay: boolean
    notificationQueued: boolean
  }
}) {
  const { receipt } = response
  return (
    <Alert>
      <ArrowRightLeft />
      <AlertTitle>
        {label} {receipt.referenceId} · {formatCurrency(receipt.amount, receipt.currency)}{' '}
        {response.replay ? '(idempotent replay)' : 'completed'}
      </AlertTitle>
      <AlertDescription>
        {receipt.fromAccountNumber && receipt.fromBalanceAfter != null && (
          <span>
            From {receipt.fromAccountNumber}:{' '}
            {formatCurrency(receipt.fromBalanceAfter, receipt.currency)}
          </span>
        )}
        {receipt.toAccountNumber && receipt.toBalanceAfter != null && (
          <span>
            {' '}
            · To {receipt.toAccountNumber}:{' '}
            {formatCurrency(receipt.toBalanceAfter, receipt.currency)}
          </span>
        )}
        {' '}
        · Email notification: {response.notificationQueued ? 'queued' : 'skipped'}
      </AlertDescription>
    </Alert>
  )
}
