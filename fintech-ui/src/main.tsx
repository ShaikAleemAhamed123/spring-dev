import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { AppErrorBoundary } from '@/components/ErrorBoundary'
import { getConfigValue } from '@/lib/runtimeConfig'
import { initTelemetry } from '@/lib/telemetry'

initTelemetry({
  collectorUrl: getConfigValue('VITE_FARO_COLLECTOR_URL'),
  appName: getConfigValue('VITE_FARO_APP_NAME', 'fintech-console-ui'),
  environment: getConfigValue('VITE_FARO_ENV', import.meta.env.MODE),
  backendUrls: [
    getConfigValue('VITE_EXPENSE_API_BASE_URL'),
    getConfigValue('VITE_WALLET_API_BASE_URL'),
  ],
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>,
)
