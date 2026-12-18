# AGENTS.md — Engineering & Agent Guide for Fintech Financial Platform

Use this guide alongside [High-Level Design (`docs/HLD.md`)](docs/HLD.md) and [Low-Level Design (`docs/LLD.md`)](docs/LLD.md) before modifying existing modules or scaffolding new services.

---

## 1. Repository Map & Reference Standards

| Path | Role | Notes for Agents |
| :--- | :--- | :--- |
| [`pom.xml`](pom.xml) | Root Maven aggregator & BOM (`com.fintech:fintech-platform:1.0.0`) | Java 21, Spring Boot `3.4.13`. Owns `<modules>` and `common/*` `<dependencyManagement>`. |
| [`common/authentication-library`](common/authentication-library) | Shared security starter (`com.fintech.common:authentication-library`) | Enforces explicit auth profile (`no-auth`, `test-auth`, `auth`), CORS, `ProblemDetail` 401/403, `/actuator/**` isolation. |
| [`common/observability-library`](common/observability-library) | Shared telemetry starter (`com.fintech.common:observability-library`) | Configures `/actuator/prometheus`, optional OTLP push, ECS JSON console logs, `application`/`environment` tags, [`MetricsRecorder`](common/observability-library/src/main/java/com/fintech/common/observability/metrics/MetricsRecorder.java). |
| [`01-junior-expense-tracker`](01-junior-expense-tracker) | **Counter-example / Baseline** (`:8081`) | Intentionally omits `@Transactional` locking, OSIV tuning, pool bounds, and `@RestControllerAdvice`. **Do not copy patterns from here.** |
| [`02-mid-sde2-fintech-wallet`](02-mid-sde2-fintech-wallet) | **Canonical Service Template** (`:8082`) | **Model every new backend microservice after this module.** |
| [`fintech-ui`](fintech-ui) | React 19 + TypeScript + Vite 8 + shadcn/ui (`:5173`) | Runtime `/env-config.js`, Google Sign-In / manual Bearer fallback, Faro RUM + trace propagation, `oxlint`, Vitest, gzip budgets. |
| [`observability`](observability) | Local Prometheus (`:9090`) + Grafana (`:3000`) Compose + 4 dashboards | Shared platform dashboards (`platform-jvm`, `platform-apm`, `platform-infrastructure`) + `fintech-business`. |
| [`perf-tests`](perf-tests) | Grafana k6 framework + `run.sh` + `perf_helper.py` | Reusable HTTP/config/threshold library, curl pre-warmup, highlighted HTML & GitHub summary reporting. |
| [`render-*.yaml`](render-prd.yaml) | Per-env Render Blueprints (`dev`, `perf`, `uat`, `prd`) | Used by `main.yml`, `render-deploy.yml`, and `perf-test.yml`. |
| [`.github/workflows`](.github/workflows) | Dynamic CI/CD, GHCR Docker, Render deploy, and k6 workflows | Auto-discovers modules via root `pom.xml`, `*/package.json`, `render-<env>.yaml`, and `perf-tests/services/*.js`. |

---

## 2. Non-Negotiable Invariants

1. **Never set a default `spring.profiles.active` or `spring.profiles.group` in `application.yml`.**
   - `CommonAuthAutoConfiguration` fails startup with `IllegalStateException` unless **exactly one** auth profile (`no-auth`, `test-auth`, or `auth`) is active.
   - Auth profiles (`no-auth`, `test-auth`, `auth`) and environment profiles (`local`, `dev`, `perf`, `uat`, `prd`) are strictly orthogonal and combined explicitly via `SPRING_PROFILES_ACTIVE` (e.g., `local,no-auth`, `perf,test-auth`, `prd,auth`).
2. **Never copy `common/` security or telemetry config manually.**
   - Depend on `com.fintech.common:authentication-library` and `com.fintech.common:observability-library` without specifying `<version>` (managed by root `pom.xml`).
   - Use `MetricsRecorder` for domain counters/timers/distribution summaries; never hardcode an `environment` metric tag or `OBSERVABILITY_ENV`.
