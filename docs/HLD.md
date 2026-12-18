# High-Level Design (HLD) — Fintech Financial Platform

## 1. System Context & Objectives

The **Fintech Financial Platform** (`com.fintech:fintech-platform`) is a multi-module Java 21 / Spring Boot 3.4.13 and React 19 / TypeScript monorepo built to establish consistent platform foundations across independent microservices:

- **Shared cross-cutting starters** (`common/authentication-library`, `common/observability-library`) guarantee uniform security, `ProblemDetail` error contracts, OpenTelemetry context propagation, Prometheus/OTLP telemetry, and structured logging across every backend service.
- **Two runnable benchmark services** illustrate the architectural progression from a baseline CRUD service ([`01-junior-expense-tracker`](../01-junior-expense-tracker)) to a high-concurrency, bounded-resource microservice ([`02-mid-sde2-fintech-wallet`](../02-mid-sde2-fintech-wallet) — the canonical template for new services).
- **One unified web console** ([`fintech-ui`](../fintech-ui)) integrates with both backends via runtime-injected environment configuration, Google Identity Services (or test Bearer tokens), and Grafana Faro Real User Monitoring (RUM).
- **Automated quality, container, deployment, and k6 performance pipelines** auto-discover new modules from repository structure and Blueprint conventions.

---

## 2. System Topology & Container Architecture

Services follow a **database-per-service** boundary with zero synchronous or asynchronous service-to-service RPC today. Each backend runs as a self-contained Spring Boot HTTP API serving JSON (and RFC 9457-style `ProblemDetail` error payloads), while `fintech-ui` runs as a static Nginx SPA container (or Vite dev/preview server locally).

