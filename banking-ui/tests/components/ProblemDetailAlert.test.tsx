import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ProblemDetailAlert } from '@/components/ProblemDetailAlert'
import { ApiError } from '@/types/api'

describe('ProblemDetailAlert', () => {
  it('renders nothing when there is no error', () => {
    const { container } = render(<ProblemDetailAlert error={null} serviceName="Banking Core" />)
    expect(container).toBeEmptyDOMElement()
  })

  it('renders status, errorCode, detail, and validation field errors', () => {
    const error = new ApiError('Invalid transfer request', 400, 'VALIDATION_FAILED', {
      amount: 'must be at least 0.01',
      referenceId: 'must not be blank',
    })

    render(<ProblemDetailAlert error={error} serviceName="Banking Core" />)

    expect(screen.getByText(/Banking Core error \(HTTP 400\) · VALIDATION_FAILED/)).toBeInTheDocument()
    expect(screen.getByText('Invalid transfer request')).toBeInTheDocument()
    expect(screen.getByText('amount:')).toBeInTheDocument()
    expect(screen.getByText(/must be at least 0.01/)).toBeInTheDocument()
    expect(screen.getByText('referenceId:')).toBeInTheDocument()
    expect(screen.getByText(/must not be blank/)).toBeInTheDocument()
  })
})
