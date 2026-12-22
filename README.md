# Fintech Financial Platform — Multi-Module Spring Boot Workspace

A Maven multi-module Spring Boot 3 (Java 21) workspace uniting shared common libraries with three runnable financial services illustrating **Junior (1–2 YOE)** to **Mid / SDE-2 (3 YOE Target)** engineering standards, plus matching React + shadcn/ui consoles.

## Module Structure

| Module | Artifact | Port | Role / Key Concepts |
| :--- | :--- | :--- | :--- |
| [`.`](./pom.xml) | `com.fintech:fintech-platform` | — | **Root Parent & Aggregator POM** (Java 21, Spring Boot 3.4.13, shared `dependencyManagement`) |
| [`common/authentication-library`](./common/authentication-library) | `com.fintech.common:authentication-library` | — | **Shared Security Starter** (`no-auth`, `test-auth`, `auth` Google OAuth2/OIDC, `ProblemDetail` 401/403) |
| [`common/observability-library`](./common/observability-library) | `com.fintech.common:observability-library` | — | **Shared Observability Starter** (Actuator, Prometheus, OTLP metrics/traces/logs, `MetricsRecorder`) |
| [`common/mail-library`](./common/mail-library) | `com.fintech.common:mail-library` | — | **Shared Mail Starter** (auto-configured Gmail API HTTPS `MailService` via OAuth refresh token, `common.mail.*` defaults, `MailMessage` with HTML/attachments/headers, custom `MailService` override) |
| [`01-junior-expense-tracker`](./01-junior-expense-tracker) | `com.fintech.benchmark:junior-expense-tracker` | `8081` | **Junior (1–2 YOE)** CRUD baseline (`@RestController`, basic JPA/Hibernate, `application.yaml`, Prometheus metrics) |
| [`02-mid-sde2-fintech-wallet`](./02-mid-sde2-fintech-wallet) | `com.fintech.benchmark:mid-sde2-fintech-wallet` | `8082` | **Mid / SDE-2 (3 YOE)** Concurrent Wallet & Transfer Engine (`REQUIRES_NEW`, `@Version` vs `PESSIMISTIC_WRITE`, `JOIN FETCH` / `@EntityGraph`, `EXPLAIN`, HikariCP + Tomcat sizing, `@RestControllerAdvice`, `@Async`) |
| [`03-fintech-banking-core`](./03-fintech-banking-core) | `com.fintech.banking:fintech-banking-core` | `8083` | **Retail Banking Core** (Google signup/signin with idempotent provisioning, accounts/balances/ledger, idempotent deposits/withdrawals/transfers, ascending-ID locks, `REQUIRES_NEW` audits, shared mail notifications, `ProblemDetail`, metrics) |
| [`fintech-ui`](./fintech-ui) | React + shadcn/ui | `5173` | **Frontend Console** connecting to 01 and 02 (`no-auth` / Bearer `test-auth` & `auth`) |
| [`banking-ui`](./banking-ui) | React + shadcn/ui | `5174` | **Banking Console** connecting to 03 (Google sign-in / Bearer fallback, accounts, deposits/withdrawals, transfers, ledger, diagnostics) |
| [`portfolio-ui`](./portfolio-ui) | React + shadcn/ui (`runtime: static`) | `5175` | **Developer Portfolio** (JSON-driven, Zod build-time validation, 3 themes, SVG architecture schematics, `⌘K` palette, pluggable contact transport, Render Static CDN) |

## Quick Start

Three services use an embedded H2 database (in-memory, zero external setup required) and include integration tests proving every behavior.

```bash
# Build and test all Java modules in topological order (common libraries -> all services)
cd ~/dev
mvn test

# Package & install all modules into ~/.m2 (required once before running a single submodule directly)
mvn install

# Run services from the root workspace (explicit auth profile required; combine with local/dev/perf/uat/prd)
mvn -pl 01-junior-expense-tracker spring-boot:run -Dspring-boot.run.profiles=local,no-auth
mvn -pl 02-mid-sde2-fintech-wallet spring-boot:run -Dspring-boot.run.profiles=local,no-auth
mvn -pl 03-fintech-banking-core spring-boot:run -Dspring-boot.run.profiles=local,no-auth

# Run the React + shadcn/ui frontends (expect backends on 8081/8082 and 8083)
cd ~/dev/fintech-ui && npm run dev
cd ~/dev/banking-ui && npm run dev
cd ~/dev/portfolio-ui && npm run dev
```

