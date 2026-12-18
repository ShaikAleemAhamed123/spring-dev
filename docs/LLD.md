# Low-Level Design (LLD) — Fintech Financial Platform

---

## 1. Maven Reactor & Module Layout

Root aggregator [`pom.xml`](../pom.xml):
- **Parent:** `org.springframework.boot:spring-boot-starter-parent:3.4.13`
- **Coordinates:** `com.fintech:fintech-platform:1.0.0` (`<packaging>pom</packaging>`, `<java.version>21</java.version>`)
- **Modules (topological build order):**
  1. `common/authentication-library` (`com.fintech.common:authentication-library`)
  2. `common/observability-library` (`com.fintech.common:observability-library`)
  3. `01-junior-expense-tracker` (`com.fintech.benchmark:junior-expense-tracker`)
  4. `02-mid-sde2-fintech-wallet` (`com.fintech.benchmark:mid-sde2-fintech-wallet`)
- **Dependency Management:** Both `common/*` artifacts are pinned to `${project.version}` in root `<dependencyManagement>`; all Spring Boot, Micrometer, OpenTelemetry, Security, and H2 versions inherit cleanly from `spring-boot-starter-parent:3.4.13`.

---

## 2. Shared Authentication Starter (`common/authentication-library`)

### 2.1 Auto-Configuration & Profile Guard
Registered in [`META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`](../common/authentication-library/src/main/resources/META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports):
1. `CommonAuthAutoConfiguration` (`@ConditionalOnWebApplication(SERVLET)`, `@EnableConfigurationProperties(AuthProperties.class)`):
   - Exposes `ProblemDetailSecurityHandler`
   - Registers `requireExplicitAuthProfile(Environment)` `InitializingBean`: throws `IllegalStateException` unless **exactly one** of `no-auth`, `test-auth`, or `auth` is active. Environment profiles (`local`, `dev`, `perf`, `uat`, `prd`) do not satisfy or conflict with this check.
2. `ManagementSecurityConfig` (`@Order(1)`, always active): matches `management.server.port` when configured, else `${management.endpoints.web.base-path:/actuator}/**`; stateless, CSRF disabled, `permitAll()`.
3. `NoAuthSecurityConfig` (`@Order(2)`, `@Profile("no-auth")`): CORS via `AuthorizationSupport`, CSRF disabled, `frameOptions().sameOrigin()` (for H2 console), `permitAll()`.
4. `TestAuthSecurityConfig` (`@Order(2)`, `@Profile("test-auth")`): stateless, CSRF disabled, CORS enabled, registers `TestAuthFilter` before `UsernamePasswordAuthenticationFilter`, applies `AuthorizationSupport.authorizeRequests(...)`, wires `ProblemDetailSecurityHandler`.
5. `GoogleOAuthSecurityConfig` (`@Order(2)`, `@Profile("auth")`):
   - Validates Bearer tokens via `NimbusJwtDecoder` backed by `https://www.googleapis.com/oauth2/v3/certs`.
   - Enforces `JwtTimestampValidator`, `iss` in `{"https://accounts.google.com", "accounts.google.com"}`, `aud` contains resolved client ID (`common.auth.google.client-id` or `spring.security.oauth2.client.registration.google.client-id`), optional `email_verified == true`, and optional case-insensitive `allowedDomains`.
   - Extracts `"email"` as principal name (`googleJwtAuthenticationConverter`) and merges scope authorities with `common.auth.google.default-roles`.
   - Enables `.oauth2Login` (and `IF_REQUIRED` session policy) only if a `ClientRegistrationRepository` bean exists; otherwise remains `STATELESS` resource-server only.

### 2.2 Configuration Properties (`AuthProperties`, prefix `common.auth`)

