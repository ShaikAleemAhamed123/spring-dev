import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { WalletEngineView } from '@/features/wallet/WalletEngineView'
import { createMockWalletApi, makeBenchmarkResult } from '@/test/fixtures'
import { ApiError } from '@/types/api'

describe('WalletEngineView', () => {
  it('displays health badge, SQL query count, wallet table, and pool diagnostics', async () => {
    const api = createMockWalletApi()

    render(<WalletEngineView api={api} />)

    expect(await screen.findByText('UP')).toBeInTheDocument()
    expect(screen.getByText('1 SQL statements')).toBeInTheDocument()
    expect(screen.getByText('WAL-001')).toBeInTheDocument()
    expect(screen.getByText('WAL-002')).toBeInTheDocument()
    expect(screen.getByText('max 200 threads')).toBeInTheDocument()
    expect(screen.getByText('1 active / 20 max')).toBeInTheDocument()
  })

  it('switches query strategy, edits daily limit inline, and executes transfers', async () => {
    const user = userEvent.setup()
    const api = createMockWalletApi({
      listWallets: vi.fn().mockImplementation(async (strategy = 'JOIN_FETCH') =>
        makeBenchmarkResult({
          strategy,
          preparedStatementsExecuted: strategy === 'N_PLUS_ONE_NAIVE' ? 3 : 1,
        })
      ),
    })

    render(<WalletEngineView api={api} />)
    await screen.findByText('WAL-001')

    await user.click(screen.getByRole('combobox', { name: 'Query strategy' }))
    await user.click(screen.getByRole('option', { name: 'N_PLUS_ONE_NAIVE' }))

    expect(await screen.findByText('3 SQL statements')).toBeInTheDocument()
    expect(api.listWallets).toHaveBeenCalledWith('N_PLUS_ONE_NAIVE')

    const editButtons = screen.getAllByRole('button', { name: 'Edit' })
    await user.click(editButtons[0])

    const limitInput = screen.getByLabelText('Daily limit for Alice')
    await user.clear(limitInput)
    await user.type(limitInput, '2500')
    await user.click(screen.getByRole('button', { name: 'Save limit' }))

    await waitFor(() => {
      expect(api.updateDailyLimit).toHaveBeenCalledWith(1, { dailyLimit: 2500 })
    })

    await user.click(screen.getByRole('button', { name: 'Transfer' }))

    expect(await screen.findByText(/Transfer TXN-1001 completed/)).toBeInTheDocument()
    expect(api.transfer).toHaveBeenCalledWith({
      fromWalletId: 1,
      toWalletId: 2,
      amount: 100,
      referenceId: expect.stringMatching(/^TXN-/),
    })
  })

  it('shows optimistic locking errors cleanly without clearing context', async () => {
    const user = userEvent.setup()
    const api = createMockWalletApi({
      updateDailyLimit: vi
        .fn()
        .mockRejectedValue(new ApiError('Concurrent modification detected', 409, 'OPTIMISTIC_LOCK')),
    })

    render(<WalletEngineView api={api} />)
    await screen.findByText('WAL-001')

    await user.click(screen.getAllByRole('button', { name: 'Edit' })[0])
    await user.click(screen.getByRole('button', { name: 'Save limit' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Wallet Engine error (HTTP 409) · OPTIMISTIC_LOCK')
    expect(alert).toHaveTextContent('Concurrent modification detected')
  })
})
