import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertCircle } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { recordUiError } from '@/lib/telemetry'

interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  error: Error | null
}

/**
 * Top-level React error boundary that forwards render crashes to telemetry and offers recovery.
 */
export class AppErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    recordUiError(error, { componentStack: info.componentStack ?? '' })
  }

  private handleReset = (): void => {
    this.setState({ error: null })
  }

  render() {
    if (this.state.error) {
      return (
        <div className="mx-auto max-w-2xl p-6">
          <Alert variant="destructive">
            <AlertCircle />
            <AlertTitle>Unexpected UI error</AlertTitle>
            <AlertDescription className="space-y-3">
              <p>{this.state.error.message}</p>
              <Button type="button" variant="outline" size="sm" onClick={this.handleReset}>
                Retry
              </Button>
            </AlertDescription>
          </Alert>
        </div>
      )
    }
    return this.props.children
  }
}