| Property | Type / Default | Behavior |
| :--- | :--- | :--- |
| `common.auth.public-paths` | `List<String>` (`[]`) | Paths permitted without authentication on `@Order(2)` chains |
| `common.auth.required-roles` | `List<String>` (`[]`) | Roles required for non-public paths (`hasAnyRole`, strips optional `ROLE_` prefix); empty -> `authenticated()` |
| `common.auth.allowed-origins` | `List<String>` (`[]`) | Enables CORS on `/**` (`allowedOriginPatterns`, `GET/POST/PUT/PATCH/DELETE/OPTIONS`, allows `Authorization`, `Content-Type`, `traceparent`, `tracestate`, `baggage`, `maxAge=3600s`) |
| `common.auth.google.client-id` | `String` | Expected Google OAuth audience (`aud`) |
| `common.auth.google.require-verified-email` | `boolean` (`true`) | Rejects JWTs missing `email_verified=true` |
| `common.auth.google.allowed-domains` | `List<String>` (`[]`) | Optional email suffix whitelist |
| `common.auth.google.default-roles` | `List<String>` (`["USER"]`) | Roles granted to authenticated Google principals |
| `common.auth.test.bearer-token` | `String` | Shared secret token checked by `TestAuthFilter` |
| `common.auth.test.default-principal` | `String` (`""`) | Fixed email if set; blank generates `"perf-" + UUID8 + "@fintech.local"` per request |
| `common.auth.test.default-roles` | `List<String>` (`["USER"]`) | Roles granted to synthetic `test-auth` tokens |
| `common.auth.test.claims` | `Map<String, String>` (`{}`) | Extra JWT claims injected into synthetic `Jwt` |

### 2.3 Security `ProblemDetail` Response Format (`ProblemDetailSecurityHandler`)
- Content-Type: `application/problem+json`
- `401` (`commence`): `errorCode = "UNAUTHORIZED"`, `detail = "Authentication required"`, plus `title`, `instance`, `timestamp`.
- `403` (`handle`): `errorCode = "FORBIDDEN"`, `detail = "Insufficient permissions"`, plus `title`, `instance`, `timestamp`.

---

## 3. Shared Observability Starter (`common/observability-library`)

### 3.1 Environment Defaults (`ObservabilityDefaultsEnvironmentPostProcessor`)
Registered via [`META-INF/spring.factories`](../common/observability-library/src/main/resources/META-INF/spring.factories) at `Ordered.LOWEST_PRECEDENCE`, appending `MapPropertySource("commonObservabilityDefaults")` with `addLast(...)` so service YAML/env overrides win cleanly:

- **Always set:**
  - `management.endpoints.web.exposure.include = health,info,metrics,prometheus`
  - `management.endpoint.health.probes.enabled = true`
  - `management.metrics.distribution.percentiles-histogram.http.server.requests = true`
  - `management.tracing.sampling.probability = 1.0`
  - `server.tomcat.mbeanregistry.enabled = true`
- **OTLP Push Activation:** Checks `common.observability.otlp-endpoint` -> `GRAFANA_OTLP_ENDPOINT` -> `OTLP_ENDPOINT` (strips quotes and trailing `/`).
  - **Present:** enables OTLP export for metrics (`<base>/v1/metrics`, `step=15s`, `base-time-unit=seconds`), traces (`<base>/v1/traces`), logs (`<base>/v1/logs`), sets `logging.structured.format.console = ecs`, and propagates normalized `Authorization` header from `common.observability.otlp-auth-header` / `GRAFANA_OTLP_AUTH_HEADER` (converting `Basic%20` to `Basic ` and stripping optional `Authorization=` prefix).
  - **Absent:** sets `management.otlp.{metrics,tracing,logging}.export.enabled = false` (can still force structured console logs via `OBSERVABILITY_JSON_LOGS=true`).

### 3.2 Common Tags & `MetricsRecorder` (`CommonObservabilityAutoConfiguration`)
- **`MeterRegistryCustomizer<MeterRegistry>` (`commonMetricsTags`):** adds `application = ${spring.application.name:application}` and `environment = <first active profile not in {no-auth, test-auth, auth}, else "local">`.
- **`MetricsRecorder` API** ([`MetricsRecorder.java`](../common/observability-library/src/main/java/com/fintech/common/observability/metrics/MetricsRecorder.java)):
  - `increment(String name, String... tags)` -> Micrometer `Counter`
  - `recordDuration(String name, long elapsedNanos, String... tags)` & `recordDuration(String name, Duration, String... tags)` -> `Timer`
  - `recordValue(String name, double value, String... tags)` & `recordValue(String name, BigDecimal, String... tags)` -> `DistributionSummary`
  - `<T> T time(String timerName, Supplier<T> action, String... tags)` -> timed execution wrapper

