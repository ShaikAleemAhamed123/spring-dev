interface GoogleCredentialResponse {
  credential: string
}

interface GoogleAccountsId {
  initialize(config: {
    client_id: string
    callback: (response: GoogleCredentialResponse) => void
  }): void
  renderButton(
    parent: HTMLElement,
    options: { theme?: 'outline' | 'filled_blue' | 'filled_black'; size?: 'large' | 'medium' | 'small'; text?: string }
  ): void
  disableAutoSelect(): void
}

declare global {
  interface Window {
    google?: {
      accounts: {
        id: GoogleAccountsId
      }
    }
  }
}

const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client'
let scriptLoadPromise: Promise<void> | null = null

export function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.resolve()
  }
  if (window.google?.accounts?.id) {
    return Promise.resolve()
  }
  if (!scriptLoadPromise) {
    scriptLoadPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = GIS_SCRIPT_URL
      script.async = true
      script.defer = true
      script.onload = () => resolve()
      script.onerror = () => {
        scriptLoadPromise = null
        reject(new Error('Failed to load Google Identity Services script'))
      }
      document.head.appendChild(script)
    })
  }
  return scriptLoadPromise
}

export async function renderGoogleSignInButton(
  container: HTMLElement,
  clientId: string,
  onToken: (jwt: string) => void
): Promise<void> {
  await loadGoogleIdentityScript()
  const googleId = window.google?.accounts?.id
  if (!googleId) {
    return
  }
  googleId.initialize({
    client_id: clientId,
    callback: (response) => {
      if (response.credential) {
        onToken(response.credential)
      }
    },
  })
  container.innerHTML = ''
  googleId.renderButton(container, {
    theme: 'outline',
    size: 'medium',
    text: 'signin_with',
  })
}

export function disableGoogleAutoSelect(): void {
  window.google?.accounts?.id.disableAutoSelect()
}

export interface TokenClaimsPreview {
  email?: string
  expired: boolean
}

export function readTokenClaimsPreview(token: string): TokenClaimsPreview {
  const parts = token.split('.')
  if (parts.length !== 3) {
    return { expired: false }
  }
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
    const payload = JSON.parse(atob(padded)) as { email?: string; exp?: number }
    const expired = typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now()
    return { email: payload.email, expired }
  } catch {
    return { expired: false }
  }
}
