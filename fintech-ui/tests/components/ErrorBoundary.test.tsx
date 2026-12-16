import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AppErrorBoundary } from '@/components/ErrorBoundary'
import * as telemetry from '@/lib/telemetry'

function Bomb({ explode }: { explode: boolean }) {
  if (explode) {
    throw new Error('Component crashed')
  }
  return <p>Healthy child</p>
}

describe('AppErrorBoundary', () => {
  it('renders fallback on child render error, reports telemetry, and recovers on Retry', async () => {
    const user = userEvent.setup()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const reportSpy = vi.spyOn(telemetry, 'recordUiError').mockImplementation(() => {})

    let shouldExplode = true
    function DynamicChild() {
      return <Bomb explode={shouldExplode} />
    }

    render(
      <AppErrorBoundary>
        <DynamicChild />
      </AppErrorBoundary>
    )

    expect(screen.getByRole('alert')).toHaveTextContent('Unexpected UI error')
    expect(screen.getByText('Component crashed')).toBeInTheDocument()
    expect(reportSpy).toHaveBeenCalledWith(expect.any(Error), expect.objectContaining({ componentStack: expect.any(String) }))

    shouldExplode = false
    await user.click(screen.getByRole('button', { name: 'Retry' }))

    expect(screen.getByText('Healthy child')).toBeInTheDocument()
  })
})