---

## 4. Microservice Contracts

### 4.1 Baseline Comparison (`01` vs. Canonical `02`)

| Aspect | `01-junior-expense-tracker` (:8081) | `02-mid-sde2-fintech-wallet` (:8082, Template) |
| :--- | :--- | :--- |
| **Root Package** | `com.fintech.junior` | `com.fintech.sde2` |
| **DB / Pool** | H2 `expensedb` (`ddl-auto: update`), default Hikari | H2 `walletdb` (`ddl-auto: create-drop`), Hikari `FintechHikariPool` (`max=10`, `minIdle=5`, `connTimeout=2000ms`, `leak=3000ms`) |
| **Tomcat Threads** | Spring Boot default (`200`) | Bounded (`max: 20`, `min-spare: 5`) |
| **OSIV** | Default (`true`) | Disabled (`spring.jpa.open-in-view: false`) |
| **Transactions / Locks** | Naive (no `@Transactional`, no locks) | `@Transactional(READ_COMMITTED)`, ascending-ID `PESSIMISTIC_WRITE`, `@Version` optimistic lock, cross-bean `REQUIRES_NEW` audit |
| **Auth Config** | `public-paths: []`, `required-roles: []` (health is `/actuator/health`), `default-roles: [USER]` | `public-paths: [/api/health]`, `required-roles: [ENGINEER]`, `default-roles: [ENGINEER]` |
| **Exceptions** | Plain `RuntimeException` | `@RestControllerAdvice` (`GlobalExceptionHandler`) -> `ProblemDetail` + `fintech.wallet.errors` metric |
| **Async Pool** | None | `AsyncConfig.notificationExecutor` (`core=4`, `max=8`, `queue=50`, `CallerRunsPolicy`) |

### 4.2 `01-junior-expense-tracker` Endpoints & Metrics
- **Entities:** `Account` (`accounts`: `id`, `ownerName`, `accountType`, `balance`), `Expense` (`expenses`: `id`, `title`, `category`, `amount`, `createdAt`, `@ManyToOne Account account`).
- **Seed Data (`DataInitializer`):** `Alice` (`CHECKING`, `2500.00`), `Bob` (`SAVINGS`, `8000.00`), and 3 sample expenses when empty.
- **API:**
  - `/api/accounts`: `GET`, `GET /{id}`, `POST` (`201`), `PUT /{id}`, `DELETE /{id}` (`204`)
  - `/api/expenses`: `GET` (`?category=`), `POST` (`CreateExpenseRequest{accountId, title, category, amount}` -> `201`), `DELETE /{id}` (`204`)
- **Metrics:** `fintech.account.operations` (`operation`, `outcome`), `fintech.expense.operations` (`operation=list|record|delete`, `outcome`), `fintech.expense.recorded.amount`, `fintech.expense.operation.duration` (`operation=record`).

### 4.3 `02-mid-sde2-fintech-wallet` Data Model, Execution Flow & APIs

```mermaid
erDiagram
    WALLETS ||--o{ LEDGER_ENTRIES : "has entries"
    WALLETS {
        bigint id PK
        varchar owner_code UK
        varchar owner_name
        varchar currency
        numeric balance "precision 19 scale 4"
        numeric daily_limit "precision 19 scale 4"
        bigint version "JPA @Version optimistic lock"
    }
    LEDGER_ENTRIES {
        bigint id PK
        bigint wallet_id FK "idx_ledger_wallet_created"
        varchar entry_type "DEBIT | CREDIT"
        numeric amount "precision 19 scale 4"
        varchar reference_id
        timestamp created_at "idx_ledger_wallet_created"
    }
    AUDIT_RECORDS {
        bigint id PK
        varchar reference_id
        varchar event_type
        varchar detail
        timestamp created_at
    }
```

#### Transfer Execution Flow (`POST /api/transfers`)

