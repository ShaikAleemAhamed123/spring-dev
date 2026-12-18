import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import type { PoolDiagnostics } from '@/types/banking'

interface DiagnosticsCardProps {
  diagnostics: PoolDiagnostics | null
}

export function DiagnosticsCard({ diagnostics }: DiagnosticsCardProps) {
  if (!diagnostics) {
    return null
  }

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Runtime Thread & Connection Pools</CardTitle>
        <CardDescription>Live sizing metrics from /api/diagnostics/pools</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">Tomcat Worker Pool</p>
            <p className="mt-1 text-base font-semibold tabular-nums">
              max {diagnostics.tomcatMaxWorkerThreads} threads
            </p>
          </div>
          {diagnostics.hikariCP && (
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">{diagnostics.hikariCP.poolName}</p>
              <p className="mt-1 text-base font-semibold tabular-nums">
                {diagnostics.hikariCP.activeConnections ?? 0} active /{' '}
                {diagnostics.hikariCP.maximumPoolSize} max
              </p>
              <p className="text-xs text-muted-foreground tabular-nums">
                timeout {diagnostics.hikariCP.connectionTimeoutMs} ms
              </p>
            </div>
          )}
          <div className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">Async Notification Pool</p>
            <p className="mt-1 text-base font-semibold tabular-nums">
              {diagnostics.asyncNotificationPool.corePoolSize}–
              {diagnostics.asyncNotificationPool.maxPoolSize} threads
            </p>
            <p className="text-xs text-muted-foreground tabular-nums">
              active {diagnostics.asyncNotificationPool.activeThreads} · queued{' '}
              {diagnostics.asyncNotificationPool.queuedTasks}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
