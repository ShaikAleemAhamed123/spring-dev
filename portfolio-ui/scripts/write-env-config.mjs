import fs from 'node:fs'
import path from 'node:path'

const DIST_DIR = path.resolve(import.meta.dirname, '..', 'dist')
const OUT_FILE = path.join(DIST_DIR, 'env-config.js')

const KEYS = [
  'VITE_SITE_URL',
  'VITE_DEFAULT_THEME',
  'VITE_GITHUB_USERNAME',
  'VITE_ENABLE_LIVE_GITHUB',
  'VITE_CONTACT_MODE',
  'VITE_CONTACT_API_BASE_URL',
  'VITE_FARO_COLLECTOR_URL',
  'VITE_FARO_APP_NAME',
  'VITE_FARO_ENV',
  'VITE_FARO_TRACK_GEOLOCATION',
]

function buildRuntimeConfig(env = process.env) {
  const entries = {}
  for (const key of KEYS) {
    entries[key] = typeof env[key] === 'string' ? env[key].trim() : ''
  }
  return entries
}

if (!fs.existsSync(DIST_DIR)) {
  console.error(`Missing build output directory: ${DIST_DIR}. Run "vite build" first.`)
  process.exit(1)
}

const payload = JSON.stringify(buildRuntimeConfig(), null, 2)
fs.writeFileSync(OUT_FILE, `window.__APP_CONFIG__ = ${payload};\n`, 'utf8')
console.log(`Generated ${path.relative(process.cwd(), OUT_FILE)}`)
