import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ExpenseTrackerView } from '@/features/expense/ExpenseTrackerView'
import { createMockExpenseApi, makeAccount, makeExpense } from '@/test/fixtures'
import { ApiError } from '@/types/api'

describe('ExpenseTrackerView', () => {
  it('loads and displays accounts and expenses on mount', async () => {
    const api = createMockExpenseApi({
      listAccounts: vi.fn().mockResolvedValue([makeAccount({ id: 1, ownerName: 'Alice', balance: 1500 })]),
      listExpenses: vi.fn().mockResolvedValue([makeExpense({ id: 10, title: 'Cloud Bill', category: 'INFRASTRUCTURE', amount: 120 })]),
    })

    render(<ExpenseTrackerView api={api} />)

    expect(await screen.findByText('Alice')).toBeInTheDocument()
    expect(screen.getByText('$1,500.00')).toBeInTheDocument()
    expect(screen.getByText('Cloud Bill')).toBeInTheDocument()
    expect(screen.getByText('$120.00')).toBeInTheDocument()
    expect(api.listAccounts).toHaveBeenCalledTimes(1)
    expect(api.listExpenses).toHaveBeenCalledWith(undefined)
  })

  it('creates an account, records an expense, filters by category, and deletes entries', async () => {
    const user = userEvent.setup()
    const api = createMockExpenseApi()

    render(<ExpenseTrackerView api={api} />)
    await screen.findByText('Alice')

    await user.type(screen.getByLabelText('Owner'), 'Charlie')
    await user.click(screen.getByRole('button', { name: 'Add Account' }))

    await waitFor(() => {
      expect(api.createAccount).toHaveBeenCalledWith({
        ownerName: 'Charlie',
        accountType: 'CHECKING',
        balance: 1000,
      })
    })
    expect(screen.getByLabelText('Owner')).toHaveValue('')

    await user.type(screen.getByLabelText('Title'), 'Coffee')
    await user.type(screen.getByLabelText('Amount'), '6.5')
    await user.click(screen.getByRole('button', { name: 'Record Expense' }))

    await waitFor(() => {
      expect(api.createExpense).toHaveBeenCalledWith({
        accountId: 1,
        title: 'Coffee',
        category: 'FOOD',
        amount: 6.5,
      })
    })

    await user.click(screen.getByRole('combobox', { name: 'Filter by category' }))
    await user.click(screen.getByRole('option', { name: 'TRAVEL' }))

    await waitFor(() => {
      expect(api.listExpenses).toHaveBeenCalledWith('TRAVEL')
    })

    await user.click(screen.getByRole('button', { name: 'Delete expense Team Lunch' }))
    await waitFor(() => {
      expect(api.deleteExpense).toHaveBeenCalledWith(10)
    })
  })

  it('surfaces backend ProblemDetail errors in the alert banner', async () => {
    const user = userEvent.setup()
    const api = createMockExpenseApi({
      createExpense: vi
        .fn()
        .mockRejectedValue(new ApiError('Insufficient balance', 400, 'INSUFFICIENT_FUNDS')),
    })

    render(<ExpenseTrackerView api={api} />)
    await screen.findByText('Alice')

    await user.type(screen.getByLabelText('Title'), 'Laptop')
    await user.type(screen.getByLabelText('Amount'), '9999')
    await user.click(screen.getByRole('button', { name: 'Record Expense' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Expense Tracker error (HTTP 400) · INSUFFICIENT_FUNDS')
    expect(alert).toHaveTextContent('Insufficient balance')
  })
})
