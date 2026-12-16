import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ProblemDetailAlert } from '@/components/ProblemDetailAlert'
import { ApiError } from '@/types/api'

describe('ProblemDetailAlert', () => {
  it('renders nothing when there is no error', () => {
    const { container } = render(<ProblemDetailAlert error={null} serviceName="Wallet Engine" />)
    expect(container).toBeEmptyDOMElement()
  })

  it('renders status, errorCode, detail, and validation field errors', () => {
    const error = new ApiError('Invalid transfer request', 400, 'VALIDATION_ERROR', {
      amount: 'must be greater than 0',
      referenceId: 'must not be blank',
    })

    render(<ProblemDetailAlert error={error} serviceName="Wallet Engine" />)

    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.getByText('Wallet Engine error (HTTP 400) · VALIDATION_ERROR')).toBeInTheDocument()
    expect(screen.getByText('Invalid transfer request')).toBeInTheDocument()
    expect(screen.getByText(/must be greater than 0/)).toBeInTheDocument()
    expect(screen.getByText(/must not be blank/)).toBeInTheDocument()
  })
})
