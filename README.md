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

- **Reusable Workflows** (`.github/workflows/`):
  - [`maven-ci.yml`](./.github/workflows/maven-ci.yml): Generic Maven test/build workflow (`java-version`, `maven-args`, `working-directory`).
  - [`node-ci.yml`](./.github/workflows/node-ci.yml): Generic Node install/lint/test/build workflow (`node-version`, `working-directory`, `lint-script`, `test-script`, `build-script`).
  - [`docker-ghcr.yml`](./.github/workflows/docker-ghcr.yml): Generic Docker Buildx build & push to `ghcr.io/<owner>/<repo>/<image-name>`.
  - [`render-deploy.yml`](./.github/workflows/render-deploy.yml): Generic Render Deploy Hook trigger (`service-name`, `deploy-hook-url` secret).
- **Service Pipelines** (path-filtered): [`expense-tracker.yml`](./.github/workflows/expense-tracker.yml), [`wallet-engine.yml`](./.github/workflows/wallet-engine.yml), and [`fintech-ui.yml`](./.github/workflows/fintech-ui.yml).
- **Blueprint**: [render.yaml](./render.yaml) pulls `fintech-expense-tracker` and `fintech-wallet-engine` from GHCR (`runtime: image`) and deploys `fintech-console-ui` (`runtime: static`, `autoDeployTrigger: off`) via CI deploy hook.
- **One-time setup after first CI run**:
  1. In GitHub **Packages**, set the two `fintech-expense-tracker` / `fintech-wallet-engine` packages to **Public** (or add a Render Registry Credential in `render.yaml`).
  2. In Render **Settings -> Deploy Hook** for each service, copy the hook URL into GitHub **Settings -> Secrets and variables -> Actions** as `RENDER_EXPENSE_DEPLOY_HOOK`, `RENDER_WALLET_DEPLOY_HOOK`, and `RENDER_UI_DEPLOY_HOOK`.
  3. In Render **Blueprint -> Manual Sync / Apply**, sync the updated `render.yaml`.

## SDE-2 "Definition of Done" Mapping (Project 2)

1. **`@Transactional` self-invocation pitfall**: Demonstrated & tested in `TransactionalPitfallTest` and `TransferService` (`this.internalMethod()` bypasses the Spring AOP proxy vs. injecting a separate bean / proxy).
2. **N+1 query fix & SQL `EXPLAIN`**: Demonstrated in `WalletQueryService` & `NPlusOneAndExplainTest` (asserting Hibernate statement count drops from `1 + N` to `1` via `JOIN FETCH` and `@EntityGraph`, plus `/api/wallets/explain-demo`).
3. **Optimistic (`@Version`) vs. Pessimistic (`PESSIMISTIC_WRITE`) locking**: Demonstrated in `WalletService` & `WalletLockingConcurrencyTest` (concurrent `@Version` updates throw `OptimisticLockingFailureException` -> HTTP 409; concurrent `PESSIMISTIC_WRITE` transfers serialize with deterministic lock ordering to avoid deadlocks).
4. **Tomcat + HikariCP thread/connection pool sizing**: Configured in `application.yml` (`server.tomcat.threads.max`, `hikari.maximum-pool-size`, `connection-timeout`, `leak-detection-threshold`), exposed at `/api/diagnostics/pools`, and decoupled from slow downstream calls via bounded `@Async`.