```mermaid
sequenceDiagram
    participant C as Client / k6
    participant F as Auth Filter (@Order 2)
    participant TC as TransferController
    participant TS as TransferService
    participant AS as AuditLogService (REQUIRES_NEW)
    participant DB as Wallet / Ledger DB
    participant AN as ReceiptNotificationService (@Async)

    C->>F: POST /api/transfers (Bearer JWT + Valid TransferRequest)
    F->>TC: Authorized Principal (ROLE_ENGINEER)
    TC->>TS: transferPessimistic(fromId, toId, amount, refId)
    TS->>AS: recordAudit(refId, TRANSFER_ATTEMPT)
    AS->>DB: INSERT audit_records (committed independently)
    TS->>DB: SELECT ... FOR UPDATE wallet min(fromId, toId)
    TS->>DB: SELECT ... FOR UPDATE wallet max(fromId, toId)
    alt Insufficient Balance
        TS-->>TC: throw InsufficientFundsException (HTTP 422 ProblemDetail)
    else Sufficient Balance
        TS->>DB: UPDATE balances + INSERT DEBIT & CREDIT ledger_entries
        TS-->>TC: TransferReceipt
        TC->>AN: sendTransferReceipt(receipt) on notificationExecutor
        TC->>TC: MetricsRecorder (amount, transfers counter, duration timer)
        TC-->>C: HTTP 201 TransferApiResponse (asyncNotificationDispatched=true)
    end
```

#### API Endpoints, Error Mapping & Metrics (`02-mid-sde2-fintech-wallet`)
- **Endpoints:**
  - `GET /api/health` -> `{"status":"UP","service":"mid-sde2-fintech-wallet"}` (unauthenticated)
  - `GET /api/wallets` -> optimized `LEFT JOIN FETCH w.entries` (`JOIN_FETCH`, returns `preparedStatementsExecuted` via Hibernate `Statistics`)
  - `GET /api/wallets/entity-graph-demo` -> `@EntityGraph(attributePaths = "entries")` (`ENTITY_GRAPH`)
  - `GET /api/wallets/n-plus-one-demo` -> intentional naive lazy-load demo (`N_PLUS_ONE_NAIVE`)
  - `GET /api/wallets/explain-demo?walletId=1` -> `JdbcTemplate` `EXPLAIN ANALYZE` plan
  - `PATCH /api/wallets/{id}/limit` -> `@Version` optimistic update (`LimitUpdateResponse`)
  - `POST /api/transfers` -> `201 Created` (`TransferApiResponse`)
  - `POST /api/transfers/pitfall-demo` -> demonstrates `REQUIRES_NEW` proxy vs `this.` self-invocation behavior
  - `GET /api/diagnostics/pools` -> live Tomcat, `FintechHikariPool`, and `notificationExecutor` stats
- **`GlobalExceptionHandler` ProblemDetail Matrix:**
  - `WalletNotFoundException` -> `404` (`WALLET_NOT_FOUND`)
  - `InsufficientFundsException` -> `422` (`INSUFFICIENT_FUNDS`)
  - `ObjectOptimisticLockingFailureException` -> `409` (`OPTIMISTIC_LOCK_CONFLICT`)
  - `IllegalArgumentException` -> `400` (`INVALID_REQUEST`)
  - `MethodArgumentNotValidException` -> `400` (`VALIDATION_FAILED` + `fieldErrors`)
- **Custom Metrics:** `fintech.wallet.transfers` (`outcome`), `fintech.wallet.transfer.amount`, `fintech.wallet.transfer.duration` (`outcome`), `fintech.wallet.limit.updates` (`outcome`), `fintech.wallet.query.statements` (`strategy`), `fintech.wallet.notifications` (`outcome=dispatched`), `fintech.wallet.errors` (`error_code`, `status`).
- **Seed Data (`WalletDataInitializer`):** `WAL-ALICE` (`5000.0000`, limit `2000.0000`), `WAL-BOB` (`3000.0000`, limit `1500.0000`), `WAL-CAROL` (`10000.0000`, limit `5000.0000`) plus initial `CREDIT` ledger entries.

