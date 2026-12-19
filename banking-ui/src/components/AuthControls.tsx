import { useEffect, useRef, useState, type FormEvent } from 'react'
import { KeyRound, LogOut } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  disableGoogleAutoSelect,
  readTokenClaimsPreview,
  renderGoogleSignInButton,
} from '@/lib/googleAuth'

interface AuthControlsProps {
  googleClientId: string
  appliedToken: string
  onTokenChange: (token: string) => void
}

export function AuthControls({
  googleClientId,
  appliedToken,
  onTokenChange,
}: AuthControlsProps) {
  const [draftToken, setDraftToken] = useState('')
  const [gsiError, setGsiError] = useState(false)
  const buttonContainerRef = useRef<HTMLDivElement | null>(null)

  const trimmedClientId = googleClientId.trim()
  const claims = appliedToken ? readTokenClaimsPreview(appliedToken) : null

  useEffect(() => {
    if (!trimmedClientId || appliedToken || !buttonContainerRef.current) {
      return
    }
    let active = true
    renderGoogleSignInButton(buttonContainerRef.current, trimmedClientId, (jwt) => {
      if (active) {
        onTokenChange(jwt)
      }
    }).catch(() => {
      if (active) {
        setGsiError(true)
      }
    })
    return () => {
      active = false
    }
  }, [trimmedClientId, appliedToken, onTokenChange])

  function handleApplyToken(event: FormEvent) {
    event.preventDefault()
    onTokenChange(draftToken.trim())
  }

  function handleSignOut() {
    disableGoogleAutoSelect()
    setDraftToken('')
    onTokenChange('')
  }

  if (trimmedClientId) {
    if (appliedToken) {
      return (
        <div className="flex items-center gap-2">
          <Badge variant="secondary">{claims?.email ?? 'Google signed in'}</Badge>
          <Button type="button" variant="outline" size="sm" onClick={handleSignOut}>
            <LogOut />
            Sign out
          </Button>
        </div>
      )
    }

    if (!gsiError) {
      return (
        <div className="flex items-center gap-2">
          <div ref={buttonContainerRef} aria-label="Sign in with Google" />
        </div>
      )
    }
  }

  return (
    <form onSubmit={handleApplyToken} className="flex items-center gap-2">
      <div className="relative">
        <KeyRound className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={draftToken}
          onChange={(e) => setDraftToken(e.target.value)}
          placeholder="Optional Bearer token"
          aria-label="Optional Bearer token"
          className="w-56 pl-8"
        />
      </div>
      <Button type="submit" variant="secondary" size="sm">
        Apply
      </Button>
      {appliedToken && (
        <>
          <Button type="button" variant="ghost" size="sm" onClick={handleSignOut}>
            Clear
          </Button>
          <Badge variant="outline">Auth header set</Badge>
        </>
      )}
    </form>
  )
}
