import { useCallback, useMemo, useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { createBankingApi } from '@/api/bankingApi'
import { createHttpClient } from '@/api/httpClient'
import { AuthControls } from '@/components/AuthControls'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { BankingConsoleView } from '@/features/banking/BankingConsoleView'
import { readTokenClaimsPreview } from '@/lib/googleAuth'
import { getConfigValue } from '@/lib/runtimeConfig'

const BANKING_BASE_URL = getConfigValue('VITE_BANKING_API_BASE_URL', '/banking-api')
const GOOGLE_CLIENT_ID = getConfigValue('VITE_GOOGLE_CLIENT_ID')
const TOKEN_STORAGE_KEY = 'banking_auth_token'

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

  const bankingApi = useMemo(
    () =>
      createBankingApi(
        createHttpClient({ baseUrl: BANKING_BASE_URL, getToken: () => appliedToken })
      ),
    [appliedToken]
  )

  const needsGoogleSignIn = Boolean(GOOGLE_CLIENT_ID.trim() && !appliedToken)

  return (
    <div className="min-h-screen bg-muted/30 text-foreground">
      <header className="border-b bg-background">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Fintech Banking Console</h1>
            <p className="text-sm text-muted-foreground">
              React + shadcn/ui client for Fintech Banking Core (8083)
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
              Sign in with Google using the button above to create or access your banking profile.
            </AlertDescription>
          </Alert>
        ) : (
          <BankingConsoleView api={bankingApi} />
        )}
      </main>
    </div>
  )
}

export default App
