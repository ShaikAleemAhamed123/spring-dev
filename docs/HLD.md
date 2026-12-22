# High-Level Design (HLD) — Fintech Financial Platform

## 1. System Context & Objectives

The **Fintech Financial Platform** (`com.fintech:fintech-platform`) is a multi-module Java 21 / Spring Boot 3.4.13 and React 19 / TypeScript monorepo built to establish consistent platform foundations across independent microservices:

- **Shared cross-cutting starters** (`common/authentication-library`, `common/observability-library`, `common/mail-library`) guarantee uniform security, `ProblemDetail` error contracts, OpenTelemetry context propagation, Prometheus/OTLP telemetry, structured logging, and configurable email delivery (Gmail API over HTTPS) for services that opt in.
- **Three runnable services** illustrate the architectural progression from a baseline CRUD service ([`01-junior-expense-tracker`](../01-junior-expense-tracker)) to a high-concurrency, bounded-resource engine ([`02-mid-sde2-fintech-wallet`](../02-mid-sde2-fintech-wallet) — the canonical template for new services) and a real-world-style retail banking core ([`03-fintech-banking-core`](../03-fintech-banking-core) — Google onboarding, accounts/balances/ledger, idempotent money movement, audit trails, and async mail notifications).
- **Three specialized web apps:** [`fintech-ui`](../fintech-ui) (01/02) and [`banking-ui`](../banking-ui) (03) run as Nginx SPA containers (`runtime: image`) with Google Identity Services / test Bearer tokens; [`portfolio-ui`](../portfolio-ui) runs as a zero-cold-start **Render Static Site** (`runtime: static`) with JSON-driven content, build-time Zod validation, and pluggable contact transport. All three share the `/env-config.js` runtime config contract and Grafana Faro RUM.
- **Automated quality, container, deployment, and k6 performance pipelines** auto-discover new modules from repository structure and GitOps values/per-service Blueprint conventions using Python automation scripts (`render/render.py`, `render/deploy.py`, `.github/scripts/*.py`, `perf-tests/common/perf_helper.py`).

---

## 2. System Topology & Container Architecture

Services follow a **database-per-service** boundary with zero synchronous or asynchronous service-to-service RPC today. Each backend runs as a self-contained Spring Boot HTTP API serving JSON (and RFC 9457-style `ProblemDetail` error payloads), while `fintech-ui` and `banking-ui` run as static Nginx SPA containers (or Vite dev/preview servers locally). `03-fintech-banking-core` optionally delivers notification email through the shared `MailService` (Gmail API over HTTPS port `443` using a Personal-mode Google OAuth refresh token).