3. **Preserve 1:1 naming across Folder Name, Maven `<module>`, GHCR Image, and k6 Script.**
   - A service in folder `03-<name>` **must** publish its image as `ghcr.io/shaikaleemahamed123/spring-dev/03-<name>:<env>` in `render-<env>.yaml` and name its perf script `perf-tests/services/03-<name>.js`. `main.yml`, `render-deploy.yml`, `docker-ghcr.yml`, and `perf-test.yml` all correlate folders using that exact basename.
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
   - Depend on `authentication-library`, `observability-library`, `spring-boot-starter-web`, `spring-boot-starter-data-jpa`, `spring-boot-starter-validation`, H2 (or target DB driver), and test starters.
   - Add `<module>03-<service></module>` to root [`pom.xml`](pom.xml).
2. **Configuration & Profiles (`03-<service>/src/main/resources/`)**
   - `application.yml`:
     - Unique `spring.application.name`
     - `server.port: ${PORT:<next-port>}` (`8081` and `8082` are taken; pick `8083`+)
     - `spring.jpa.open-in-view: false`, bounded HikariCP + Tomcat threads
     - `common.auth.allowed-origins: ${CORS_ALLOWED_ORIGINS:}`
     - Unauthenticated health endpoint in `common.auth.public-paths` (e.g., `/api/health`) and `common.auth.required-roles` (matching your domain roles)
     - `management.metrics.distribution.percentiles-histogram.fintech: true` (Prometheus exposure & OTLP defaults are inherited from `observability-library`)
   - `application-auth.yml`: configure `common.auth.google.client-id: ${GOOGLE_CLIENT_ID:}`, `require-verified-email: true`, `default-roles: [...]`.
   - `application-test-auth.yml`: configure `common.auth.test.bearer-token: ${PERF_BEARER_TOKEN:test-perf-token}`, `default-roles: [...]`.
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
   - Add `COPY 03-<service>/pom.xml 03-<service>/pom.xml` to [`01-junior-expense-tracker/Dockerfile`](01-junior-expense-tracker/Dockerfile) and [`02-mid-sde2-fintech-wallet/Dockerfile`](02-mid-sde2-fintech-wallet/Dockerfile).
6. **Render Blueprints & Secrets (`render-{dev,perf,uat,prd}.yaml`)**
   - Add a `runtime: image` `type: web` service to all four Render Blueprints:
     - `image.url`: `ghcr.io/shaikaleemahamed123/spring-dev/03-<service>:<env>`
     - `healthCheckPath`: `/api/health` (or `/actuator/health`)
     - `envVars`: `- fromGroup: fintech-backend-<env>`, plus `GRAFANA_OTLP_ENDPOINT` & `GRAFANA_OTLP_AUTH_HEADER` (`sync: false`).
   - If introducing any **new** `sync: false` secret key, map `SYNC_SECRET_<KEY>: ${{ secrets.<KEY> }}` in [`.github/workflows/render-deploy.yml`](.github/workflows/render-deploy.yml).
7. **Observability & Local Launch**
   - Add a scrape job in [`observability/prometheus/prometheus.yml`](observability/prometheus/prometheus.yml) targeting `127.0.0.1:<port>/actuator/prometheus`.
   - `platform-jvm.json`, `platform-apm.json`, and `platform-infrastructure.json` auto-discover the new service once running; add a domain dashboard under `observability/grafana/dashboards/` only if introducing a new domain.
   - Optionally add `no-auth` and `test-auth` launch configs to [`.vscode/launch.json`](.vscode/launch.json).
8. **Performance Tests (`perf-tests/`)**
   - Add `"03-<service>"` with `healthPath`, `local`, and `perf` URLs to `SERVICE_REGISTRY` in [`perf-tests/common/config.js`](perf-tests/common/config.js).
   - Add `perf-tests/services/03-<service>.js` importing `common/config.js`, `common/http.js`, and `common/thresholds.js` (`standardThresholds`).
9. **First-Time Cloud Launch Order (after PR merge)**
   - Run `Monorepo Pipeline` (`main.yml`) with `push-images: true` and `deploy: false` first so `ghcr.io/.../03-<service>:<env>` exists -> set the new GHCR package visibility to **Public** -> sync the `render-<env>.yaml` Blueprint on Render -> deploy normally (`deploy: true`).

---

## 4. Playbook: Shared Libraries (`common/`)

- **Auto-configuration:** Register config classes in `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports` and `EnvironmentPostProcessor` classes in `META-INF/spring.factories`. Keep `ObservabilityDefaultsEnvironmentPostProcessor` at lowest precedence (`addLast`) so app overrides always win.
- **Verification:** Add `ApplicationContextRunner` / `WebApplicationContextRunner` unit tests plus integration tests.
- **CI Impact:** Modifying `common/*` triggers [`pr-checks.yml`](.github/workflows/pr-checks.yml) reverse-dependency BFS, automatically running tests for every downstream Maven service.

