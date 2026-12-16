import { describe, expect, it, vi } from 'vitest'
import {
  disableGoogleAutoSelect,
  readTokenClaimsPreview,
  renderGoogleSignInButton,
} from '@/lib/googleAuth'
import { buildJwt } from '@/test/fixtures'

describe('readTokenClaimsPreview', () => {
  it('extracts email and marks future tokens as active', () => {
    const futureExp = Math.floor(Date.now() / 1000) + 3600
    const token = buildJwt({ email: 'user+dev@fintech.example', exp: futureExp })

    expect(readTokenClaimsPreview(token)).toEqual({
      email: 'user+dev@fintech.example',
      expired: false,
    })
  })

  it('marks expired JWT tokens', () => {
    const pastExp = Math.floor(Date.now() / 1000) - 60
    const token = buildJwt({ email: 'expired@fintech.example', exp: pastExp })

    expect(readTokenClaimsPreview(token)).toEqual({
      email: 'expired@fintech.example',
      expired: true,
    })
  })

  it('handles opaque or malformed tokens safely', () => {
    expect(readTokenClaimsPreview('test-perf-token')).toEqual({ expired: false })
    expect(readTokenClaimsPreview('a.!!!invalid-base64!!!.c')).toEqual({ expired: false })
  })
})

describe('Google Identity Services wrappers', () => {
  it('initializes GIS, renders button, and forwards credential callback', async () => {
    const initialize = vi.fn()
    const renderButton = vi.fn()
    const disableAutoSelect = vi.fn()

    window.google = {
      accounts: {
        id: { initialize, renderButton, disableAutoSelect },
      },
    }

    const container = document.createElement('div')
    container.innerHTML = '<span>stale</span>'
    const onToken = vi.fn()

    await renderGoogleSignInButton(container, 'client-123', onToken)

    expect(container.innerHTML).toBe('')
    expect(initialize).toHaveBeenCalledWith({
      client_id: 'client-123',
      callback: expect.any(Function),
    })
    expect(renderButton).toHaveBeenCalledWith(container, {
      theme: 'outline',
      size: 'medium',
      text: 'signin_with',
    })

    const [{ callback }] = initialize.mock.calls[0]
    callback({ credential: 'jwt-abc' })
    expect(onToken).toHaveBeenCalledWith('jwt-abc')

    disableGoogleAutoSelect()
    expect(disableAutoSelect).toHaveBeenCalledTimes(1)
  })
})
