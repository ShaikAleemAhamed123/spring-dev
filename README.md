# Fintech Financial Platform — Multi-Module Spring Boot Workspace

A Maven multi-module Spring Boot 3 (Java 21) workspace uniting shared common libraries with two runnable financial services illustrating **Junior (1–2 YOE)** to **Mid / SDE-2 (3 YOE Target)** engineering standards.

## Module Structure

| Module | Artifact | Port | Role / Key Concepts |
| :--- | :--- | :--- | :--- |
| [`.`](./pom.xml) | `com.fintech:fintech-platform` | — | **Root Parent & Aggregator POM** (Java 21, Spring Boot 3.4.13, shared `dependencyManagement`) |
| [`common/authentication-library`](./common/authentication-library) | `com.fintech.common:authentication-library` | — | **Shared Security Starter** (`no-auth`, `test-auth`, `auth` Google OAuth2/OIDC, `ProblemDetail` 401/403) |
| [`01-junior-expense-tracker`](./01-junior-expense-tracker) | `com.fintech.benchmark:junior-expense-tracker` | `8081` | **Junior (1–2 YOE)** CRUD baseline (`@RestController`, basic JPA/Hibernate, `application.yaml`, Prometheus metrics) |
| [`02-mid-sde2-fintech-wallet`](./02-mid-sde2-fintech-wallet) | `com.fintech.benchmark:mid-sde2-fintech-wallet` | `8082` | **Mid / SDE-2 (3 YOE)** Concurrent Wallet & Transfer Engine (`REQUIRES_NEW`, `@Version` vs `PESSIMISTIC_WRITE`, `JOIN FETCH` / `@EntityGraph`, `EXPLAIN`, HikariCP + Tomcat sizing, `@RestControllerAdvice`, `@Async`) |
| [`fintech-ui`](./fintech-ui) | React + shadcn/ui | `5173` | **Frontend Console** connecting to both services (`no-auth` / Bearer `test-auth` & `auth`) |

## Quick Start

Both services use an embedded H2 database (in-memory, zero external setup required) and include integration tests proving every behavior.

```bash
# Build and test all Java modules in topological order (common library -> both services)
cd ~/dev
mvn test

# Package & install all modules into ~/.m2 (required once before running a single submodule directly)
mvn install

# Run either service from the root workspace (explicit profile required: no-auth, test-auth, or auth)
mvn -pl 01-junior-expense-tracker spring-boot:run -Dspring-boot.run.profiles=no-auth
mvn -pl 02-mid-sde2-fintech-wallet spring-boot:run -Dspring-boot.run.profiles=no-auth

# Run the React + shadcn/ui frontend (expects backends on 8081 / 8082)
cd ~/dev/fintech-ui
npm run dev
```

## CI/CD & Render Deployment (GHCR)

- **Generic Reusable Workflows** (`.github/workflows/`, usable via `workflow_call` or manual **Run workflow** by passing a `service` folder name):
  - [`maven-ci.yml`](./.github/workflows/maven-ci.yml): Runs Maven CI for a module/folder (`service`, `java-version`, `maven-goal`), automatically resolving `-pl <service> -am` when part of root `pom.xml`.
  - [`node-ci.yml`](./.github/workflows/node-ci.yml): Runs `npm ci` plus `lint`, `test`, and `build` scripts present in `<service>/package.json`.
  - [`docker-ghcr.yml`](./.github/workflows/docker-ghcr.yml): Builds `<service>/Dockerfile` and pushes `ghcr.io/<owner>/<repo>/<service>:latest` and `:<sha>`.
  - [`render-deploy.yml`](./.github/workflows/render-deploy.yml): Resolves a folder or Render service name via [render.yaml](./render.yaml), pushes any matching `sync: false` (or `secret-keys`) GitHub Secrets to Render's runtime env vars, and triggers deployment via the Render REST API using `RENDER_API_KEY`.
- **Pull Request Checks** ([`pr-checks.yml`](./.github/workflows/pr-checks.yml)): Automatically runs `maven-ci` and/or `node-ci` on PRs to `main` based on changed folders (including transitive Maven dependents when shared libraries change) and reports the required `PR Checks` gatekeeper status.
- **Manual Release Pipeline (`workflow_dispatch` only)** ([`main.yml`](./.github/workflows/main.yml)): Direct pushes to `main` are blocked; trigger manually from GitHub Actions (`Run workflow`) after merging to build/push GHCR images and deploy to Render (`all` or a folder name).
- **Env vars & secrets**: All public env vars (`SPRING_PROFILES_ACTIVE`, `GOOGLE_CLIENT_ID`, `CORS_ALLOWED_ORIGINS`, `VITE_GOOGLE_CLIENT_ID`, `fromService` URLs) live directly in [render.yaml](./render.yaml); any secret env vars (`sync: false`) stored in GitHub Secrets are synced to Render during CD.
- **One-time setup**: Add `RENDER_API_KEY` (and any `sync: false` secrets) in GitHub **Settings -> Secrets and variables -> Actions**, ensure all GHCR packages are **Public** (or configure Render Registry Credentials), and sync [render.yaml](./render.yaml) on Render.

## SDE-2 "Definition of Done" Mapping (Project 2)

1. **`@Transactional` self-invocation pitfall**: Demonstrated & tested in `TransactionalPitfallTest` and `TransferService` (`this.internalMethod()` bypasses the Spring AOP proxy vs. injecting a separate bean / proxy).
2. **N+1 query fix & SQL `EXPLAIN`**: Demonstrated in `WalletQueryService` & `NPlusOneAndExplainTest` (asserting Hibernate statement count drops from `1 + N` to `1` via `JOIN FETCH` and `@EntityGraph`, plus `/api/wallets/explain-demo`).
3. **Optimistic (`@Version`) vs. Pessimistic (`PESSIMISTIC_WRITE`) locking**: Demonstrated in `WalletService` & `WalletLockingConcurrencyTest` (concurrent `@Version` updates throw `OptimisticLockingFailureException` -> HTTP 409; concurrent `PESSIMISTIC_WRITE` transfers serialize with deterministic lock ordering to avoid deadlocks).
4. **Tomcat + HikariCP thread/connection pool sizing**: Configured in `application.yml` (`server.tomcat.threads.max`, `hikari.maximum-pool-size`, `connection-timeout`, `leak-detection-threshold`), exposed at `/api/diagnostics/pools`, and decoupled from slow downstream calls via bounded `@Async`.
