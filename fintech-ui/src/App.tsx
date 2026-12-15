import { useCallback, useMemo, useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { createExpenseApi } from '@/api/expenseApi'
import { createHttpClient } from '@/api/httpClient'
import { createWalletApi } from '@/api/walletApi'
import { AuthControls } from '@/components/AuthControls'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ExpenseTrackerView } from '@/features/expense/ExpenseTrackerView'
import { WalletEngineView } from '@/features/wallet/WalletEngineView'
import { readTokenClaimsPreview } from '@/lib/googleAuth'
import { getConfigValue } from '@/lib/runtimeConfig'

const EXPENSE_BASE_URL = getConfigValue('VITE_EXPENSE_API_BASE_URL', '/expense-api')
const WALLET_BASE_URL = getConfigValue('VITE_WALLET_API_BASE_URL', '/wallet-api')
const GOOGLE_CLIENT_ID = getConfigValue('VITE_GOOGLE_CLIENT_ID')
const TOKEN_STORAGE_KEY = 'fintech_auth_token'

function loadInitialToken(): string {
  try {
    const saved = sessionStorage.getItem(TOKEN_STORAGE_KEY) ?? ''
    if (!saved || readTokenClaimsPreview(saved).expired) {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY)
      return ''
    }
    return saved
  } catch {
    return ''
  }
}

export function App() {
  const [appliedToken, setAppliedToken] = useState(loadInitialToken)

  const handleTokenChange = useCallback((token: string) => {
    setAppliedToken(token)
    try {
      if (token) {
        sessionStorage.setItem(TOKEN_STORAGE_KEY, token)
      } else {
        sessionStorage.removeItem(TOKEN_STORAGE_KEY)
      }
    } catch {
      // ignore storage errors in restricted contexts
    }
  }, [])

  const expenseApi = useMemo(
    () =>
      createExpenseApi(
        createHttpClient({ baseUrl: EXPENSE_BASE_URL, getToken: () => appliedToken })
      ),
    [appliedToken]
  )

  const walletApi = useMemo(
    () =>
      createWalletApi(
        createHttpClient({ baseUrl: WALLET_BASE_URL, getToken: () => appliedToken })
      ),
    [appliedToken]
  )

  const needsGoogleSignIn = Boolean(GOOGLE_CLIENT_ID.trim() && !appliedToken)

  return (
    <div className="min-h-screen bg-muted/30 text-foreground">
      <header className="border-b bg-background">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Fintech Console</h1>
            <p className="text-sm text-muted-foreground">
              React + shadcn/ui client for Expense Tracker (8081) and Wallet Engine (8082)
            </p>
          </div>

          <AuthControls
            googleClientId={GOOGLE_CLIENT_ID}
            appliedToken={appliedToken}
            onTokenChange={handleTokenChange}
          />
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        {needsGoogleSignIn ? (
          <Alert>
            <ShieldCheck />
            <AlertTitle>Google authentication required</AlertTitle>
            <AlertDescription>
              Sign in with Google using the button above to load Expense Tracker and Wallet Engine
              data.
            </AlertDescription>
          </Alert>
        ) : (
          <Tabs defaultValue="expenses" className="space-y-4">
            <TabsList>
              <TabsTrigger value="expenses">Expense Tracker (01)</TabsTrigger>
              <TabsTrigger value="wallets">Wallet Engine (02)</TabsTrigger>
            </TabsList>

            <TabsContent value="expenses">
              <ExpenseTrackerView api={expenseApi} />
            </TabsContent>

            <TabsContent value="wallets">
              <WalletEngineView api={walletApi} />
            </TabsContent>
          </Tabs>
        )}
      </main>
    </div>
  )
}

export default App
