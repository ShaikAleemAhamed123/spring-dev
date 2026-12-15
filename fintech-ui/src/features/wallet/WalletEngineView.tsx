import { RefreshCw } from 'lucide-react'
import type { WalletApi } from '@/api/walletApi'
import { ProblemDetailAlert } from '@/components/ProblemDetailAlert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DiagnosticsCard } from '@/features/wallet/DiagnosticsCard'
import { TransferCard } from '@/features/wallet/TransferCard'
import { WalletsCard } from '@/features/wallet/WalletsCard'
import { useWalletEngine } from '@/hooks/useWalletEngine'

interface WalletEngineViewProps {
  api: WalletApi
}

export function WalletEngineView({ api }: WalletEngineViewProps) {
  const {
    strategy,
    setStrategy,
    walletData,
    diagnostics,
    health,
    lastTransfer,
    busy,
    error,
    refresh,
    executeTransfer,
    updateDailyLimit,
  } = useWalletEngine(api)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold">Wallet Engine (Port 8082)</h2>
            {health && <Badge variant="secondary">{health.status}</Badge>}
          </div>
          <p className="text-sm text-muted-foreground">
            Concurrent transfers, optimistic limit updates, and query diagnostics backed by
            02-mid-sde2-fintech-wallet
          </p>
        </div>
        <Button variant="outline" size="sm" disabled={busy} onClick={() => void refresh()}>
          <RefreshCw className={busy ? 'animate-spin' : undefined} />
          Refresh
        </Button>
      </div>

      <ProblemDetailAlert error={error} serviceName="Wallet Engine" />

      <WalletsCard
        data={walletData}
        strategy={strategy}
        onStrategyChange={setStrategy}
        busy={busy}
        onUpdateLimit={updateDailyLimit}
      />

      <TransferCard
        wallets={walletData?.wallets ?? []}
        lastTransfer={lastTransfer}
        busy={busy}
        onTransfer={executeTransfer}
      />

      <DiagnosticsCard diagnostics={diagnostics} />
    </div>
  )
}
