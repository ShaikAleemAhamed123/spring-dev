import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { AppErrorBoundary } from '@/components/common/ErrorBoundary'
import { getBooleanConfig, getConfigValue } from '@/lib/runtimeConfig'
import { initTelemetry } from '@/lib/telemetry'

const contactApiUrl = getConfigValue('VITE_CONTACT_API_BASE_URL')

void initTelemetry({
  collectorUrl: getConfigValue('VITE_FARO_COLLECTOR_URL'),
  appName: getConfigValue('VITE_FARO_APP_NAME', 'portfolio-ui'),
  environment: getConfigValue('VITE_FARO_ENV', import.meta.env.MODE),
  backendUrls: contactApiUrl ? [contactApiUrl] : [],
  trackGeolocation: getBooleanConfig('VITE_FARO_TRACK_GEOLOCATION', false),
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>
)