```mermaid
flowchart LR
    User["Browser / k6 Load Runner"]

    subgraph UI["Frontend Console (:5173 dev / :80 Nginx)"]
        SPA["React 19 SPA (fintech-ui)"]
        EnvCfg["Runtime /env-config.js"]
        FaroSDK["Grafana Faro Web SDK + Tracing"]
    end

    subgraph Services["Independent Backend Microservices (Spring Boot 3.4 + Java 21)"]
        Svc1["01-junior-expense-tracker (:8081)\nAccounts & Expenses CRUD"]
        Svc2["02-mid-sde2-fintech-wallet (:8082)\nConcurrent Wallet & Ledger Engine"]
        SvcN["03-<future-service> (:808x)\nReuses common/* starters"]
    end

    subgraph Common["Shared Platform Libraries"]
        AuthLib["common/authentication-library"]
        ObsLib["common/observability-library"]
    end

    subgraph Data["Per-Service Data Stores (Embedded H2 Today)"]
        DB1["H2: expensedb"]
        DB2["H2: walletdb"]
    end

    subgraph Obs["Observability Backends"]
        Prom["Local Prometheus (:9090)\n5s Pull Scrape"]
        GrafLocal["Local Grafana (:3000)\n4 Provisioned Dashboards"]
        GrafCloud["Grafana Cloud\nOTLP Gateway + Faro Collector"]
    end

    User --> SPA
    EnvCfg -. "window.__APP_CONFIG__" .-> SPA
    SPA -- "HTTPS + Authorization + traceparent" --> Svc1
    SPA -- "HTTPS + Authorization + traceparent" --> Svc2
    SPA -. "Optional Proxy in Dev (/expense-api, /wallet-api)" .-> Svc1
    FaroSDK -- "Web Vitals + Errors + Traces" --> GrafCloud

    Svc1 --> DB1
    Svc2 --> DB2
    Svc1 -. "Depends on" .-> Common
    Svc2 -. "Depends on" .-> Common
    SvcN -. "Depends on" .-> Common

    Prom -- "GET /actuator/prometheus" --> Svc1
    Prom -- "GET /actuator/prometheus" --> Svc2
    Prom --> GrafLocal
    Svc1 -- "OTLP /v1/{metrics,traces,logs} (when endpoint set)" --> GrafCloud
    Svc2 -- "OTLP /v1/{metrics,traces,logs} (when endpoint set)" --> GrafCloud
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
- **Render Performance (`render-perf.yaml`):** `perf,test-auth` — deliberately uses `test-auth` so concurrent k6 requests mint distinct `perf-<8hex>@fintech.local` principals without needing interactive Google OAuth flows
- **Render Dev / UAT / Production (`render-{dev,uat,prd}.yaml`):** `dev,auth`, `uat,auth`, `prd,auth` — real Google OIDC ID tokens (`RS256` JWKS verification + `email_verified` check)

### 3.2 Shared Security & Error Contract

- **Dual Security Filter Chains:** Actuator management routes (`/actuator/**`, or dedicated management port when configured) stay isolated on an `@Order(1)` stateless chain so health checks and Prometheus scrapes never conflict with API auth rules on `@Order(2)`.
- **Public Health & Role Enforcement:** Services expose explicit health routes via `common.auth.public-paths` (e.g., `/api/health`) and protect domain endpoints via authenticated requests or `common.auth.required-roles` (e.g., `ENGINEER` on `02-mid-sde2-fintech-wallet`).
- **CORS & Distributed Trace Headers:** Allowed origins come from `CORS_ALLOWED_ORIGINS` (`common.auth.allowed-origins`). CORS explicitly allows `Authorization`, `Content-Type`, `traceparent`, `tracestate`, and `baggage` so browser-to-backend OpenTelemetry trace propagation works across Render subdomains (`https://*.onrender.com`).
- **Uniform `ProblemDetail` Errors:** Both security rejections (`401 UNAUTHORIZED`, `403 FORBIDDEN`) and domain exceptions (`404`, `409`, `422`, `400`) serialize RFC 9457 `application/problem+json` payloads carrying `errorCode`, `timestamp`, and optional `fieldErrors`. `fintech-ui`'s `httpClient.ts` translates every `ProblemDetail` into `ApiError` for consistent UX rendering.

### 3.3 Dual-Mode Observability (Pull Locally, Push in Cloud)

`common/observability-library` configures Spring Boot Actuator, Micrometer, OpenTelemetry tracing, and console logging without forcing cloud dependencies onto local runs:

1. **Always available locally (Pull mode):** `/actuator/prometheus` is exposed everywhere (paired with `observability/docker-compose.yml` running Prometheus scraping `:8081` and `:8082` every `5s` + Grafana on `:3000`).
2. **Activated automatically in cloud deployments (Push mode):** When `GRAFANA_OTLP_ENDPOINT` (or `OTLP_ENDPOINT`) is supplied, `ObservabilityDefaultsEnvironmentPostProcessor` enables OTLP push for metrics (`/v1/metrics` every `15s`), traces (`/v1/traces` at `1.0` sampling), and logs (`/v1/logs`), plus Spring Boot ECS JSON console logging (`logging.structured.format.console=ecs`).
3. **End-to-End Frontend-to-Backend Tracing:** When `VITE_FARO_COLLECTOR_URL` is set in `fintech-ui`, `@grafana/faro-web-tracing` injects W3C `traceparent` headers onto API calls targeting `VITE_EXPENSE_API_BASE_URL` and `VITE_WALLET_API_BASE_URL`, linking browser Web Vitals/errors to Spring Boot spans and logs (`traceId`/`spanId` in MDC).
4. **Portable Dashboards:** Three platform dashboards (`platform-jvm.json`, `platform-apm.json`, `platform-infrastructure.json`) automatically support any new service inheriting `observability-library` via `$datasource`, `$environment` (single-select: `local`, `dev`, `perf`, `uat`, `prd`), and `$application`. Business-domain visualizations live separately in `fintech-business.json`.

### 3.4 Data Integrity, Concurrency & Resource Isolation Design

Project `02-mid-sde2-fintech-wallet` defines the expected architectural standard for transactional backends in this monorepo:

- **Strict Connection & Thread Boundaries:** `spring.jpa.open-in-view: false` keeps database connections out of web rendering. HikariCP pool size (`maximum-pool-size: 10`, fail-fast `connection-timeout: 2000ms`) is intentionally smaller than Tomcat's worker threads (`max: 20`) to surface connection starvation early via `leak-detection-threshold: 3000ms`.
- **Contention-Appropriate Locking:**
  - High-contention financial balance mutations use `Isolation.READ_COMMITTED` + `PESSIMISTIC_WRITE` (`SELECT ... FOR UPDATE`) acquired in strict **ascending entity ID order** (`minId -> maxId`) to eliminate deadlocks.
  - Low-contention configuration mutations (daily limits) use `@Version` optimistic locking, mapping `ObjectOptimisticLockingFailureException` cleanly to `HTTP 409 OPTIMISTIC_LOCK_CONFLICT`.
- **Transaction Boundaries:** Non-repudiable audit trails cross a Spring bean boundary into `AuditLogService` using `Propagation.REQUIRES_NEW` (avoiding Spring AOP `this.` self-invocation traps) so failed transfer attempts remain audited even when the outer transaction rolls back.
- **Query Discipline & Async Offloading:** List paths eliminate `1 + N` Hibernate statements using `JOIN FETCH` or `@EntityGraph`, while post-commit receipt notifications run asynchronously on a bounded `ThreadPoolTaskExecutor` (`notificationExecutor`) so slow downstream I/O never blocks Tomcat/HikariCP resources.

---

## 4. Runtime Configuration & Edge Delivery (`fintech-ui`)

Render deploys each environment from the **same immutable container image tag (`ghcr.io/.../fintech-ui:<env>`)** without rebuilding per environment URL:

1. At container boot, Nginx runs `/docker-entrypoint.d/40-env-config.sh` (`chmod +x`), writing `/usr/share/nginx/html/env-config.js` from runtime environment variables (`VITE_EXPENSE_API_BASE_URL`, `VITE_WALLET_API_BASE_URL`, `VITE_GOOGLE_CLIENT_ID`, `VITE_FARO_COLLECTOR_URL`, `VITE_FARO_APP_NAME`, `VITE_FARO_ENV`).
2. `fintech-ui/nginx.conf` serves `/env-config.js` with `Cache-Control: no-store, no-cache, must-revalidate` so browsers never cache stale API origins across deployments.
3. `index.html` loads `/env-config.js` synchronously before the React entrypoint, and `runtimeConfig.ts` reads `window.__APP_CONFIG__` first, falling back to Vite's `import.meta.env` for local `npm run dev`.
4. In `perf` (`render-perf.yaml`), `VITE_GOOGLE_CLIENT_ID` is intentionally omitted so `AuthControls.tsx` presents a manual Bearer token field instead of Google Sign-In.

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
    BuildPush --> Deploy["render-deploy.yml\nSync Blueprint values + GH Secrets -> Render API Deploy"]

    PerfTrigger["Manual / Workflow Call: perf-test.yml"] --> EnvChoice{"environment?"}
    EnvChoice -- "local" --> PerfLocal["Perf Local:\nBuild JARs + Vite UI on runner -> k6 suites"]
    EnvChoice -- "perf" --> PerfRemote["Perf Render:\nResolve Render URLs -> curl warmup -> k6 suites"]
    PerfLocal --> Summary["perf_helper.py summarize:\nindex.html + Step Summary + ::error annotations + Artifact zip"]
    PerfRemote --> Summary
```

### Environments Matrix

| Environment | Blueprint File | Backend Profile | Auth Mode | Target Infra |
| :--- | :--- | :--- | :--- | :--- |
| `local` | Local run / `perf-local` CI | `local,no-auth` or `local,test-auth` | Disabled or test Bearer | Localhost / GH Runner (`H2` mem + optional local Prometheus/Grafana) |
| `dev` | [`render-dev.yaml`](../render-dev.yaml) | `dev,auth` | Google OIDC | Render Free Tier (`*-dev.onrender.com`) + Grafana Cloud |
| `perf` | [`render-perf.yaml`](../render-perf.yaml) | `perf,test-auth` | Shared Bearer (`PERF_BEARER_TOKEN`) | Render Free Tier (`*-perf.onrender.com`) + Grafana Cloud |
| `uat` | [`render-uat.yaml`](../render-uat.yaml) | `uat,auth` | Google OIDC | Render Free Tier (`*-uat.onrender.com`) + Grafana Cloud |
| `prd` | [`render-prd.yaml`](../render-prd.yaml) | `prd,auth` | Google OIDC | Render Free Tier (`fintech-*.onrender.com`) + Grafana Cloud |

---

## 6. Architectural Constraints & Future Evolution

1. **In-Memory H2 Persistence:** Both current services use embedded H2 (`DB_CLOSE_DELAY=-1`), so state resets whenever a Render free instance restarts or scales to zero. Production multi-replica deployments require swapping the JDBC driver/dialect to a managed external database (e.g., PostgreSQL + Flyway/Liquibase migrations).
2. **Render Free Tier Cold Starts & Quotas:** Free Render containers sleep after inactivity (cold boots of `12s`–`90s+`) and share monthly workspace free-instance hours; `perf-tests/run.sh` pre-warms targets (`curl` up to `180s` / `95s` per attempt) before k6 runs, and `config.js` caps `perf` `load`/`stress` arrival rates (`maxVUs <= 15`).
3. **Standalone Runner Assumptions for `perf-local`:** GitHub Actions `perf-local` runs only standalone H2 JARs on the runner; once services adopt external brokers/databases or call downstream microservices, `perf-local` will need Testcontainers/Docker Compose services and WireMock stubs (while full integrated `perf` runs may require a self-hosted runner inside a private VPC).
4. **Module Discovery Coupling:** CI/CD, Docker builds, Blueprint resolution, and k6 scripts assume **one consistent folder basename** across root `pom.xml`, GHCR (`ghcr.io/<owner>/<repo>/<folder>:<env>`), `render-<env>.yaml` (`image.url`), and `perf-tests/services/<folder>.js`.
