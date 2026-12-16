import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AuthControls } from '@/components/AuthControls'
import { buildJwt } from '@tests/fixtures'

describe('AuthControls', () => {
  it('submits and clears manual Bearer tokens when Google OAuth is disabled', async () => {
    const user = userEvent.setup()
    const onTokenChange = vi.fn()

    const { rerender } = render(
      <AuthControls googleClientId="" appliedToken="" onTokenChange={onTokenChange} />
    )

    const input = screen.getByLabelText('Optional Bearer token')
    await user.type(input, '  test-perf-token  ')
    await user.click(screen.getByRole('button', { name: 'Apply' }))

    expect(onTokenChange).toHaveBeenCalledWith('test-perf-token')

    rerender(
      <AuthControls
        googleClientId=""
        appliedToken="test-perf-token"
        onTokenChange={onTokenChange}
      />
    )

    expect(screen.getByText('Auth header set')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear' }))
    expect(onTokenChange).toHaveBeenCalledWith('')
  })

  it('shows signed-in email badge and triggers Google sign-out when client ID is configured', async () => {
    const user = userEvent.setup()
    const disableAutoSelect = vi.fn()
    window.google = {
      accounts: {
        id: { initialize: vi.fn(), renderButton: vi.fn(), disableAutoSelect },
      },
    }

    const token = buildJwt({
      email: 'dev@fintech.example',
      exp: Math.floor(Date.now() / 1000) + 3600,
    })
    const onTokenChange = vi.fn()

    render(
      <AuthControls
        googleClientId="client-123.apps.googleusercontent.com"
        appliedToken={token}
        onTokenChange={onTokenChange}
      />
    )

    expect(screen.getByText('dev@fintech.example')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Sign out' }))

    expect(disableAutoSelect).toHaveBeenCalledTimes(1)
    expect(onTokenChange).toHaveBeenCalledWith('')
  })

  it('renders Google button when client ID is configured and falls back if GIS fails to load', async () => {
    const initialize = vi.fn()
    const renderButton = vi.fn()
    window.google = {
      accounts: {
        id: { initialize, renderButton, disableAutoSelect: vi.fn() },
      },
    }

    const { unmount } = render(
      <AuthControls
        googleClientId="client-123.apps.googleusercontent.com"
        appliedToken=""
        onTokenChange={vi.fn()}
      />
    )

    await waitFor(() => {
      expect(initialize).toHaveBeenCalledTimes(1)
    })
    expect(renderButton).toHaveBeenCalledTimes(1)
    unmount()

    delete window.google
    vi.spyOn(document.head, 'appendChild').mockImplementation((node) => {
      const script = node as HTMLScriptElement
      setTimeout(() => script.onerror?.(new Event('error')), 0)
      return node
    })

    render(
      <AuthControls
        googleClientId="client-123.apps.googleusercontent.com"
        appliedToken=""
        onTokenChange={vi.fn()}
      />
    )

    expect(await screen.findByLabelText('Optional Bearer token')).toBeInTheDocument()
  })
})
