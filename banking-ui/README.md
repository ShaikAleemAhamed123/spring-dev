# Fintech Banking Console (`banking-ui`)

React 19 + TypeScript + Vite 8 + Tailwind CSS v4 + shadcn/ui frontend for
[`03-fintech-banking-core`](../03-fintech-banking-core).

## Features

- Google sign-up/sign-in exchange through `POST /api/auth/session` (with manual Bearer token
  fallback when `VITE_GOOGLE_CLIENT_ID` is blank, e.g. `perf` / local `test-auth`).
- Customer session summary showing profile timeline, default onboarding account, and queued
  welcome notification.
- Accounts table with balances, status badges, ledger selection, and account opening
  (`CHECKING`/`SAVINGS`, currency, initial deposit, nickname).
- Deposit/withdraw form with idempotent reference IDs and async email receipt indicator.
- Transfer form with destination account number, reference ID, and debit/credit alerts.
- Double-entry ledger view and live runtime thread/connection pool diagnostics.

## Runtime Configuration

`src/lib/runtimeConfig.ts` reads `window.__APP_CONFIG__` injected at container startup by
[`docker/40-env-config.sh`](docker/40-env-config.sh) (served `no-store` by `nginx.conf`) and falls
back to Vite build-time env vars:

| Key | Purpose |
| :--- | :--- |
| `VITE_BANKING_API_BASE_URL` | Banking Core base URL (default `/banking-api` proxy in dev/preview). |
| `VITE_GOOGLE_CLIENT_ID` | Google Identity Services client ID; blank enables manual Bearer input. |
| `VITE_FARO_COLLECTOR_URL` | Optional Grafana Faro collector URL for RUM/tracing. |
| `VITE_FARO_APP_NAME` | Faro application name (`banking-ui`). |
| `VITE_FARO_ENV` | Faro environment tag (`local`, `dev`, `perf`, `uat`, `prd`). |

In development and preview, Vite proxies `/banking-api/*` to `http://127.0.0.1:8083`
(dev port `5174`, preview port `4174`).

## Run & Verify

```bash
cd ~/dev/banking-ui
npm ci
npm run dev        # http://localhost:5174 (expects 03-fintech-banking-core on :8083)

npm run lint       # oxlint
npm test           # Vitest/jsdom suite (tests/)
npm run build      # tsc -b && vite build
npm run perf:budget # build + gzip asset budget check
```

Auth flows:

- `no-auth` local backend: leave Bearer token empty.
- `test-auth` local/perf backend: paste `PERF_BEARER_TOKEN` (default `test-perf-token`) and click **Apply**.
- `auth` (Google OAuth): set `VITE_GOOGLE_CLIENT_ID` to render the Google Sign-In button.

## Docker

Build from the repo root (`docker build -f banking-ui/Dockerfile -t banking-ui .`) so
`banking-ui/package.json` and `banking-ui/package-lock.json` resolve; the multi-stage Dockerfile
builds the SPA with Node 22 and serves it via Nginx with runtime env config generation.
