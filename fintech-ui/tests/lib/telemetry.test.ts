import { beforeEach, describe, expect, it, vi } from 'vitest'

const {
  initializeFaroMock,
  getWebInstrumentationsMock,
  tracingCtorMock,
  pushMeasurementMock,
  pushEventMock,
  pushErrorMock,
} = vi.hoisted(() => ({
  initializeFaroMock: vi.fn(),
  getWebInstrumentationsMock: vi.fn(() => ['web-inst']),
  tracingCtorMock: vi.fn(),
  pushMeasurementMock: vi.fn(),
  pushEventMock: vi.fn(),
  pushErrorMock: vi.fn(),
}))

vi.mock('@grafana/faro-web-sdk', () => ({
  initializeFaro: initializeFaroMock,
  getWebInstrumentations: getWebInstrumentationsMock,
  faro: {
    api: {
      pushMeasurement: pushMeasurementMock,
      pushEvent: pushEventMock,
      pushError: pushErrorMock,
    },
  },
}))

vi.mock('@grafana/faro-web-tracing', () => ({
  TracingInstrumentation: class MockTracingInstrumentation {
    constructor(opts: unknown) {
      tracingCtorMock(opts)
    }
  },
}))

import {
  initTelemetry,
  recordApiTelemetry,
  recordUiError,
  resetTelemetryForTest,
} from '@/lib/telemetry'

describe('telemetry', () => {
  beforeEach(() => {
    resetTelemetryForTest()
    vi.clearAllMocks()
    initializeFaroMock.mockReturnValue({
      api: {
        pushMeasurement: pushMeasurementMock,
        pushEvent: pushEventMock,
        pushError: pushErrorMock,
      },
    })
  })

  it('does not initialize Faro when collectorUrl is blank', () => {
    expect(initTelemetry({ collectorUrl: '   ' })).toBeNull()
    expect(initializeFaroMock).not.toHaveBeenCalled()
  })

  it('initializes Faro with CORS trace propagation regexes for backend URLs', () => {
    initTelemetry({
      collectorUrl: 'https://faro-collector.grafana.net/collect/abc',
      appName: 'fintech-console-ui',
      environment: 'production',
      backendUrls: [
        'https://fintech-expense-tracker-rudy.onrender.com',
        'https://fintech-wallet-engine.onrender.com',
        '/relative-proxy-skip',
      ],
    })

    expect(initializeFaroMock).toHaveBeenCalledTimes(1)
    expect(initializeFaroMock).toHaveBeenCalledWith(
      expect.objectContaining({
        url: 'https://faro-collector.grafana.net/collect/abc',
        app: {
          name: 'fintech-console-ui',
          version: '1.0.0',
          environment: 'production',
        },
      })
    )
    expect(tracingCtorMock).toHaveBeenCalledWith({
      instrumentationOptions: {
        propagateTraceHeaderCorsUrls: [
          /^https:\/\/fintech-expense-tracker-rudy\.onrender\.com/,
          /^https:\/\/fintech-wallet-engine\.onrender\.com/,
        ],
      },
    })
  })

  it('records API latency measurements and pushes error events on non-2xx responses', () => {
    recordApiTelemetry({
      method: 'POST',
      path: '/api/transfers?foo=bar',
      status: 409,
      durationMs: 42.6,
      errorCode: 'OPTIMISTIC_LOCK_CONFLICT',
    })

    expect(pushMeasurementMock).toHaveBeenCalledWith({
      type: 'api_request',
      values: { duration_ms: 43 },
      context: {
        method: 'POST',
        path: '/api/transfers',
        status: '409',
        outcome: 'error',
        error_code: 'OPTIMISTIC_LOCK_CONFLICT',
      },
    })
    expect(pushEventMock).toHaveBeenCalledWith('api_error', expect.objectContaining({ status: '409' }))

    const err = new Error('render boom')
    recordUiError(err, { view: 'wallet' })
    expect(pushErrorMock).toHaveBeenCalledWith(err, { context: { view: 'wallet' } })
  })
})