```mermaid
flowchart LR
    User["Browser / k6 Load Runner"]

    subgraph UI["Frontend Consoles (fintech-ui :5173, banking-ui :5174 dev / :80 Nginx)"]
        SPA["React 19 SPA (fintech-ui)"]
        BankSPA["React 19 SPA (banking-ui)"]
        EnvCfg["Runtime /env-config.js"]
        FaroSDK["Grafana Faro Web SDK + Tracing"]
    end

    subgraph Services["Independent Backend Microservices (Spring Boot 3.4 + Java 21)"]
        Svc1["01-junior-expense-tracker (:8081)\nAccounts & Expenses CRUD"]
        Svc2["02-mid-sde2-fintech-wallet (:8082)\nConcurrent Wallet & Ledger Engine"]
        Svc3["03-fintech-banking-core (:8083)\nRetail Banking, Ledger & Mail"]
    end

    subgraph Common["Shared Platform Libraries"]
        AuthLib["common/authentication-library"]
        ObsLib["common/observability-library"]
        MailLib["common/mail-library"]
    end

    subgraph Data["Per-Service Data Stores (Embedded H2 Today)"]
        DB1["H2: expensedb"]
        DB2["H2: walletdb"]
        DB3["H2: bankingdb"]
    end

    subgraph Obs["Observability Backends"]
        Prom["Local Prometheus (:9090)\n5s Pull Scrape"]
        GrafLocal["Local Grafana (:3000)\n4 Provisioned Dashboards"]
        GrafCloud["Grafana Cloud\nOTLP Gateway + Faro Collector"]
    end

    MailProvider["Gmail API (HTTPS :443)\nOAuth2 refresh token (gmail.send)"]

    User --> SPA
    User --> BankSPA
    EnvCfg -. "window.__APP_CONFIG__" .-> SPA
    EnvCfg -. "window.__APP_CONFIG__" .-> BankSPA
    SPA -- "HTTPS + Authorization + traceparent" --> Svc1
    SPA -- "HTTPS + Authorization + traceparent" --> Svc2
    BankSPA -- "HTTPS + Authorization + traceparent" --> Svc3
    SPA -. "Optional Proxy in Dev (/expense-api, /wallet-api)" .-> Svc1
    BankSPA -. "Optional Proxy in Dev (/banking-api)" .-> Svc3
    FaroSDK -- "Web Vitals + Errors + Traces" --> GrafCloud

    Svc1 --> DB1
    Svc2 --> DB2
    Svc3 --> DB3
    Svc1 -. "Depends on" .-> Common
    Svc2 -. "Depends on" .-> Common
    Svc3 -. "Depends on" .-> Common
    Svc3 -. "MailService (when configured)" .-> MailProvider

    Prom -- "GET /actuator/prometheus" --> Svc1
    Prom -- "GET /actuator/prometheus" --> Svc2
    Prom -- "GET /actuator/prometheus" --> Svc3
    Prom --> GrafLocal
    Svc1 -- "OTLP /v1/{metrics,traces,logs} (when endpoint set)" --> GrafCloud
    Svc2 -- "OTLP /v1/{metrics,traces,logs} (when endpoint set)" --> GrafCloud
    Svc3 -- "OTLP /v1/{metrics,traces,logs} (when endpoint set)" --> GrafCloud
```

---

## 3. Architectural Pillars

### 3.1 Strict Orthogonality: Auth Profiles vs. Environment Profiles

Every backend service pulls `common/authentication-library`, which enforces at startup (`CommonAuthAutoConfiguration.requireExplicitAuthProfile`) that **exactly one** authentication profile is active (`no-auth`, `test-auth`, or `auth`), independent of deployment environment profiles (`local`, `dev`, `perf`, `uat`, `prd`):

| Profile Dimension | Allowed Values | Purpose |
| :--- | :--- | :--- |
| **Authentication Profile** (required, mutually exclusive) | `no-auth`, `test-auth`, `auth` | Selects the `@Order(2)` Spring Security filter chain (`permitAll`, shared Bearer token synthetic JWT, or Google OIDC/JWT validation). |
| **Environment Profile** (optional, defaults to `local` tag) | `local`, `dev`, `perf`, `uat`, `prd` | Configures environment-specific settings and populates the `environment` Micrometer tag on all metrics. |

Standard combinations via `SPRING_PROFILES_ACTIVE`:
- **Local developer run:** `local,no-auth` or `local,test-auth`
- **Local CI performance suite (`perf-local`):** `local,test-auth`
- **Render Performance (`render/values/perf/*.yaml` -> `render/generated-blueprints/perf/*.yaml`):** `perf,test-auth` — deliberately uses `test-auth` so k6 runs authorized requests without interactive Google OAuth flows. `02` mints distinct `perf-<8hex>@fintech.local` principals; `03` pins a stable `default-principal` (`perf-banker@fintech.local`) so signup/session and account/transfer flows work across requests.
- **Render Dev / UAT / Production (`render/values/{dev,uat,prd}/*.yaml` -> per-service Blueprints):** `dev,auth`, `uat,auth`, `prd,auth` — real Google OIDC ID tokens (`RS256` JWKS verification + `email_verified` check)

### 3.2 Shared Security & Error Contract

