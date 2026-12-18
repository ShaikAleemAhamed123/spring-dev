import { useCallback, useState } from 'react'
import { ApiError } from '@/types/api'

export function normalizeError(err: unknown): ApiError {
  if (err instanceof ApiError) {
    return err
  }
  if (err instanceof Error) {
    return new ApiError(err.message, 0)
  }
  return new ApiError('Unexpected error occurred', 0)
}

export function useAsyncAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)

  const clearError = useCallback(() => setError(null), [])

  const run = useCallback(async <T>(task: () => Promise<T>): Promise<T | undefined> => {
    setBusy(true)
    setError(null)
    try {
      return await task()
    } catch (err) {
      setError(normalizeError(err))
      return undefined
    } finally {
      setBusy(false)
    }
  }, [])

  return { busy, error, clearError, run }
}