---

## 5. Frontend Architecture (`fintech-ui`)

- **Stack:** React 19.3, TypeScript (`~7.0.2`), Vite 8, Tailwind CSS v4, shadcn/ui + Radix UI, `oxlint`, Vitest 5 (`jsdom`).
- **Runtime Configuration (`src/lib/runtimeConfig.ts`):** Reads `window.__APP_CONFIG__` (generated at container startup by [`docker/40-env-config.sh`](../fintech-ui/docker/40-env-config.sh), served with `no-store` by [`nginx.conf`](../fintech-ui/nginx.conf)) before falling back to `import.meta.env`:
  - Keys: `VITE_EXPENSE_API_BASE_URL`, `VITE_WALLET_API_BASE_URL`, `VITE_GOOGLE_CLIENT_ID`, `VITE_FARO_COLLECTOR_URL`, `VITE_FARO_APP_NAME`, `VITE_FARO_ENV`.
- **Dev/Preview Proxy (`vite.config.ts`):** Routes `/expense-api/*` -> `http://127.0.0.1:8081` and `/wallet-api/*` -> `http://127.0.0.1:8082` on both Vite dev (`5173`) and preview (`4173`).
- **API & Auth (`src/api/httpClient.ts`, `src/lib/googleAuth.ts`, `src/components/AuthControls.tsx`):**
  - Tokens live in `sessionStorage` (`'fintech_auth_token'`). When `VITE_GOOGLE_CLIENT_ID` is populated, Google Identity Services renders Sign-In (`email` + expiration check); when omitted (e.g. `perf` / local `test-auth`), UI shows a manual Bearer token input.
  - `createHttpClient` attaches `Authorization: Bearer <token>`, parses JSON `ProblemDetail` via `ApiError.fromProblemDetail` (rendered cleanly by `ProblemDetailAlert`), and forwards `api_request` / `api_error` measurements to Faro.
- **Bundle Gzip Budgets (`scripts/check-bundle-budget.mjs`, `npm run perf:budget`):**
  - Max single `.js`: `220 kB` (`UI_MAX_JS_GZIP_KB`)
  - Max single `.css`: `20 kB` (`UI_MAX_CSS_GZIP_KB`)
  - Max total `dist/assets/`: `320 kB` (`UI_MAX_TOTAL_GZIP_KB`)
- **Tests (`vitest.config.ts`):** Includes `tests/**/*.test.{ts,tsx}`, runs setup cleanup in `tests/setup.ts` (`sessionStorage`, `__APP_CONFIG__`, `ResizeObserver` stub), and centralizes payload factories in `tests/fixtures.ts`.

---

## 6. Containerization, Observability & Performance Testing

### 6.1 Docker Multi-Stage Build Contract
- Every Dockerfile builds with **repo root (`.`)** as build context so Maven can resolve `pom.xml` and `common/*`.
- **Critical Maven Reactor Coupling:** Because [`01-junior-expense-tracker/Dockerfile`](../01-junior-expense-tracker/Dockerfile) and [`02-mid-sde2-fintech-wallet/Dockerfile`](../02-mid-sde2-fintech-wallet/Dockerfile) copy root `pom.xml` and run `mvn -B -pl <service> -am package -DskipTests`, Maven validates that **every `<module>` directory's `pom.xml` listed in root `pom.xml` exists inside the container image build context**. Adding a new `<module>` to root `pom.xml` requires adding `COPY <new-module>/pom.xml <new-module>/pom.xml` to existing backend Dockerfiles as well.

### 6.2 Local & Remote Observability
- **Local stack ([`observability/docker-compose.yml`](../observability/docker-compose.yml)):** `prom/prometheus:v3.2.1` + `grafana/grafana:11.6.0` using `network_mode: host`, anonymous Admin enabled, scraping `:9090`, `:8081/actuator/prometheus`, `:8082/actuator/prometheus` every `5s`.
- **Provisioned Dashboards (`observability/grafana/dashboards/`):**
  - `platform-jvm.json` (`Platform — JVM Internals`)
  - `platform-apm.json` (`Platform — APM (HTTP, JPA & Security)`)
  - `platform-infrastructure.json` (`Platform — Process, OS & Pool Infrastructure`)
  - `fintech-business.json` (`Fintech — Business Metrics (Wallet & Expenses)`)
  - All dashboards use a portable `$datasource` selector, single-select `$environment`, and `$application`.