- **Dual Security Filter Chains:** Actuator management routes (`/actuator/**`, or dedicated management port when configured) stay isolated on an `@Order(1)` stateless chain so health checks and Prometheus scrapes never conflict with API auth rules on `@Order(2)`.
- **Public Health & Role Enforcement:** Services expose explicit health routes via `common.auth.public-paths` (e.g., `/api/health`) and protect domain endpoints via authenticated requests or `common.auth.required-roles` (e.g., `ENGINEER` on `02-mid-sde2-fintech-wallet`, `BANKING_USER` on `03-fintech-banking-core`).
- **CORS & Distributed Trace Headers:** Allowed origins come from `CORS_ALLOWED_ORIGINS` (`common.auth.allowed-origins`). CORS explicitly allows `Authorization`, `Content-Type`, `traceparent`, `tracestate`, and `baggage` so browser-to-backend OpenTelemetry trace propagation works across Render subdomains (`https://*.onrender.com`).
- **Uniform `ProblemDetail` Errors:** Security rejections (`401 UNAUTHORIZED`, `403 FORBIDDEN`) and domain exceptions (`400`, `403`, `404`, `409`, `422`) across all backends serialize RFC 9457 `application/problem+json` payloads carrying `errorCode`, `timestamp`, and optional `fieldErrors`. `fintech-ui` and `banking-ui` share the same `httpClient.ts` contract that translates every `ProblemDetail` into `ApiError` for consistent UX rendering.

### 3.3 Dual-Mode Observability (Pull Locally, Push in Cloud)

`common/observability-library` configures Spring Boot Actuator, Micrometer, OpenTelemetry tracing, and console logging without forcing cloud dependencies onto local runs:

