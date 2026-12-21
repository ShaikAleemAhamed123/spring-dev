import { AlertCircle } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import type { ApiError } from '@/types/api'

interface ProblemDetailAlertProps {
  error: ApiError | null
  serviceName: string
}

export function ProblemDetailAlert({ error, serviceName }: ProblemDetailAlertProps) {
  if (!error) {
    return null
  }

  const fieldEntries = error.fieldErrors ? Object.entries(error.fieldErrors) : []

  return (
    <Alert variant="destructive">
      <AlertCircle />
      <AlertTitle>
        {serviceName} error{error.status > 0 ? ` (HTTP ${error.status})` : ''}
        {error.errorCode ? ` · ${error.errorCode}` : ''}
      </AlertTitle>
      <AlertDescription>
        <p>{error.message}</p>
        {fieldEntries.length > 0 && (
          <ul className="mt-1 list-disc pl-4 text-xs">
            {fieldEntries.map(([field, msg]) => (
              <li key={field}>
                <span className="font-medium">{field}:</span> {msg}
              </li>
            ))}
          </ul>
        )}
      </AlertDescription>
    </Alert>
  )
}
