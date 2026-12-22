import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'

const DIST_ASSETS_DIR = path.resolve(import.meta.dirname, '..', 'dist', 'assets')

// Gzipped asset budgets (decimal kB matching Vite build output).
const BUDGETS_KB = {
  maxSingleJsGzipKb: Number(process.env.UI_MAX_JS_GZIP_KB || 220),
  maxSingleCssGzipKb: Number(process.env.UI_MAX_CSS_GZIP_KB || 20),
  maxTotalAssetsGzipKb: Number(process.env.UI_MAX_TOTAL_GZIP_KB || 320),
}

if (!fs.existsSync(DIST_ASSETS_DIR)) {
  console.error(`Missing build output: ${DIST_ASSETS_DIR}. Run "npm run build" first.`)
  process.exit(1)
}

const files = fs.readdirSync(DIST_ASSETS_DIR).sort()
let totalGzipBytes = 0
let maxJsGzipKb = 0
let maxCssGzipKb = 0
const failures = []

console.log('Frontend Asset Performance Budget Report:')
for (const file of files) {
  const fullPath = path.join(DIST_ASSETS_DIR, file)
  if (!fs.statSync(fullPath).isFile()) {
    continue
  }
  const buf = fs.readFileSync(fullPath)
  const rawKb = buf.length / 1000
  const gzipBytes = zlib.gzipSync(buf).length
  const gzipKb = gzipBytes / 1000
  totalGzipBytes += gzipBytes

  console.log(`  - ${file}: raw=${rawKb.toFixed(2)} kB, gzip=${gzipKb.toFixed(2)} kB`)

  if (file.endsWith('.js')) {
    maxJsGzipKb = Math.max(maxJsGzipKb, gzipKb)
    if (gzipKb > BUDGETS_KB.maxSingleJsGzipKb) {
      failures.push(`${file} gzip ${gzipKb.toFixed(2)} kB exceeds ${BUDGETS_KB.maxSingleJsGzipKb} kB budget`)
    }
  } else if (file.endsWith('.css')) {
    maxCssGzipKb = Math.max(maxCssGzipKb, gzipKb)
    if (gzipKb > BUDGETS_KB.maxSingleCssGzipKb) {
      failures.push(`${file} gzip ${gzipKb.toFixed(2)} kB exceeds ${BUDGETS_KB.maxSingleCssGzipKb} kB budget`)
    }
  }
}

const totalGzipKb = totalGzipBytes / 1000
console.log(
  `Summary: maxJsGzip=${maxJsGzipKb.toFixed(2)} kB (limit ${BUDGETS_KB.maxSingleJsGzipKb} kB), ` +
    `maxCssGzip=${maxCssGzipKb.toFixed(2)} kB (limit ${BUDGETS_KB.maxSingleCssGzipKb} kB), ` +
    `totalAssetsGzip=${totalGzipKb.toFixed(2)} kB (limit ${BUDGETS_KB.maxTotalAssetsGzipKb} kB)`
)

if (totalGzipKb > BUDGETS_KB.maxTotalAssetsGzipKb) {
  failures.push(`Total assets gzip ${totalGzipKb.toFixed(2)} kB exceeds ${BUDGETS_KB.maxTotalAssetsGzipKb} kB budget`)
}

if (failures.length > 0) {
  for (const msg of failures) {
    console.error(`BUDGET FAILED: ${msg}`)
  }
  process.exit(1)
}

console.log('UI bundle performance budget PASSED.')