1. **Always available locally (Pull mode):** `/actuator/prometheus` is exposed everywhere (paired with `observability/docker-compose.yml` running Prometheus scraping `:8081`, `:8082`, and `:8083` every `5s` + Grafana on `:3000`).
2. **Activated automatically in cloud deployments (Push mode):** When `GRAFANA_OTLP_ENDPOINT` (or `OTLP_ENDPOINT`) is supplied, `ObservabilityDefaultsEnvironmentPostProcessor` enables OTLP push for metrics (`/v1/metrics` every `15s`), traces (`/v1/traces` at `1.0` sampling), and logs (`/v1/logs`), plus Spring Boot ECS JSON console logging (`logging.structured.format.console=ecs`).
3. **End-to-End Frontend-to-Backend Tracing & Shared Faro Collector:** All three UIs (`fintech-ui`, `banking-ui`, and `portfolio-ui`) share the single repo-level `VITE_FARO_COLLECTOR_URL` collector (differentiated by `app` / `environment`; every UI origin such as `https://portfolio-ui-j3y5.onrender.com` must be allowlisted in that Faro app's **Allowed origins**). When set, `@grafana/faro-web-tracing` injects W3C `traceparent` headers onto API calls targeting `VITE_EXPENSE_API_BASE_URL`/`VITE_WALLET_API_BASE_URL` in `fintech-ui`, `VITE_BANKING_API_BASE_URL` in `banking-ui`, and `VITE_CONTACT_API_BASE_URL` (when set) in `portfolio-ui`, linking browser Web Vitals/errors to Spring Boot spans and logs (`traceId`/`spanId` in MDC). In `portfolio-ui` `prd`, public flag `VITE_FARO_TRACK_GEOLOCATION: "true"` pairs with Grafana Cloud **Settings → Geolocation → Level 3: City** for IP-based MaxMind location insights (no browser prompt; VPN/proxy/carrier-NAT users report the exit gateway city).
4. **Portable Dashboards:** Three platform dashboards (`platform-jvm.json`, `platform-apm.json`, `platform-infrastructure.json`) automatically support any new service inheriting `observability-library` via `$datasource`, `$environment` (single-select: `local`, `dev`, `perf`, `uat`, `prd`), and `$application`. Business-domain visualizations live separately in `fintech-business.json`.

### 3.4 Shared Mail Delivery (`common/mail-library`)

Services that send notifications (currently `03-fintech-banking-core`) use the shared `MailService` abstraction rather than wiring Jakarta Mail directly; `01` and `02` deliberately stay mail-free:

- **Transport Selection:** when all three `common.mail.gmail.*` OAuth credentials (`client-id`, `client-secret`, `refresh-token`, sourced from `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`) are non-blank, `GmailApiMailService` is registered. It exchanges the refresh token at `https://oauth2.googleapis.com/token` for a cached short-lived access token and calls `POST https://gmail.googleapis.com/gmail/v1/users/me/messages/send` over HTTPS port `443` with a base64url-encoded MIME message. This is the delivery path on Render Free, where outbound SMTP ports `25`/`465`/`587` are blocked. There is no SMTP or Brevo implementation; a custom `MailService` bean overrides the provider.
- **OAuth Project Separation:** `GOOGLE_CLIENT_ID` remains the public Web client ID for Google Sign-In/ID-token audience validation (`spring-dev` project). Gmail sending uses a separate Personal-mode project/client scoped only to `https://www.googleapis.com/auth/gmail.send` (`GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, and sender `SPRING_MAIL_USERNAME`). Personal mode limits authorization to the creator Gmail account, needs no domain/test users/publishing/verification, and its refresh token does not expire after 7 days; existing External/Internal projects cannot be converted to Personal mode. Keeping the projects separate isolates Gmail consent/branding changes from user sign-in. See [`render/README.md`](../render/README.md#gmail-api-mail-delivery-personal-mode-sender-project).
- **Defaults & Opt-Out:** `common.mail.gmail.sender` (env `SPRING_MAIL_USERNAME`) is the `From` Gmail address; application-level defaults live under `common.mail.*` (`enabled`, `reply-to`, `subject-prefix`, `encoding`) and `common.mail.gmail.*` (`sender-name`, `token-url`, `send-url`, `connect-timeout`, `read-timeout`). Auto-configuration registers the provider only when `common.mail.enabled` is `true` and all Gmail credentials are present; otherwise no `MailService` bean is created. `03-fintech-banking-core` injects `ObjectProvider<MailService>`, so it boots and reports `notificationQueued: false`/`welcomeEmailQueued: false` when mail is not configured.
- **Extensible Message Model:** Immutable `MailMessage` builder supports plain-text and/or HTML bodies, `to`/`cc`/`bcc`, per-message `replyTo`, attachments, and custom headers. Any service can override the `MailService` bean to plug in another provider without touching callers.
- **Bounded Offloading & Failure Isolation:** `MailService.send(...)` is synchronous so callers control delivery latency via their bounded executor — `03-fintech-banking-core` dispatches welcome/account/deposit/withdrawal/transfer debit-credit emails on the bounded `notificationExecutor` (`core=4`, `max=8`, `queue=50`, `CallerRunsPolicy`) after the transaction commits. Delivery exceptions are logged and metered (`fintech.banking.emails` with `outcome=failed`) without failing the API request.

### 3.5 Data Integrity, Concurrency & Resource Isolation Design

Project `02-mid-sde2-fintech-wallet` defines the expected architectural standard for transactional backends in this monorepo, and `03-fintech-banking-core` applies the same standards to banking operations:

- **Strict Connection & Thread Boundaries:** `spring.jpa.open-in-view: false` keeps database connections out of web rendering. HikariCP pool size (`maximum-pool-size: 10`, fail-fast `connection-timeout: 2000ms`) is intentionally smaller than Tomcat's worker threads (`max: 20`) to surface connection starvation early via `leak-detection-threshold: 3000ms`.
- **Contention-Appropriate Locking:**
  - High-contention financial balance mutations (wallet transfers in `02`; deposits, withdrawals, and transfers in `03`) use `Isolation.READ_COMMITTED` + `PESSIMISTIC_WRITE` (`SELECT ... FOR UPDATE`); two-account operations acquire locks in strict **ascending entity ID order** (`minId -> maxId`) to eliminate deadlocks.
  - Low-contention mutations use `@Version` optimistic locking (daily limits in `02`; customer profile and bank account rows in `03`), mapping `ObjectOptimisticLockingFailureException` cleanly to `HTTP 409 OPTIMISTIC_LOCK_CONFLICT`.
- **Idempotency & Audit Trails:** `03` keys every deposit/withdrawal/transfer by unique `referenceId`, returning `HTTP 200` with `replay: true` for identical retries and `409 REFERENCE_CONFLICT` for parameter mismatches. Non-repudiable audit trails cross a Spring bean boundary into `AuditLogService`/`AuditRecord` using `Propagation.REQUIRES_NEW` (avoiding Spring AOP `this.` self-invocation traps) so failed attempts remain audited even when the outer transaction rolls back.
- **Query Discipline & Async Offloading:** List paths eliminate `1 + N` Hibernate statements using `JOIN FETCH` or `@EntityGraph`, while post-commit receipt notifications run asynchronously on a bounded `ThreadPoolTaskExecutor` (`notificationExecutor`) so slow downstream I/O never blocks Tomcat/HikariCP resources.

---

## 4. Runtime Configuration & Edge Delivery (`fintech-ui`, `banking-ui`, `portfolio-ui`)

Render deploys each environment for `fintech-ui` and `banking-ui` from the **same immutable container image tag per UI (`ghcr.io/.../fintech-ui:<env>`, `ghcr.io/.../banking-ui:<env>`)** without rebuilding per environment URL; `portfolio-ui` runs as a **Render Static Site (`runtime: static`)** and emits `dist/env-config.js` at build time via `scripts/write-env-config.mjs`:

1. Both models write `/env-config.js` (`window.__APP_CONFIG__`) from environment variables (`40-env-config.sh` at container boot for Docker UIs; `write-env-config.mjs` after `vite build` for `portfolio-ui`):
   - `fintech-ui`: `VITE_EXPENSE_API_BASE_URL`, `VITE_WALLET_API_BASE_URL`, `VITE_GOOGLE_CLIENT_ID`, `VITE_FARO_COLLECTOR_URL`, `VITE_FARO_APP_NAME`, `VITE_FARO_ENV`.
   - `banking-ui`: `VITE_BANKING_API_BASE_URL`, `VITE_GOOGLE_CLIENT_ID`, `VITE_FARO_COLLECTOR_URL`, `VITE_FARO_APP_NAME`, `VITE_FARO_ENV`.
   - `portfolio-ui`: `VITE_SITE_URL`, `VITE_DEFAULT_THEME` (`graphite` / Carbon), `VITE_GITHUB_USERNAME`, `VITE_ENABLE_LIVE_GITHUB`, `VITE_CONTACT_MODE`, `VITE_CONTACT_API_BASE_URL`, `VITE_FARO_COLLECTOR_URL`, `VITE_FARO_APP_NAME`, `VITE_FARO_ENV`, `VITE_FARO_TRACK_GEOLOCATION` (`"true"` in `prd`, `"false"` elsewhere).
2. Each UI's Nginx config / Render Static headers serve `/env-config.js` with `Cache-Control: no-store, no-cache, must-revalidate` so browsers never cache stale config across deployments.
3. `index.html` loads `/env-config.js` synchronously before the React entrypoint, and `runtimeConfig.ts` reads `window.__APP_CONFIG__` first, falling back to Vite's `import.meta.env` for local `npm run dev`.
4. In `perf` (`render/values/perf/fintech-ui.yaml` and `render/values/perf/banking-ui.yaml`), `VITE_GOOGLE_CLIENT_ID` is intentionally omitted for both UIs so `AuthControls.tsx` presents a manual Bearer token field instead of Google Sign-In.

---

## 5. CI/CD, Multi-Environment Delivery & Perf Testing

```mermaid
flowchart TD
    PR["Pull Request -> main"] --> Detect["PR Checks: detect job\n(Git diff + Maven reverse-dep BFS + Node scan)"]
    Detect --> PRMaven["maven-ci.yml (-pl <svc> -am clean test)"]
    Detect --> PRNode["node-ci.yml (npm ci, lint, test, build)"]
    PRMaven --> Gate["PR Gatekeeper: 'PR Checks'"]
    PRNode --> Gate

    Manual["Manual Dispatch: main.yml\n(env, service, push-images, deploy, image-tag)"] --> CI["maven-ci + node-ci"]
    CI --> BuildPush["docker-ghcr.yml\nPush :<sha> and :<env> to GHCR"]
    BuildPush --> Deploy["render-deploy.yml\nSync per-service Blueprint values + GH Secrets -> Render API Deploy"]

    PerfTrigger["Manual / Workflow Call: perf-test.yml"] --> EnvChoice{"environment?"}
    EnvChoice -- "local" --> PerfLocal["Perf Local:\nBuild JARs + Vite UIs on runner -> k6 suites"]
    EnvChoice -- "perf" --> PerfRemote["Perf Render:\nResolve Render URLs -> curl warmup -> k6 suites"]
    PerfLocal --> Summary["perf_helper.py summarize:\nindex.html + Step Summary + ::error annotations + Artifact zip"]
    PerfRemote --> Summary
```

### Environments Matrix

| Environment | Values -> per-service Blueprints | Backend Profile | Auth Mode | Target Infra |
| :--- | :--- | :--- | :--- | :--- |
| `local` | Local run / `perf-local` CI | `local,no-auth` or `local,test-auth` | Disabled or test Bearer | Localhost / GH Runner (`H2` mem + optional local Prometheus/Grafana) |
| `dev` | `render/values/dev/<service>.yaml` -> `render/generated-blueprints/dev/<service>.yaml` | `dev,auth` | Google OIDC | Render Free Tier (`*-dev.onrender.com`) + Grafana Cloud |
| `perf` | `render/values/perf/<service>.yaml` -> `render/generated-blueprints/perf/<service>.yaml` | `perf,test-auth` | Shared Bearer (`PERF_BEARER_TOKEN`) | Render Free Tier (`*-perf.onrender.com`) + Grafana Cloud |
| `uat` | `render/values/uat/<service>.yaml` -> `render/generated-blueprints/uat/<service>.yaml` | `uat,auth` | Google OIDC | Render Free Tier (`*-uat.onrender.com`) + Grafana Cloud |
| `prd` | `render/values/prd/<service>.yaml` -> `render/generated-blueprints/prd/<service>.yaml` | `prd,auth` | Google OIDC | Render Free Tier (`fintech-*.onrender.com`) + Grafana Cloud |

All public env vars live in `render/values/<env>/<service>.yaml` (`publicEnvVars`) and are rendered into one-service-per-Blueprint YAML under `render/generated-blueprints/<env>/<service>.yaml`; because Render `fromService` cannot cross Blueprint boundaries, UI API URLs are explicit public values (e.g. `https://fintech-banking-core-dev.onrender.com`). `render/values/{dev,uat,prd}/03-fintech-banking-core.yaml` additionally declares `SPRING_MAIL_USERNAME` (sender Gmail address), `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, and `GMAIL_REFRESH_TOKEN` (`secretEnvVars` -> `sync: false`), synced from GitHub Secrets through `render-deploy.yml`; the Gmail OAuth credentials select `GmailApiMailService` over HTTPS and work on Render Free. When no mail provider is configured, banking APIs return `notificationQueued: false`. `python3 render/render.py check` enforces values/blueprint parity and explicit `SYNC_SECRET_*` mappings in PR Checks and before `main.yml` deploy. `main.yml` accepts comma-separated service folders (or `all`) so multiple services can be deployed in one environment in one dispatch.

---

## 6. Architectural Constraints & Future Evolution

1. **In-Memory H2 Persistence:** All three current services use embedded H2 (`DB_CLOSE_DELAY=-1`), so state resets whenever a Render free instance restarts or scales to zero. Production multi-replica deployments require swapping the JDBC driver/dialect to a managed external database (e.g., PostgreSQL + Flyway/Liquibase migrations).
2. **Render Free Tier Cold Starts & Quotas:** Free Render containers sleep after inactivity (cold boots of `12s`–`90s+`) and share monthly workspace free-instance hours; `perf-tests/run.sh` pre-warms targets (`curl` up to `180s` / `95s` per attempt) before k6 runs, and `config.js` caps `perf` `load`/`stress` arrival rates (`maxVUs <= 15`).
3. **Standalone Runner Assumptions for `perf-local`:** GitHub Actions `perf-local` runs only standalone H2 JARs on the runner; once services adopt external brokers/databases or call downstream microservices, `perf-local` will need Testcontainers/Docker Compose services and WireMock stubs (while full integrated `perf` runs may require a self-hosted runner inside a private VPC).
4. **Module Discovery Coupling:** CI/CD, Docker builds, Blueprint resolution, and k6 scripts assume **one consistent folder basename** across root `pom.xml`, GHCR (`ghcr.io/<owner>/<repo>/<folder>:<env>`), `render/values/<env>/<folder>.yaml` / `render/generated-blueprints/<env>/<folder>.yaml` (`image.url`), and `perf-tests/services/<folder>.js`.
