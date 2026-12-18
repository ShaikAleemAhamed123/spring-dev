import { describe, expect, it } from 'vitest'
import { formatCurrency, formatDateTime } from '@/lib/format'

describe('format helpers', () => {
  it('formats amounts with the account currency', () => {
    expect(formatCurrency(1250)).toBe('$1,250.00')
    expect(formatCurrency(42.5, 'EUR')).toBe('€42.50')
  })

  it('returns invalid date inputs verbatim instead of throwing', () => {
    expect(formatDateTime('not-a-date')).toBe('not-a-date')
    expect(formatDateTime('2026-12-15T10:30:00Z')).toMatch(/Dec\s+15/)
  })
})
