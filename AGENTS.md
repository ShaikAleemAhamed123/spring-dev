# AGENTS.md — Engineering & Agent Guide for Fintech Financial Platform

Use this guide alongside [High-Level Design (`docs/HLD.md`)](docs/HLD.md) and [Low-Level Design (`docs/LLD.md`)](docs/LLD.md) before modifying existing modules or scaffolding new services.

---

## 1. Repository Map & Reference Standards

| Path | Role | Notes for Agents |
| :--- | :--- | :--- |
| [`pom.xml`](pom.xml) | Root Maven aggregator & BOM (`com.fintech:fintech-platform:1.0.0`) | Java 21, Spring Boot `3.4.13`. Owns `<modules>` and `common/*` `<dependencyManagement>`. |
| [`common/authentication-library`](common/authentication-library) | Shared security starter (`com.fintech.common:authentication-library`) | Enforces explicit auth profile (`no-auth`, `test-auth`, `auth`), CORS, `ProblemDetail` 401/403, `/actuator/**` isolation. |
| [`common/observability-library`](common/observability-library) | Shared telemetry starter (`com.fintech.common:observability-library`) | Configures `/actuator/prometheus`, optional OTLP push, ECS JSON console logs, `application`/`environment` tags, [`MetricsRecorder`](common/observability-library/src/main/java/com/fintech/common/observability/metrics/MetricsRecorder.java). |
| [`common/mail-library`](common/mail-library) | Shared mail starter (`com.fintech.common:mail-library`) | Auto-configures Gmail API HTTPS `MailService` from `common.mail.gmail.*` OAuth credentials (`GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, sender `SPRING_MAIL_USERNAME`) + `common.mail.*` defaults; immutable `MailMessage` (text/HTML/attachments/headers); custom `MailService` bean overrides. No SMTP/Brevo code. |
| [`01-junior-expense-tracker`](01-junior-expense-tracker) | **Counter-example / Baseline** (`:8081`) | Intentionally omits `@Transactional` locking, OSIV tuning, pool bounds, and `@RestControllerAdvice`. **Do not copy patterns from here.** |
| [`02-mid-sde2-fintech-wallet`](02-mid-sde2-fintech-wallet) | **Canonical Service Template** (`:8082`) | **Model every new backend microservice after this module.** |
| [`03-fintech-banking-core`](03-fintech-banking-core) | **Retail Banking Core** (`:8083`) | Google signup/signin, accounts/balances/ledger, idempotent deposits/withdrawals/transfers, ascending-ID locks, `REQUIRES_NEW` audits, shared mail notifications asynchronously on a bounded executor. |
| [`fintech-ui`](fintech-ui) | React 19 + TypeScript + Vite 8 + shadcn/ui (`:5173`) | Console for `01`/`02`. Runtime `/env-config.js`, Google Sign-In / manual Bearer fallback, Faro RUM + trace propagation, `oxlint`, Vitest, gzip budgets. |
| [`banking-ui`](banking-ui) | React 19 + TypeScript + Vite 8 + shadcn/ui (`:5174`) | Console for `03`. Same stack/patterns as `fintech-ui`; proxies `/banking-api` to `:8083`. |
| [`portfolio-ui`](portfolio-ui) | React 19 + TypeScript + Vite 8 + shadcn/ui + `motion` (`:5175`) | Job-application portfolio deployed as a **Render Static Site** (`runtime: static`, zero cold starts); build-time Zod-validated `content/*.json`, 3 theme presets, `scripts/write-env-config.mjs`, optional Playwright E2E (`test:e2e`). See [`portfolio-ui/docs/HLD.md`](portfolio-ui/docs/HLD.md) & [`LLD.md`](portfolio-ui/docs/LLD.md). |
| [`observability`](observability) | Local Prometheus (`:9090`) + Grafana (`:3000`) Compose + 4 dashboards | Shared platform dashboards (`platform-jvm`, `platform-apm`, `platform-infrastructure`) + `fintech-business`. |
| [`perf-tests`](perf-tests) | Grafana k6 framework + `run.sh` + `perf_helper.py` | Reusable HTTP/config/threshold library, curl pre-warmup, highlighted HTML & GitHub summary reporting. |
| [`render/`](render/README.md) | GitOps Render config: `values/<env>/<service>.yaml` (source of truth), generated `generated-blueprints/<env>/<service>.yaml` (one service per Blueprint, `autoDeployTrigger: "off"`), `blueprint*.template.yaml`, `values.template.yaml`, `helpers.py`, `render.py`, `deploy.py`, and optional [`.githooks/pre-commit`](.githooks/pre-commit) | Public env vars live in values files; `secretEnvVars` render as `sync: false` and map to `SYNC_SECRET_*` in `render-deploy.yml`. Used by `main.yml`, `render-deploy.yml`, `pr-checks.yml`, and `perf-test.yml`. |
| [`.github/workflows`](.github/workflows) | Dynamic CI/CD, GHCR Docker, Render deploy, and k6 workflows | Auto-discovers modules via root `pom.xml`, `*/package.json`, `render/values/<env>/`, generated per-service Blueprints, and `perf-tests/services/*.js`. Large discovery/deploy/perf scripts live in [`.github/scripts`](.github/scripts) so workflows stay orchestration-only. |

---

## 2. Non-Negotiable Invariants

1. **Never set a default `spring.profiles.active` or `spring.profiles.group` in `application.yml`.**
   - `CommonAuthAutoConfiguration` fails startup with `IllegalStateException` unless **exactly one** auth profile (`no-auth`, `test-auth`, or `auth`) is active.
   - Auth profiles (`no-auth`, `test-auth`, `auth`) and environment profiles (`local`, `dev`, `perf`, `uat`, `prd`) are strictly orthogonal and combined explicitly via `SPRING_PROFILES_ACTIVE` (e.g., `local,no-auth`, `perf,test-auth`, `prd,auth`).
2. **Never copy `common/` security, telemetry, or mail config manually.**
   - Depend on `com.fintech.common:authentication-library` and `com.fintech.common:observability-library` without specifying `<version>` (managed by root `pom.xml`).
   - Use `MetricsRecorder` for domain counters/timers/distribution summaries; never hardcode an `environment` metric tag or `OBSERVABILITY_ENV`.
   - Send email through `com.fintech.common:mail-library` (`MailService` + immutable `MailMessage`; Gmail API over HTTPS via `common.mail.gmail.*` OAuth credentials from `GMAIL_CLIENT_ID`/`GMAIL_CLIENT_SECRET`/`GMAIL_REFRESH_TOKEN` and sender `SPRING_MAIL_USERNAME`; `common.mail.*` defaults), never direct provider HTTP wiring or SMTP. Keep sends synchronous and dispatch from a bounded executor; define a custom `MailService` bean to override. `01`/`02` stay mail-free; `03-fintech-banking-core` is the reference consumer. Gmail sending uses a separate Personal-mode Google OAuth project from the public Google Sign-In client (`GOOGLE_CLIENT_ID`).
3. **Preserve 1:1 naming across Folder Name, Maven `<module>`, GHCR Image, Render values/Blueprint, and k6 Script.**
   - A service in folder `03-<name>` **must** publish its image as `ghcr.io/shaikaleemahamed123/spring-dev/03-<name>:<env>` in `render/values/<env>/03-<name>.yaml`, generate `render/generated-blueprints/<env>/03-<name>.yaml` (one service per Blueprint), and name its perf script `perf-tests/services/03-<name>.js`. `main.yml`, `render-deploy.yml`, `docker-ghcr.yml`, and `perf-test.yml` all correlate folders using that exact basename.
   - `render/values/` is the GitOps source of truth; never hand-edit generated `render/generated-blueprints/`. Keep public env vars in `publicEnvVars`, secret declarations in `secretEnvVars`, and `autoDeployTrigger: "off"` (quoted so PyYAML 1.1 does not parse bare `off` as `false`). Run `python3 render/render.py` after edits (or enable `.githooks/pre-commit` once via `git config core.hooksPath .githooks`); CI enforces `python3 render/render.py check`.
4. **Keep EVERY backend `Dockerfile` synced with root `pom.xml` `<modules>`.**
   - Backend Dockerfiles build from repo root (`.`) using `mvn -B -pl <service> -am package -DskipTests`. Maven validates every `<module>` listed in root `pom.xml`, so whenever you add a new module `<dir>` to `pom.xml`, you **must** add `COPY <dir>/pom.xml <dir>/pom.xml` to existing backend Dockerfiles (`01-junior-expense-tracker/Dockerfile`, `02-mid-sde2-fintech-wallet/Dockerfile`, etc.) as well as the new service's `Dockerfile`.
5. **Follow `02-mid-sde2-fintech-wallet` JPA, Concurrency, and Error Standards.**
   - Set `spring.jpa.open-in-view: false`.
   - Size HikariCP `maximum-pool-size` strictly smaller than `server.tomcat.threads.max` and configure `connection-timeout` + `leak-detection-threshold`.
   - Use `PESSIMISTIC_WRITE` with deterministic ascending entity ID lock order for high-contention mutations, `@Version` for low-contention updates, cross-bean calls for `Propagation.REQUIRES_NEW` (never `this.` self-invocation), `JOIN FETCH` / `@EntityGraph` on list endpoints, and bounded `@Async` executors for slow I/O.
   - Map domain exceptions via `@RestControllerAdvice` returning Spring `ProblemDetail` (`errorCode`, `timestamp`, optional `fieldErrors`) so `fintech-ui`'s `ApiError` & `ProblemDetailAlert` work uniformly.
6. **Git Workflow Discipline.**
   - Direct pushes to `main` are protected. Always branch cleanly, verify CI passes (`PR Checks`), and merge via Pull Request.

---

## 3. Playbook: Adding a New Spring Boot Microservice (`03-<service>`)

Follow [`02-mid-sde2-fintech-wallet`](02-mid-sde2-fintech-wallet) as your structural template:

1. **Maven Wiring**
   - Create `03-<service>/pom.xml` with `<parent>` `com.fintech:fintech-platform:1.0.0` (`<relativePath>../pom.xml</relativePath>`).
   - Depend on `authentication-library`, `observability-library`, `spring-boot-starter-web`, `spring-boot-starter-data-jpa`, `spring-boot-starter-validation`, H2 (or target DB driver), and test starters. Add `mail-library` when the service sends email (see `03-fintech-banking-core`).
   - Add `<module>03-<service></module>` to root [`pom.xml`](pom.xml).
2. **Configuration & Profiles (`03-<service>/src/main/resources/`)**
   - `application.yml`:
     - Unique `spring.application.name`
     - `server.port: ${PORT:<next-port>}` (`8081`, `8082`, and `8083` are taken; pick `8084`+)
     - `spring.jpa.open-in-view: false`, bounded HikariCP + Tomcat threads
     - `common.auth.allowed-origins: ${CORS_ALLOWED_ORIGINS:}`
     - Unauthenticated health endpoint in `common.auth.public-paths` (e.g., `/api/health`) and `common.auth.required-roles` (matching your domain roles)
     - `management.metrics.distribution.percentiles-histogram.fintech: true` (Prometheus exposure & OTLP defaults are inherited from `observability-library`)
   - `application-auth.yml`: configure `common.auth.google.client-id: ${GOOGLE_CLIENT_ID:}`, `require-verified-email: true`, `default-roles: [...]`.
   - `application-test-auth.yml`: configure `common.auth.test.bearer-token: ${PERF_BEARER_TOKEN:test-perf-token}`, `default-roles: [...]`.
   - For typed `@ConfigurationProperties` classes, follow the repo convention of immutable Java `record`s and register them with `@EnableConfigurationProperties(YourProperties.class)` on the service's `@SpringBootApplication` main class (e.g., `FintechBankingCoreApplication` for `BankingProperties`) or `@AutoConfiguration` class for `common/*` starters. Do **not** annotate a `record` with `@Configuration` — Java records are implicitly `final` with no default no-arg constructor, so Spring's CGLIB `@Configuration` proxy cannot subclass them.
   - If sending mail, configure the Gmail API (HTTPS port `443`, works on Render Free where outbound SMTP ports `25`/`465`/`587` are blocked) via `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` from a Personal-mode Google OAuth project scoped to `gmail.send`, plus sender `SPRING_MAIL_USERNAME` (use `common.mail.gmail.sender`; optional `common.mail.gmail.sender-name`). Keep the public Google Sign-In client (`GOOGLE_CLIENT_ID`) in its own project/client; mark new mail secrets `sync: false` in Render. When Gmail credentials are absent, the service boots mail-disabled and reports `notificationQueued=false`.
3. **Domain, Services, Error Handling & Telemetry**
   - Put `@RestControllerAdvice` translating validation (`400 VALIDATION_FAILED`), domain states (`404`, `409`, `422`), and bad arguments (`400`) to `ProblemDetail` (`errorCode`, `timestamp`, `fieldErrors`).
   - Record custom business counters/timers/values through injected `MetricsRecorder`.
   - Ensure the health endpoint returns HTTP `200` (used by Render `healthCheckPath`, k6 `waitForHealthy`, and `perf-tests/run.sh`).
4. **Tests (`03-<service>/src/test/java/...`)**
   - Domain integration & concurrency tests with explicit `@ActiveProfiles("test-auth")` or `@ActiveProfiles("no-auth")`.
   - Security tests covering `no-auth`, `test-auth`, and `auth` (stubbing `JwtDecoder` via `@MockitoBean`).
   - Observability test with `@AutoConfigureObservability` verifying `/actuator/prometheus` contains `application` and `environment` tags and custom metrics.
5. **Dockerfiles**
   - Add `03-<service>/Dockerfile` matching [`02-mid-sde2-fintech-wallet/Dockerfile`](02-mid-sde2-fintech-wallet/Dockerfile) (repo root `.` context, non-root `app` user, `mvn -B -pl 03-<service> -am package -DskipTests`).
   - Add `COPY 03-<service>/pom.xml 03-<service>/pom.xml` to [`01-junior-expense-tracker/Dockerfile`](01-junior-expense-tracker/Dockerfile) and [`02-mid-sde2-fintech-wallet/Dockerfile`](02-mid-sde2-fintech-wallet/Dockerfile), and copy all `common/*/pom.xml` + `common/*/src` starters used by the reactor.
6. **Render GitOps Values, Blueprints & Secrets (`render/`)**
   - Copy [`render/values.template.yaml`](render/values.template.yaml) to `render/values/<env>/03-<service>.yaml` for `dev`, `perf`, `uat`, and `prd` with:
     - `image`: `ghcr.io/shaikaleemahamed123/spring-dev/03-<service>:<env>`
     - `healthCheckPath`: `/api/health` (or `/actuator/health`)
     - `publicEnvVars`: `SPRING_PROFILES_ACTIVE`, `GOOGLE_CLIENT_ID`/`CORS_ALLOWED_ORIGINS` as appropriate; `secretEnvVars`: `GRAFANA_OTLP_ENDPOINT`, `GRAFANA_OTLP_AUTH_HEADER`, etc.
   - Run `python3 render/render.py` to generate `render/generated-blueprints/<env>/03-<service>.yaml` (one service per Blueprint) and commit both values and generated Blueprint. See [`render/README.md`](render/README.md).
   - If introducing any **new** secret key, add it to `secretEnvVars`, map `SYNC_SECRET_<KEY>: ${{ secrets.<KEY> }}` in [`.github/workflows/render-deploy.yml`](.github/workflows/render-deploy.yml), and store the value in GitHub Secrets (repo or Environment scope). `python3 render/render.py check` enforces mappings.
7. **Observability & Local Launch**
   - Add a scrape job in [`observability/prometheus/prometheus.yml`](observability/prometheus/prometheus.yml) targeting `127.0.0.1:<port>/actuator/prometheus`.
   - `platform-jvm.json`, `platform-apm.json`, and `platform-infrastructure.json` auto-discover the new service once running; add a domain dashboard under `observability/grafana/dashboards/` only if introducing a new domain.
   - Optionally add `no-auth` and `test-auth` launch configs to [`.vscode/launch.json`](.vscode/launch.json).
8. **Performance Tests (`perf-tests/`)**
   - Add `"03-<service>"` with `healthPath`, `local`, and `perf` URLs to `SERVICE_REGISTRY` in [`perf-tests/common/config.js`](perf-tests/common/config.js).
   - Add `perf-tests/services/03-<service>.js` importing `common/config.js`, `common/http.js`, and `common/thresholds.js` (`standardThresholds`).
9. **First-Time Cloud Launch Order (after PR merge)**
   - Follow the full [First-time environment launch runbook](render/README.md#first-time-environment-launch-runbook): configure GitHub Environment/repo secrets (`RENDER_API_KEY`, optional observability/Gmail/`PERF_BEARER_TOKEN`) -> run `Monorepo Pipeline` (`main.yml`) with `push-images: true` and `deploy: false` so `ghcr.io/.../03-<service>:<env>` and `:<full-git-sha>` exist -> set the new GHCR package visibility to **Public** -> register/sync each per-service `render/generated-blueprints/<env>/03-<service>.yaml` Blueprint on Render (one Blueprint per service/env; no GitHub workflow syncs Blueprints) -> sync env vars/secrets via `render-deploy.yml` dispatch with `deploy=false` -> deploy normally (`deploy: true`), selecting one or more service folders or `all`.

---

## 4. Playbook: Shared Libraries (`common/`)

- **Auto-configuration:** Register config classes in `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports` and `EnvironmentPostProcessor` classes in `META-INF/spring.factories`. Keep `ObservabilityDefaultsEnvironmentPostProcessor` at lowest precedence (`addLast`) so app overrides always win.
- **Mail starter (`common/mail-library`):** Creates `GmailApiMailService` when all three `common.mail.gmail.*` credentials (`client-id`, `client-secret`, `refresh-token`) are non-blank and no custom `MailService` bean exists; it exchanges the refresh token at `https://oauth2.googleapis.com/token`, caches/refreshes the access token (one retry on 401), and POSTs a base64url MIME message to `https://gmail.googleapis.com/gmail/v1/users/me/messages/send` over HTTPS port 443. There is no SMTP/`JavaMailSender` or Brevo path; `common.mail.enabled=false` or incomplete credentials leave no `MailService` bean. Sender comes from `common.mail.gmail.sender` (`SPRING_MAIL_USERNAME` in `03`), credentials masked in `toString()`. Keep sends synchronous and call from a bounded executor. Add new mail-library modules to root `<modules>`/`<dependencyManagement>`, every backend Dockerfile COPY list, and cover them with `ApplicationContextRunner`/unit tests.
- **Verification:** Add `ApplicationContextRunner` / `WebApplicationContextRunner` unit tests plus integration tests.
- **CI Impact:** Modifying `common/*` triggers [`pr-checks.yml`](.github/workflows/pr-checks.yml) reverse-dependency BFS, automatically running tests for every downstream Maven service (all downstream modules for changes to `common/*`). Run the full Maven suite when touching `common/`.

---

## 5. Playbook: Frontends (`fintech-ui`, `banking-ui`) & Performance (`perf-tests`)

### Frontend (`fintech-ui`, `banking-ui`)
- **Runtime Env Contract:** Any new client env setting (`VITE_*`) must be added to:
  1. [`fintech-ui/docker/40-env-config.sh`](fintech-ui/docker/40-env-config.sh) or [`banking-ui/docker/40-env-config.sh`](banking-ui/docker/40-env-config.sh)
  2. `src/lib/runtimeConfig.ts` (`AppRuntimeConfig`) in the affected UI(s)
  3. `render/values/<env>/<ui-service>.yaml` (`publicEnvVars:` or `secretEnvVars:`) and regenerate `render/generated-blueprints/<env>/<ui-service>.yaml` with `python3 render/render.py`
- **Proxies & Telemetry:** If adding a new backend route, wire a proxy entry in the relevant `vite.config.ts` (`/expense-api` -> `:8081`, `/wallet-api` -> `:8082` in `fintech-ui`; `/banking-api` -> `:8083` in `banking-ui`) and pass the backend URL into `initTelemetry({ backendUrls: [...] })` in `src/main.tsx` for `traceparent` CORS propagation.
- **Auth Mode:** Do not require `VITE_GOOGLE_CLIENT_ID` at startup; when empty (`perf` / `test-auth`), `AuthControls.tsx` intentionally falls back to manual Bearer input.
- **API Client & Tests:** Route requests via `createHttpClient` (`src/api/httpClient.ts`) and display `ApiError` via `ProblemDetailAlert`. Run `npm run lint`, `npm test`, and `npm run perf:budget` (`220 kB` JS / `20 kB` CSS / `320 kB` total assets gzip) in each UI. Tests live in `tests/` (Vitest/jsdom, alias `@tests`, `tests/setup.ts`); `pr-checks.yml` selects changed UI folders and `perf-test.yml` checks the bundle budget for every selected UI.

### Performance (`perf-tests`)
- **Isolate SLOs:** Always build thresholds via `standardThresholds(cfg.env, cfg.profile, extra)` so HTTP thresholds target `{scenario:default}` instead of `setup()`/`teardown()`.
- **Expected Non-2xx Statuses:** Pass `expectedStatuses: [200, 409]` (or similar) to `requestJson(...)` whenever contention statuses are intentional so `http_req_failed` only counts unexpected failures.
- **Warmup & Reporting:** Always run suites via [`./perf-tests/run.sh`](perf-tests/run.sh) (which pre-warms targets via `curl`, enables `p(99)` trend export, and builds highlighted PASS/FAIL `perf-tests/reports/index.html` via [`perf_helper.py`](perf-tests/common/perf_helper.py)).
- **Local Preview Ports:** `perf-test.yml` previews UI services on the same port mapping as `common/config.js`: `fintech-ui` on `5173`, `banking-ui` on `5174`, `portfolio-ui` on `5175`.
- **03 Setup:** `03-fintech-banking-core` has no demo seeder; its k6 script establishes a session and opens/funds accounts in `setup()`, then exercises idempotent reference IDs for transfers.

---

## 6. Verification Commands

```bash
# 0. Python automation dependency (render/*.py and .github/scripts/*.py)
python3 -m pip install -r requirements.txt

# 1. Full Maven suite (common libs + all backend services)
mvn -B test

# 2. Target single backend module + transitive common dependencies
mvn -B -pl 02-mid-sde2-fintech-wallet -am clean test
mvn -B -pl common/mail-library -am test

# One test class (without the surefire flag, -am fails in modules with no match)
mvn -B -pl 02-mid-sde2-fintech-wallet -am test \
  -Dtest=TransactionalPitfallTest -Dsurefire.failIfNoSpecifiedTests=false

# 3. Install common modules once before running a single service locally
mvn -B install -DskipTests
mvn -pl 02-mid-sde2-fintech-wallet spring-boot:run -Dspring-boot.run.profiles=local,no-auth
mvn -pl 03-fintech-banking-core spring-boot:run -Dspring-boot.run.profiles=local,test-auth

# 4. Frontend lint, Vitest suite, build, and bundle gzip budget check
cd fintech-ui
npm run lint && npm test && npm run perf:budget

cd ../banking-ui
npm run lint && npm test && npm run perf:budget

cd ../portfolio-ui
npm run lint && npm test && npm run perf:budget

# 5. Local observability stack (Prometheus :9090, Grafana :3000)
docker compose -f observability/docker-compose.yml up -d

# 6. Local k6 smoke/load suite (requires running apps in local,test-auth + k6 or Docker)
./perf-tests/run.sh 02-mid-sde2-fintech-wallet smoke local
./perf-tests/run.sh 03-fintech-banking-core smoke local
```

---

## 7. Known Gotchas

- **Total-budget error typo in [`check-bundle-budget.mjs`](fintech-ui/scripts/check-bundle-budget.mjs#L57):** Line 57 references `BUDS_KB.maxTotalAssetsGzipKb` instead of `BUDGETS_KB.maxTotalAssetsGzipKb` inside the error string if total asset gzip exceeds `320 kB`.
- **Render Free Tier limits & cold boots:** Services spin down after inactivity (`12s`–`90s+` wakeups) and can return `502 x-render-routing: no-deploy` or `503 x-render-routing: hibernate-wake-error` when inactive or out of workspace free hours. Keep heavy `stress` benchmarks on `local` (`perf-local` runs everything self-contained with H2 inside the GitHub Actions runner).
- **Local Docker Compose `network_mode: host`:** [`observability/docker-compose.yml`](observability/docker-compose.yml) uses Linux host networking so Prometheus scrapes `127.0.0.1:8081`, `127.0.0.1:8082`, and `127.0.0.1:8083` directly.
- **Merges do not deploy:** PR CI only runs checks. [`main.yml`](.github/workflows/main.yml) is manual `workflow_dispatch` (environment, service, `push-images`, `deploy`, `sync-env`, optional `image-tag`): `deploy=true` always syncs env/secrets first; `sync-env=true` with `push-images=false` and `deploy=false` runs sync-only (skipping CI/images); setting `image-tag` promotes/rolls back an existing SHA while skipping CI/images. Structural Blueprint changes (`routes`, `headers`, `healthCheckPath`, `plan`, `autoDeployTrigger`, etc.) require **Manual Sync** in Render because Render REST API v1 has no trigger-sync endpoint.
- **Render mail uses Gmail API over HTTPS, not SMTP:** Render Free blocks outbound SMTP ports `25`, `465`, and `587`. `03-fintech-banking-core` delivers notifications through the Gmail API over HTTPS port `443` using a Personal-mode Google OAuth client (`GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, sender `SPRING_MAIL_USERNAME`) scoped to `gmail.send`. `03` schedules mail only when a `MailService` bean is present; missing credentials leave mail disabled (`notificationQueued=false`) instead of failing startup. Map new `sync: false` secrets as `SYNC_SECRET_<KEY>` in [`render-deploy.yml`](.github/workflows/render-deploy.yml).
- **Keep Google Sign-In and Gmail-sender OAuth projects separate:** the `spring-dev` Web client ID (`GOOGLE_CLIENT_ID` / `VITE_GOOGLE_CLIENT_ID`) authenticates user sign-in and validates ID-token `aud`; Gmail sending uses a separate Personal-mode project created by the single sending Gmail account (no domain, test users, publishing, verification, or 7-day refresh-token expiry; existing External/Internal projects cannot switch to Personal mode). Do not reuse sign-in consent/branding for Gmail sending or commit Gmail credentials. Old Brevo/SMTP env vars and secrets (`BREVO_API_KEY`, `SPRING_MAIL_HOST`, `SPRING_MAIL_PASSWORD`, etc.) are obsolete and not read by the application; see [`render/README.md`](render/README.md#gmail-api-mail-delivery-personal-mode-sender-project).