---

## 5. Playbook: Frontend (`fintech-ui`) & Performance (`perf-tests`)

### Frontend (`fintech-ui`)
- **Runtime Env Contract:** Any new client env setting (`VITE_*`) must be added to:
  1. [`fintech-ui/docker/40-env-config.sh`](fintech-ui/docker/40-env-config.sh)
  2. [`fintech-ui/src/lib/runtimeConfig.ts`](fintech-ui/src/lib/runtimeConfig.ts) (`AppRuntimeConfig`)
  3. `render-*.yaml` (`fintech-console-ui*` `envVars:`)
- **Proxies & Telemetry:** If adding a new backend route, wire a proxy entry in [`fintech-ui/vite.config.ts`](fintech-ui/vite.config.ts) and pass the backend URL into `initTelemetry({ backendUrls: [...] })` in [`fintech-ui/src/main.tsx`](fintech-ui/src/main.tsx) for `traceparent` CORS propagation.
- **Auth Mode:** Do not require `VITE_GOOGLE_CLIENT_ID` at startup; when empty (`perf` / `test-auth`), `AuthControls.tsx` intentionally falls back to manual Bearer input.
- **API Client & Tests:** Route requests via `createHttpClient` ([`httpClient.ts`](fintech-ui/src/api/httpClient.ts)) and display `ApiError` via `ProblemDetailAlert`. Run `npm run lint`, `npm test`, and `npm run perf:budget` (`220 kB` JS / `20 kB` CSS / `320 kB` total assets gzip).

### Performance (`perf-tests`)
- **Isolate SLOs:** Always build thresholds via `standardThresholds(cfg.env, cfg.profile, extra)` so HTTP thresholds target `{scenario:default}` instead of `setup()`/`teardown()`.
- **Expected Non-2xx Statuses:** Pass `expectedStatuses: [200, 409]` (or similar) to `requestJson(...)` whenever contention statuses are intentional so `http_req_failed` only counts unexpected failures.
- **Warmup & Reporting:** Always run suites via [`./perf-tests/run.sh`](perf-tests/run.sh) (which pre-warms targets via `curl`, enables `p(99)` trend export, and builds highlighted PASS/FAIL `perf-tests/reports/index.html` via [`perf_helper.py`](perf-tests/common/perf_helper.py)).

---

## 6. Verification Commands

```bash
# 1. Full Maven suite (common libs + all backend services)
mvn -B test

# 2. Target single backend module + transitive common dependencies
mvn -B -pl 02-mid-sde2-fintech-wallet -am clean test

# 3. Install common modules once before running a single service locally
mvn -B install -DskipTests
mvn -pl 02-mid-sde2-fintech-wallet spring-boot:run -Dspring-boot.run.profiles=local,no-auth

# 4. Frontend lint, Vitest suite, build, and bundle gzip budget check
cd fintech-ui
npm run lint && npm test && npm run perf:budget

# 5. Local observability stack (Prometheus :9090, Grafana :3000)
docker compose -f observability/docker-compose.yml up -d

# 6. Local k6 smoke/load suite (requires running apps in local,test-auth + k6 or Docker)
./perf-tests/run.sh 02-mid-sde2-fintech-wallet smoke local
```

---

## 7. Known Gotchas

- **Total-budget error typo in [`check-bundle-budget.mjs`](fintech-ui/scripts/check-bundle-budget.mjs#L57):** Line 57 references `BUDS_KB.maxTotalAssetsGzipKb` instead of `BUDGETS_KB.maxTotalAssetsGzipKb` inside the error string if total asset gzip exceeds `320 kB`.
- **Render Free Tier limits & cold boots:** Services spin down after inactivity (`12s`–`90s+` wakeups) and can return `502 x-render-routing: no-deploy` or `503 x-render-routing: hibernate-wake-error` when inactive or out of workspace free hours. Keep heavy `stress` benchmarks on `local` (`perf-local` runs everything self-contained with H2 inside the GitHub Actions runner).
- **Local Docker Compose `network_mode: host`:** [`observability/docker-compose.yml`](observability/docker-compose.yml) uses Linux host networking so Prometheus scrapes `127.0.0.1:8081` and `127.0.0.1:8082` directly.