## CI/CD & Render Deployment (GHCR)

- **Generic Reusable Workflows** (`.github/workflows/`, usable via `workflow_call` or manual **Run workflow** by passing a `service` folder name and `environment`):
  - [`maven-ci.yml`](./.github/workflows/maven-ci.yml): Runs Maven CI for a module/folder (`service`, `java-version`, `maven-goal`), automatically resolving `-pl <service> -am` when part of root `pom.xml`.
  - [`node-ci.yml`](./.github/workflows/node-ci.yml): Runs `npm ci` plus `lint`, `test`, and `build` scripts present in `<service>/package.json`.
  - [`docker-ghcr.yml`](./.github/workflows/docker-ghcr.yml): Builds `<service>/Dockerfile` and pushes two tags: mutable `:<env>` (e.g. `dev`, `perf`, `uat`, `prd`) and immutable `:<full-git-sha>`. Blueprint values reference `:<env>`; `main.yml` deployments pin `:<full-git-sha>` unless another `image-tag` is supplied (see the [launch runbook](./render/README.md#first-time-environment-launch-runbook)).
  - [`render-deploy.yml`](./.github/workflows/render-deploy.yml): Resolves a folder or Render service name via `render/generated-blueprints/<environment>/<service>.yaml` under GitHub Environment `environment`, pushes the Blueprint's public env vars plus any matching non-empty `sync: false` (or `secret-keys`) GitHub Secrets to Render's runtime env vars, and triggers deployment via the Render REST API using `RENDER_API_KEY`. Set `deploy=false` on manual dispatch to sync secrets/values only. Public values and secrets are merged before deploy because GitHub cannot enumerate secrets and cross-service `fromService` references cannot cross Blueprint boundaries.
- **Pull Request Checks** ([`pr-checks.yml`](./.github/workflows/pr-checks.yml)): Automatically runs `maven-ci` and/or `node-ci` on PRs to `main` based on changed folders (including transitive Maven dependents when shared libraries change) and reports the required `PR Checks` gatekeeper status.
- **Manual Release Pipeline (`workflow_dispatch` only)** ([`main.yml`](./.github/workflows/main.yml)): Direct pushes to `main` are blocked; trigger manually from GitHub Actions (`Run workflow`) choosing target `environment` (`dev`, `perf`, `uat`, `prd`), `service` (`all` or comma-separated folder names such as `03-fintech-banking-core,banking-ui` to deploy multiple services in one run), `push-images` (build/push GHCR images), `deploy` (trigger Render deploys in parallel per selected service), `sync-env` (sync Render env vars/secrets even when `deploy=false`), and optional `image-tag` (promote/rollback an existing SHA while skipping CI and image builds).
- **GitOps Render Values & Per-Service Blueprints (`render/`)**:
  - One Render service per Blueprint per environment: edit `render/values/<env>/<service-folder>.yaml` (source of truth), then run `python3 render/render.py` to generate `render/generated-blueprints/<env>/<service-folder>.yaml` (concrete files registered on Render). Enable the tracked pre-commit hook once with `git config core.hooksPath .githooks` so staged `render/values/` edits auto-regenerate and stage Blueprints. `python3 render/render.py check` verifies values/blueprint drift and secret mappings in PR Checks and `main.yml`; see [`render/README.md`](./render/README.md). All automation scripts are Python (install `PyYAML` via `python3 -m pip install -r requirements.txt` when running locally).
  - Auth profiles (`no-auth`, `test-auth`, `auth`) and environment profiles (`local`, `dev`, `perf`, `uat`, `prd`) are strictly separate and combined in `SPRING_PROFILES_ACTIVE` (`dev,auth`, `perf,test-auth`, `uat,auth`, `prd,auth`) — that single setting controls both Spring Security and the `"environment"` metric tag (no `OBSERVABILITY_ENV` needed; `perf` intentionally uses `test-auth` so concurrent requests generate distinct `perf-<id>@fintech.local` users).
  - All public env vars (`SPRING_PROFILES_ACTIVE`, `GOOGLE_CLIENT_ID`, `CORS_ALLOWED_ORIGINS`, `VITE_GOOGLE_CLIENT_ID`, `VITE_FARO_ENV`, and explicit API URLs such as `https://fintech-banking-core-dev.onrender.com` because Render `fromService` only works within one Blueprint) live in `publicEnvVars` in values files. `sync: false` secrets (`GRAFANA_OTLP_ENDPOINT`, `GRAFANA_OTLP_AUTH_HEADER`, `VITE_FARO_COLLECTOR_URL`, optional `PERF_BEARER_TOKEN`, banking mail sender `SPRING_MAIL_USERNAME`, `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`) are declared in `secretEnvVars`, stored in GitHub Secrets (repo or Environment scope), and synced manually or before CD by [`render-deploy.yml`](./.github/workflows/render-deploy.yml).
- **One-time setup**: Follow the step-by-step [First-time environment launch runbook](./render/README.md#first-time-environment-launch-runbook): add `RENDER_API_KEY` and any `sync: false` secrets in GitHub **Settings -> Secrets and variables -> Actions** (or per GitHub **Environment**), build/push initial `:<env>` and `:<full-sha>` images with `main.yml` (`push-images=true`, `deploy=false`), ensure GHCR packages are **Public**, register each `render/generated-blueprints/<env>/<service-folder>.yaml` on Render via **New -> Blueprint** using its concrete **Blueprint Path** (one Blueprint instance per service/env; migrate existing services off the removed monolithic `render-<env>.yaml` Blueprints so one service is never owned by two Blueprints), sync env vars/secrets with `render-deploy.yml` (`deploy=false`), then deploy with `main.yml` (`deploy=true`). For Google Sign-In in `dev`/`uat`/`prd`, register each UI (`fintech-ui` and `banking-ui`) `.onrender.com` URL under **Authorized JavaScript origins** in Google Cloud Console.

## Adding a New Spring Boot Microservice

1. **Maven & common libraries ([`pom.xml`](./pom.xml))**
   - Create a module folder (e.g. `03-<service-name>`) with a `pom.xml` inheriting parent `com.fintech:fintech-platform` (`<relativePath>../pom.xml</relativePath>`) and depending on `com.fintech.common:authentication-library` and `com.fintech.common:observability-library` (versions managed in root `pom.xml`).
   - Register `<module>03-<service-name></module>` in root [`pom.xml`](./pom.xml) — [`pr-checks.yml`](./.github/workflows/pr-checks.yml) and [`maven-ci.yml`](./.github/workflows/maven-ci.yml) pick it up automatically.
   - *(If adding a new shared library under `common/`, register it in `<modules>` and `<dependencyManagement>` in root `pom.xml`; PRs touching it will automatically run tests for all dependent services.)*
2. **Profiles, auth & runtime config**
   - Do **not** hardcode a default `spring.profiles.active` or `spring.profiles.group` in `application.yml`; require one explicit auth profile (`no-auth`, `test-auth`, `auth`) paired with an optional env profile (`local`, `dev`, `perf`, `uat`, `prd`, e.g. `SPRING_PROFILES_ACTIVE=dev,auth`).
   - Add `application-auth.yml` (`common.auth.google.client-id: ${GOOGLE_CLIENT_ID:}`, `require-verified-email: true`, `default-roles`) and `application-test-auth.yml` (`common.auth.test.bearer-token: ${PERF_BEARER_TOKEN:test-perf-token}`, `default-roles`).
   - Bind `server.port: ${PORT:<unique-local-port>}` and `common.auth.allowed-origins: ${CORS_ALLOWED_ORIGINS:}`, and allow an unauthenticated health endpoint under `common.auth.public-paths` (e.g. `/api/health` or `/actuator/health`).
3. **Tests & local debug config**
   - Add domain tests plus profile integration tests (`no-auth`, `test-auth`, `auth`) — PRs run `mvn -B -pl <service> -am clean test`.
   - Optionally add `no-auth` and `test-auth` launch entries to [`.vscode/launch.json`](./.vscode/launch.json).
4. **Dockerfile & Maven reactor sync**
   - Add `<service>/Dockerfile` using the repo root (`.`) context and `mvn -B -pl <service> -am package -DskipTests` (following [`02-mid-sde2-fintech-wallet/Dockerfile`](./02-mid-sde2-fintech-wallet/Dockerfile)), copying `common/authentication-library`, `common/observability-library`, and `common/mail-library` as needed.
   - **Important:** Because root `pom.xml` validates every `<module>` directory during `-pl ... -am`, add `COPY <new-service>/pom.xml <new-service>/pom.xml` to existing backend Dockerfiles as well (`01-...`, `02-...`, `03-...`).
5. **Render GitOps values, Blueprints & secrets (`render/`)**
   - Add `render/values/<env>/<service-folder>.yaml` for `dev`, `perf`, `uat`, and `prd` pointing `image` to `ghcr.io/shaikaleemahamed123/spring-dev/<folder-name>:<env>` with matching `healthCheckPath`, all public env vars under `publicEnvVars`, and secrets under `secretEnvVars` (`GRAFANA_OTLP_ENDPOINT`, `GRAFANA_OTLP_AUTH_HEADER`, etc.). Run `python3 render/render.py` to generate `render/generated-blueprints/<env>/<service-folder>.yaml` (one service per Blueprint). See [`render/README.md`](./render/README.md).
   - For any new secret env vars, add the key to `secretEnvVars`, store the value in GitHub **Settings -> Secrets and variables -> Actions** (repo or environment), and map `SYNC_SECRET_<SECRET_NAME>: ${{ secrets.<SECRET_NAME> }}` in [`render-deploy.yml`](./.github/workflows/render-deploy.yml). `python3 render/render.py check` fails if a declared secret lacks a mapping.
6. **Dashboards, telemetry & perf suite**
   - Because the service depends on `observability-library`, the 3 shared platform dashboards ([`platform-jvm.json`](./observability/grafana/dashboards/platform-jvm.json), [`platform-apm.json`](./observability/grafana/dashboards/platform-apm.json), and [`platform-infrastructure.json`](./observability/grafana/dashboards/platform-infrastructure.json)) cover it automatically via single-select `$environment` (`local`, `dev`, `perf`, `uat`, `prd`) and `$application`.
   - Add domain-specific counters/timers via `MetricsRecorder` (or `MeterRegistry`) and create a domain dashboard (`observability/grafana/dashboards/<domain>-business.json`) if the service introduces a new business domain.
   - Add `<service>.js` under [`perf-tests/services/`](./perf-tests/README.md) importing [`perf-tests/common/`](./perf-tests/common/config.js) so `./perf-tests/run.sh` and [`perf-test.yml`](./.github/workflows/perf-test.yml) cover it automatically.
7. **PR merge & first-time launch order**
   - Open a PR against protected `main` (`PR Checks` must pass before merging).
   - For a brand-new deployable service or new environment: push initial `:<env>` images first via [`main.yml`](./.github/workflows/main.yml) with `push-images` checked and `deploy` unchecked (or per service via [`docker-ghcr.yml`](./.github/workflows/docker-ghcr.yml)), set any new GHCR package to **Public**, register/sync each new per-service `render/generated-blueprints/<env>/<service-folder>.yaml` Blueprint on Render so Render creates the services, optionally sync GitHub Secrets via [`render-deploy.yml`](./.github/workflows/render-deploy.yml) manual dispatch with `deploy=false`, and then run [`main.yml`](./.github/workflows/main.yml) with `deploy` checked selecting one or more services (or `all`).

## Observability & Dashboards

- **Shared starter ([`common/observability-library`](./common/observability-library)):** Automatically configures Actuator (`/actuator/health`, `/actuator/prometheus`), HTTP latency histograms, OpenTelemetry tracing (`traceId`/`spanId` correlation + W3C `traceparent`), common `application` + `environment` metric tags, and [`MetricsRecorder`](./common/observability-library/src/main/java/com/fintech/common/observability/metrics/MetricsRecorder.java).
- **Local & perf testing (Prometheus + Grafana):**
  ```bash
  docker compose -f observability/docker-compose.yml up -d
  ```
  - **Grafana:** `http://localhost:3000` (anonymous Admin enabled; opens 3 shared **Platform** dashboards — [`platform-jvm.json`](./observability/grafana/dashboards/platform-jvm.json), [`platform-apm.json`](./observability/grafana/dashboards/platform-apm.json), and [`platform-infrastructure.json`](./observability/grafana/dashboards/platform-infrastructure.json) — plus domain dashboards like [`fintech-business.json`](./observability/grafana/dashboards/fintech-business.json)).
  - **Prometheus:** `http://localhost:9090` (scrapes `localhost:8081`, `localhost:8082`, and `localhost:8083` `/actuator/prometheus` every `5s`).
- **Live Render deployments (Grafana Cloud + Grafana Faro):**
  - Add these 3 optional secrets in GitHub **Settings -> Secrets and variables -> Actions** and run `Monorepo Pipeline` (`deploy=true`):
    - `GRAFANA_OTLP_ENDPOINT` — Grafana Cloud OTLP gateway URL (e.g. `https://otlp-gateway-prod-ap-south-1.grafana.net/otlp`)
    - `GRAFANA_OTLP_AUTH_HEADER` — `Basic <base64(instanceId:accessPolicyToken)>`
    - `VITE_FARO_COLLECTOR_URL` — Grafana Cloud Frontend Observability (Faro) collector URL (`https://faro-collector-prod-....grafana.net/collect/...`)
  - Optionally add `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` (Personal-mode Google OAuth client scoped to `gmail.send`), and `SPRING_MAIL_USERNAME` (the sending Gmail address) to enable async banking notification emails over the Gmail API HTTPS path on port `443`; Render Free blocks outbound SMTP ports `25`/`465`/`587`. The Sign-In client (`GOOGLE_CLIENT_ID`) stays a separate project/client. When Gmail credentials are not configured, `03-fintech-banking-core` runs without a `MailService` bean and reports `notificationQueued: false`. See [`render/README.md`](./render/README.md#gmail-api-mail-delivery-personal-mode-sender-project).
  - When configured, all three Spring Boot services push metrics, traces, and structured logs outbound over OTLP, and both `fintech-ui` and `banking-ui` ship Web Vitals, errors, API latencies, and `traceparent` headers linked directly to backend traces (all 4 dashboard JSONs in [`observability/grafana/dashboards/`](./observability/grafana/dashboards) use a portable `$datasource` variable so they also work via **Dashboards -> New -> Import** in Grafana Cloud).

## SDE-2 "Definition of Done" Mapping (Project 2)

1. **`@Transactional` self-invocation pitfall**: Demonstrated & tested in `TransactionalPitfallTest` and `TransferService` (`this.internalMethod()` bypasses the Spring AOP proxy vs. injecting a separate bean / proxy).
2. **N+1 query fix & SQL `EXPLAIN`**: Demonstrated in `WalletQueryService` & `NPlusOneAndExplainTest` (asserting Hibernate statement count drops from `1 + N` to `1` via `JOIN FETCH` and `@EntityGraph`, plus `/api/wallets/explain-demo`).
3. **Optimistic (`@Version`) vs. Pessimistic (`PESSIMISTIC_WRITE`) locking**: Demonstrated in `WalletService` & `WalletLockingConcurrencyTest` (concurrent `@Version` updates throw `OptimisticLockingFailureException` -> HTTP 409; concurrent `PESSIMISTIC_WRITE` transfers serialize with deterministic lock ordering to avoid deadlocks).
4. **Tomcat + HikariCP thread/connection pool sizing**: Configured in `application.yml` (`server.tomcat.threads.max`, `hikari.maximum-pool-size`, `connection-timeout`, `leak-detection-threshold`), exposed at `/api/diagnostics/pools`, and decoupled from slow downstream calls via bounded `@Async`.

## Architecture & Knowledge Base

- **High-Level Design:** [`docs/HLD.md`](./docs/HLD.md)
- **Low-Level Design:** [`docs/LLD.md`](./docs/LLD.md)
- **Engineering Learnings & Gotchas:** [`docs/LEARNINGS.md`](./docs/LEARNINGS.md) — living knowledge base covering Docker networking, local observability, frontend runtime config, Grafana Faro, Render GitOps, CI/CD, and Spring Boot lessons.
