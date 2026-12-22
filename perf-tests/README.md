# Performance Test Automation (`perf-tests/`)

Standard **Grafana k6** performance framework with a reusable shared library (`common/`) and per-service test suites (`services/`).

## Structure

- `common/config.js` — Service registry (`local` vs `perf` Render URLs), load profiles (`smoke`, `load`, `stress` capped gently on `perf`), and Render cold-start safe `setupTimeout`.
- `common/http.js` — Bearer auth header helpers (`test-auth`), startup/cold-start `waitForHealthy` warmup poller (`95s` per-request timeout fallback), and `requestJson` with explicit expected status handling (e.g., `409 Conflict` under optimistic locking concurrency).
- `common/thresholds.js` — Standardized latency (`p95`/`p99`) and error-rate SLO gates scoped to `{scenario:default}` so `setup()`/`teardown()` warmup requests never skew results.
- `common/perf_helper.py` — Resolves target URLs from `config.js` and generates highlighted PASS/FAIL `index.html`, Markdown step summaries, and GitHub Actions `::error::` annotations.
- `services/01-junior-expense-tracker.js` — Account + Expense CRUD baseline (`GET /api/accounts`, `GET /api/expenses`, `POST /api/expenses`, `DELETE /api/expenses/{id}`) using an isolated setup account.
- `services/02-mid-sde2-fintech-wallet.js` — Transfer concurrency (`POST /api/transfers` ping-pong `1 <-> 2` exercising `PESSIMISTIC_WRITE`), SQL strategy benchmark (`JOIN_FETCH` vs `ENTITY_GRAPH` vs `N_PLUS_ONE_NAIVE`), `@Version` optimistic limit updates (`200`/`409`), and Hikari/Tomcat diagnostics (`/api/diagnostics/pools`).
- `services/fintech-ui.js` — Static shell & runtime `/env-config.js` (`Cache-Control: no-store`) availability/latency check. For UI asset payload budgets, run `cd fintech-ui && npm run perf:budget`.
- `services/03-fintech-banking-core.js` — Session setup, seeded account ping-pong transfers (`POST /api/transfers` alternating direction with `1`-cent unique references), account/ledger reads, and pool diagnostics.
- `services/banking-ui.js` — Static shell & runtime `/env-config.js` (`Cache-Control: no-store`) availability/latency check. For UI asset payload budgets, run `cd banking-ui && npm run perf:budget`.
- `services/portfolio-ui.js` — Static shell, JSON-LD SEO markup, and `/env-config.js` (`Cache-Control: no-store`) availability/latency check (`runtime: static` Render CDN). For UI asset payload budgets, run `cd portfolio-ui && npm run perf:budget`.

## Running Locally

Start the backend services in **`local,test-auth`** mode (so requests stack as `perf-banker@fintech.local` or distinct `perf-<id>@fintech.local` users via `TestAuthFilter`) and optionally start the local Prometheus + Grafana stack:

```bash
# Terminal 1: Observability stack (http://localhost:3000)
docker compose -f observability/docker-compose.yml up -d

# Terminal 2-4: Backends with local,test-auth
mvn -pl 01-junior-expense-tracker spring-boot:run -Dspring-boot.run.profiles=local,test-auth
mvn -pl 02-mid-sde2-fintech-wallet spring-boot:run -Dspring-boot.run.profiles=local,test-auth
mvn -pl 03-fintech-banking-core spring-boot:run -Dspring-boot.run.profiles=local,test-auth

# Terminal 5-6 (optional if testing the UIs):
cd fintech-ui && npm run perf:budget && npx vite preview --port 5173
cd banking-ui && npm run perf:budget && npx vite preview --port 5174
cd portfolio-ui && npm run perf:budget && npx vite preview --port 5175
```

Run tests with [`run.sh`](./run.sh) (uses native `k6` if installed, or `docker run grafana/k6:latest` otherwise):

```bash
# Usage: ./perf-tests/run.sh <service|all> [smoke|load|stress] [local|perf]
./perf-tests/run.sh 02-mid-sde2-fintech-wallet load local
./perf-tests/run.sh all smoke local

# Against Render perf environment (heavy load/stress should stay local; use smoke on Render free tier):
PERF_BEARER_TOKEN=test-perf-token ./perf-tests/run.sh all smoke perf
```

### Reports

Each run automatically exports report files under `perf-tests/reports/` (gitignored):
- `index.html` — unified PASS/FAIL verdict dashboard highlighting breached thresholds, failed checks, and warmup/k6 error details across all tested services.
- `<service>-<profile>-<env>.html` — standalone k6 HTML web dashboard with interactive latency/throughput time-series charts (linked from `index.html`).
- `<service>-<profile>-<env>.json` — machine-readable JSON summary (`--summary-export` with `p(99)` stats).
- `<service>-<profile>-<env>.log` — captured warmup + k6 console output.

In GitHub Actions ([`.github/workflows/perf-test.yml`](../.github/workflows/perf-test.yml)), these reports are uploaded as the `k6-perf-reports-<env>-<profile>` workflow artifact, and failure summaries/annotations are posted directly to the Actions job summary.

## Adding a New Microservice Perf Suite

1. Register the service's `healthPath`, `local` port, and `perf` URL in `SERVICE_REGISTRY` inside `common/config.js` (or pass `-e BASE_URL=...` at runtime).
2. Add `perf-tests/services/<service-folder>.js` importing `common/config.js`, `common/http.js`, and `common/thresholds.js`.
3. Add domain assertions & custom `Trend`/`Counter` metrics cleanly — both `./perf-tests/run.sh` and [`.github/workflows/perf-test.yml`](../.github/workflows/perf-test.yml) pick up the new `<service-folder>.js` file automatically.
