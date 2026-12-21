export interface ProblemDetail {
  type?: string
  title?: string
  status?: number
  detail?: string
  instance?: string
  errorCode?: string
  timestamp?: string
  fieldErrors?: Record<string, string>
}

export class ApiError extends Error {
  readonly status: number
  readonly errorCode?: string
  readonly fieldErrors?: Record<string, string>

  constructor(
    message: string,
    status: number,
    errorCode?: string,
    fieldErrors?: Record<string, string>
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.errorCode = errorCode
    this.fieldErrors = fieldErrors
  }

  static fromProblemDetail(problem: ProblemDetail, fallbackStatus: number): ApiError {
    const message = problem.detail ?? problem.title ?? `Request failed (${fallbackStatus})`
    return new ApiError(
      message,
      problem.status ?? fallbackStatus,
      problem.errorCode,
      problem.fieldErrors
    )
  }
}