### 6.3 Performance Suite (`perf-tests/`)
- **`common/config.js`:** `SERVICE_REGISTRY` maps service folders to `healthPath` and `local`/`perf` URLs. `PROFILES` defines `smoke` (`2 VUs`, `15s`), `load` (`15 req/s`, `45s`, `30 maxVUs`), and `stress` (`ramping-arrival-rate` up to `75 req/s`, `60 maxVUs`). When `env === 'perf'`, `capForRemoteFreeTier` throttles `load` (`rate <= 8`) and `stress` (`startRate <= 5`, `stages <= 12`, `maxVUs <= 15`), and raises `setupTimeout` to `210s`.
- **`common/http.js`:** `waitForHealthy` polls up to `180s` (`95s` per request fallback); `requestJson` enforces `http.expectedStatuses(...)` so intentional `409` contention does not count against HTTP failure rate.
- **`common/thresholds.js`:** Scopes `http_req_failed{scenario:default}`, `http_req_duration{scenario:default}`, and `checks{scenario:default}` away from `setup()`/`teardown()`.
- **`run.sh` & `common/perf_helper.py`:** Pre-warms health endpoints via `curl` (`180s`/`95s` on `perf`, `45s`/`5s` on `local`), captures logs + `--summary-export` (`p99` included via `--summary-trend-stats`), and generates `perf-tests/reports/index.html`, `$GITHUB_STEP_SUMMARY` tables, and `::error::` annotations.

---

## 7. CI/CD Workflows & Blueprint Contracts

| Workflow | Trigger | Discovery / Contract |
| :--- | :--- | :--- |
| [`pr-checks.yml`](../.github/workflows/pr-checks.yml) | PR -> `main` | Parses root `pom.xml` `<modules>` & reverse dependencies (BFS) + `**/package.json`; runs `maven-ci.yml` / `node-ci.yml` and reports required gatekeeper `PR Checks`. |
| [`maven-ci.yml`](../.github/workflows/maven-ci.yml) | `workflow_call` / dispatch | Temurin Java 21 + Maven cache; runs `mvn -B -pl <service> -am clean test` for root reactor modules. |
| [`node-ci.yml`](../.github/workflows/node-ci.yml) | `workflow_call` / dispatch | Node 22 + npm cache; runs `npm ci` + existing `lint`, `test`, `build` scripts. |
| [`docker-ghcr.yml`](../.github/workflows/docker-ghcr.yml) | `workflow_call` / dispatch | Builds `<service>/Dockerfile` (context `.`) and pushes `ghcr.io/<owner>/<repo>/<basename(service)>:<sha>` and `:<tag>`. |
| [`render-deploy.yml`](../.github/workflows/render-deploy.yml) | `workflow_call` / dispatch | Resolves service ID in Render API v1 via `render-<env>.yaml` (`name`/`rootDir`/`dockerfilePath`/`image.url` suffix), pushes Blueprint values + mapped `SYNC_SECRET_*` env vars (`GRAFANA_OTLP_ENDPOINT`, `GRAFANA_OTLP_AUTH_HEADER`, `VITE_FARO_COLLECTOR_URL`, `PERF_BEARER_TOKEN`), triggers `POST /services/{id}/deploys`. |
| [`main.yml`](../.github/workflows/main.yml) | `workflow_dispatch` | Coordinates `discover` -> `maven-ci` / `node-ci` -> `docker-ghcr` (`:<env>`) -> `render-deploy` (`deploy=true`), or promotes an existing `image-tag`. |
| [`perf-test.yml`](../.github/workflows/perf-test.yml) | `workflow_call` / dispatch | Discovers `perf-tests/services/*.js`; `local` builds JARs + Vite UI on runner and runs `k6`; `perf` looks up Render external URLs via `RENDER_API_KEY` + `render-perf.yaml`. |
