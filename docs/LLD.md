# Low-Level Design (LLD) — Fintech Financial Platform

---

## 1. Maven Reactor & Module Layout

Root aggregator [`pom.xml`](../pom.xml):
- **Parent:** `org.springframework.boot:spring-boot-starter-parent:3.4.13`
- **Coordinates:** `com.fintech:fintech-platform:1.0.0` (`<packaging>pom</packaging>`, `<java.version>21</java.version>`)
- **Modules (topological build order):**
  1. `common/authentication-library` (`com.fintech.common:authentication-library`)
  2. `common/observability-library` (`com.fintech.common:observability-library`)
  3. `common/mail-library` (`com.fintech.common:mail-library`)
  4. `01-junior-expense-tracker` (`com.fintech.benchmark:junior-expense-tracker`)
  5. `02-mid-sde2-fintech-wallet` (`com.fintech.benchmark:mid-sde2-fintech-wallet`)
  6. `03-fintech-banking-core` (`com.fintech.banking:fintech-banking-core`)
- **Dependency Management:** All three `common/*` artifacts are pinned to `${project.version}` in root `<dependencyManagement>`; all Spring Boot, Micrometer, OpenTelemetry, Security, Jakarta Mail/Angus Mail, and H2 versions inherit cleanly from `spring-boot-starter-parent:3.4.13`.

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

## 4. Shared Mail Starter (`common/mail-library`)

### 4.1 Auto-Configuration (`CommonMailAutoConfiguration`)
Registered in [`META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`](../common/mail-library/src/main/resources/META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports):

- `@AutoConfiguration`, `@ConditionalOnClass({RestClient.class, MimeMessage.class})`, `@ConditionalOnProperty(prefix = "common.mail", name = "enabled", havingValue = "true", matchIfMissing = true)`, `@EnableConfigurationProperties({MailProperties.class, GmailProperties.class})`.
- Registers `GmailApiMailService` as `MailService` when `common.mail.gmail.client-id`, `common.mail.gmail.client-secret`, and `common.mail.gmail.refresh-token` are all non-blank and no custom `MailService` bean exists (`@ConditionalOnMissingBean(MailService.class)`). It creates a `RestClient` with configured connect/read timeouts and uses `common.mail.gmail.sender` as sender.
- There is no SMTP/`JavaMailSender` or Brevo auto-configuration; if any Gmail credential is missing or `common.mail.enabled=false`, no default `MailService` bean is registered.

### 4.2 Configuration Properties (`MailProperties` + `GmailProperties`)

`common.mail.*` (`MailProperties`):

| Property | Type / Default | Behavior |
| :--- | :--- | :--- |
| `common.mail.enabled` | `boolean` (`true`) | Master switch for registering the default `MailService` provider |
| `common.mail.reply-to` | `String` (`""`) | Default `Reply-To` address; overridable per message |
| `common.mail.subject-prefix` | `String` (`""`) | Prefix prepended to every message subject |
| `common.mail.encoding` | `String` (`UTF-8`) | Character encoding applied to MIME message parts/headers |

`common.mail.gmail.*` (`GmailProperties`):

| Property | Type / Default | Behavior |
| :--- | :--- | :--- |
| `common.mail.gmail.client-id` | `String` (`""`) | Google OAuth client ID (masked in `toString()`) |
| `common.mail.gmail.client-secret` | `String` (`""`) | Google OAuth client secret (masked in `toString()`) |
| `common.mail.gmail.refresh-token` | `String` (`""`) | Refresh token scoped to `https://www.googleapis.com/auth/gmail.send` (masked in `toString()`) |
| `common.mail.gmail.sender` | `String` (`""`) | Sender Gmail address (`From`); bound from `SPRING_MAIL_USERNAME` in `03` |
| `common.mail.gmail.sender-name` | `String` (`Fintech Banking`) | Optional sender display name |
| `common.mail.gmail.token-url` | `String` (`https://oauth2.googleapis.com/token`) | OAuth token endpoint override |
| `common.mail.gmail.send-url` | `String` (`https://gmail.googleapis.com/gmail/v1/users/me/messages/send`) | Gmail send endpoint override |
| `common.mail.gmail.connect-timeout` | `Duration` (`5s`) | HTTPS connect timeout |
| `common.mail.gmail.read-timeout` | `Duration` (`10s`) | HTTPS read timeout |

### 4.3 API, Behavior & Extensibility
- **`MailService#send(MailMessage)`** ([`MailService.java`](../common/mail-library/src/main/java/com/fintech/common/mail/MailService.java)): single-method `@FunctionalInterface` extension point for email delivery. The Gmail implementation lives in feature package `com.fintech.common.mail.gmail`; `GmailApiMailService` is a thin public orchestrator and internal collaborators are package-private behind narrow interfaces (no `I` prefixes or `interfaces` folder, per Java conventions):
  - `GmailMessageEncoder` / `GmailMimeMessageEncoder` builds the MIME message (validating sender, applying subject prefix/encoding, recipients, reply-to, custom headers, text/HTML alternatives, and base64 attachments) and returns an immutable `GmailMessagePayload`.
  - `GmailAccessTokenProvider` / `GmailOAuthAccessTokenProvider` exchanges the stored refresh token at `token-url` using `grant_type=refresh_token`, validates the response, caches the access token until shortly before expiry, supports forced refresh, and masks/validates credentials.
  - `GmailMessageClient` / `GmailApiClient` POSTs JSON `{"raw":"<base64url MIME>"}` to `send-url` with `Authorization: Bearer <token>`, retries once with a forced fresh token on HTTP `401`, parses the Gmail message ID, and maps HTTP/transport errors to `MailDeliveryException` via `GmailErrorSupport`.
  - `GmailApiMailService` depends on the encoder/client abstractions, validates the message, logs recipient count/subject/message ID without credentials, and remains synchronous.
- **OAuth project model:** user sign-in continues to validate Google ID tokens against public `GOOGLE_CLIENT_ID` (`spring-dev` project). Gmail sending uses a separate Personal-mode Google Cloud project/OAuth client (single creator Gmail account, `gmail.send` scope, no 7-day refresh-token expiry/test users/publishing/domain). Existing External/Internal projects cannot switch to Personal mode, so the sender project is created separately; see [`render/README.md`](../render/README.md#gmail-api-mail-delivery-personal-mode-sender-project).
- **Failure Contract:** missing sender (`common.mail.gmail.sender` blank), missing OAuth credentials, OAuth token-exchange errors (`invalid_grant`, etc.), Gmail non-2xx responses (status + truncated error body), MIME/Jakarta Mail errors, and transport failures throw unchecked `MailDeliveryException`. Credentials are masked in `GmailProperties.toString()`.
- **Extensibility:** define a custom `MailService` bean to replace the auto-configured provider; auto-configuration backs off automatically. Sending is synchronous by design so services offload via their bounded executor.
- **Consumer (`03-fintech-banking-core`):** `NotificationService` checks `ObjectProvider<MailService>.getIfAvailable()` before queueing work (returning `notificationQueued`/`welcomeEmailQueued=false` when absent) and delegates to `AsyncMailDispatcher` (`@Async("notificationExecutor")`), which builds immutable `MailMessage` welcome/account/deposit/withdrawal/transfer debit+credit bodies, catches delivery failures, and records `fintech.banking.emails` (`type`, `outcome`). `01`/`02` do not depend on `mail-library`.
- **Tests:** `CommonMailAutoConfigurationTest` (conditions, property binding, Gmail credential completeness, disabled mode, custom-bean back-off, credential masking), `GmailApiMailServiceTest` (end-to-end service/token-cache/401 retry/error wrapping/validation through mocked HTTP), `GmailMimeMessageEncoderTest` (MIME recipients/headers/alternative/plain/html/attachment encoding), `GmailOAuthAccessTokenProviderTest` (token cache expiry, force refresh, token-response validation/error wrapping), and `MailMessageTest` (validation, immutability).

---

## 5. Microservice Contracts

### 5.1 Baseline Comparison (`01` vs. Canonical `02`)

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

### 5.2 `01-junior-expense-tracker` Endpoints & Metrics
- **Entities:** `Account` (`accounts`: `id`, `ownerName`, `accountType`, `balance`), `Expense` (`expenses`: `id`, `title`, `category`, `amount`, `createdAt`, `@ManyToOne Account account`).
- **Seed Data (`DataInitializer`):** `Alice` (`CHECKING`, `2500.00`), `Bob` (`SAVINGS`, `8000.00`), and 3 sample expenses when empty.
- **API:**
  - `/api/accounts`: `GET`, `GET /{id}`, `POST` (`201`), `PUT /{id}`, `DELETE /{id}` (`204`)
  - `/api/expenses`: `GET` (`?category=`), `POST` (`CreateExpenseRequest{accountId, title, category, amount}` -> `201`), `DELETE /{id}` (`204`)
- **Metrics:** `fintech.account.operations` (`operation`, `outcome`), `fintech.expense.operations` (`operation=list|record|delete`, `outcome`), `fintech.expense.recorded.amount`, `fintech.expense.operation.duration` (`operation=record`).

### 5.3 `02-mid-sde2-fintech-wallet` Data Model, Execution Flow & APIs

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

### 5.4 `03-fintech-banking-core` Data Model, Flows & APIs

- **Runtime/Config:** Port `${PORT:8083}`, H2 `bankingdb` (`ddl-auto: create-drop`), Hikari `FintechBankingHikariPool` (`max=10`, `minIdle=5`, `connectionTimeout=2000ms`, `leakDetectionThreshold=3000ms`), Tomcat `max=20`/`min-spare=5`, `open-in-view: false`, `public-paths: [/api/health]`, `required-roles: [BANKING_USER]`, Hibernate statistics on. Profiles: `application-auth.yml` (`GOOGLE_CLIENT_ID`, verified email, role `BANKING_USER`) and `application-test-auth.yml` (`PERF_BEARER_TOKEN` default `test-perf-token`, fixed `PERF_PRINCIPAL` default `perf-banker@fintech.local`, role `BANKING_USER`). Optional Gmail API mail settings under `common.mail.gmail.*` (`client-id`, `client-secret`, `refresh-token`, `sender` from `SPRING_MAIL_USERNAME`, `sender-name`) + `common.mail.subject-prefix`.
- **Configuration Properties (`BankingProperties`):** Defined as a Java `record` annotated with `@ConfigurationProperties(prefix = "banking")` (matching `AuthProperties`, `ObservabilityProperties`, `MailProperties`, and `GmailProperties`). Because Java `record`s are implicitly `final` and lack a no-arg constructor, `@Configuration` won't work on them; instead they must be registered via `@EnableConfigurationProperties(BankingProperties.class)` on `FintechBankingCoreApplication` (or on the starter's `@AutoConfiguration` class for `common/*`).
- **Entities:**
  - `Customer` (`customers`): unique `google_sub` (immutable Google subject), unique `email`, `fullName`, `pictureUrl`, `createdAt`, `lastLoginAt`, `@Version`.
  - `BankAccount` (`bank_accounts`): unique `account_number` (`FNB` + 10 digits), optional nickname, `AccountType` (`CHECKING`/`SAVINGS`), `AccountStatus` (`ACTIVE`/`FROZEN`/`CLOSED`), 3-letter currency, `BigDecimal balance` (`precision 19 scale 4`), `@Version`, many-to-one `Customer`.
  - `BankTransaction` (`bank_transactions`): unique `reference_id` (idempotency key), `TransactionType` (`ACCOUNT_OPENING`/`DEPOSIT`/`WITHDRAWAL`/`TRANSFER`), amount/currency, optional source/target account + balances-after, description, timestamp.
  - `LedgerEntry` (`ledger_entries`): account FK, transaction FK, `DEBIT`/`CREDIT` entry type, amount, `balance_after`, createdAt; list query ordered newest-first by `createdAt, id`.
  - `AuditRecord` (`audit_records`): reference/event type/detail/timestamp; attempt audits written via `AuditLogService.recordAudit` (`REQUIRES_NEW`).
- **Google signup/signin flow (`POST /api/auth/session`):** `CurrentPrincipalResolver` derives `sub`/`email` from the JWT (Google OIDC email claim or test-auth claim) or `banking.demo-*` in `no-auth`. `CustomerService` creates or updates the customer (rejecting conflicting subject/email with `CUSTOMER_ALREADY_EXISTS`). On first signup `SessionService.establishSession` (`@Transactional`) calls `AccountService.openAccount` for default `CHECKING` USD `Everyday Checking` with `$0.00` balance, then `NotificationService.queueWelcome` may enqueue a welcome email; returning sign-ins update `lastLoginAt` and return `defaultAccount: null`, `newCustomer: false`.
- **Deposit/withdrawal flow (`POST /api/accounts/{id}/deposits|withdrawals`):** Resolve customer, normalize positive amount, derive/validate `referenceId` (`DEP-`/`WDR-` generated when blank). Existing reference returns `200` with original receipt and `replay: true` when account/amount match, else `409 REFERENCE_CONFLICT`. Attempt audit is written in `REQUIRES_NEW`; account row locked with `findByIdForUpdate` (`PESSIMISTIC_WRITE`), ownership/status checked (withdrawal also funds), balance mutated, and `BankTransaction` + `LedgerEntry` + completion `AuditRecord` persisted. Response is `201` (or `200` replay) `TransactionResponse{receipt, replay, notificationQueued}`.
- **Transfer flow (`POST /api/transfers`):** Requires non-blank `referenceId`, validates destination account number, resolves destination ID, rejects self-transfer, locks both account rows via `findByIdForUpdate` in ascending ID order, verifies ownership/active status/currency match/sufficient funds, debits source and credits target, writes one `TRANSFER` transaction plus `DEBIT`/`CREDIT` ledger entries and completion audit; replay/conflict rules mirror deposits. Notifications send both debit and credit alerts after commit.
- **Endpoints:** `GET /api/health` (public); `POST /api/auth/session`, `GET /api/auth/me`; `GET/POST /api/accounts`, `GET/PATCH /api/accounts/{id}`, `GET /api/accounts/{id}/transactions`, `POST /api/accounts/{id}/deposits`, `POST /api/accounts/{id}/withdrawals`, `POST /api/transfers`, `GET /api/diagnostics/pools`.
- **`GlobalExceptionHandler` ProblemDetail Matrix:** `CUSTOMER_NOT_FOUND`/`ACCOUNT_NOT_FOUND` -> `404`; `ACCOUNT_ACCESS_DENIED` -> `403`; `CUSTOMER_ALREADY_EXISTS`/`REFERENCE_CONFLICT`/`OPTIMISTIC_LOCK_CONFLICT`/`DATA_INTEGRITY_VIOLATION` -> `409`; `ACCOUNT_NOT_ACTIVE`/`INSUFFICIENT_FUNDS`/`CURRENCY_MISMATCH` -> `422`; `INVALID_REQUEST`/`VALIDATION_FAILED` (+`fieldErrors`) -> `400`. Every response includes `errorCode`, `timestamp`, `instance`, and increments `fintech.banking.errors`.
- **Custom Metrics:** `fintech.banking.auth.sessions`, `fintech.banking.auth.session.duration`, `fintech.banking.accounts.opened`, `fintech.banking.account.open.duration`, `fintech.banking.deposits`, `fintech.banking.deposit.duration`, `fintech.banking.withdrawals`, `fintech.banking.withdrawal.duration`, `fintech.banking.transfers`, `fintech.banking.transfer.duration`, `fintech.banking.transfer.amount`, `fintech.banking.emails` (`type`, `outcome`), `fintech.banking.errors` (`error_code`, `status`).
- **Tests:** `BankingTestAuthIntegrationTest` (3), `BankingNoAuthIntegrationTest`, `BankingGoogleAuthIntegrationTest`, `BankingTransactionalIntegrationTest` (4, incl. `REQUIRES_NEW` audit rollback), `BankingLockingConcurrencyTest` (2), `BankingObservabilityIntegrationTest`, `BankingMailNotificationIntegrationTest` (2) — 14 tests covering all three auth profiles, idempotency, locking order, mail dispatch/failure isolation, and observability tags.

---

## 6. Frontend Architecture (`fintech-ui`, `banking-ui`)

- **Stack:** React 19.3, TypeScript (`~7.0.2`), Vite 8, Tailwind CSS v4, shadcn/ui + Radix UI, `oxlint`, Vitest 5 (`jsdom`) in both `fintech-ui` and `banking-ui`.
- **Runtime Configuration (`src/lib/runtimeConfig.ts`):** Reads `window.__APP_CONFIG__` (generated at container startup by [`docker/40-env-config.sh`](../fintech-ui/docker/40-env-config.sh), served with `no-store` by [`nginx.conf`](../fintech-ui/nginx.conf)) before falling back to `import.meta.env`:
  - `fintech-ui` keys: `VITE_EXPENSE_API_BASE_URL`, `VITE_WALLET_API_BASE_URL`, `VITE_GOOGLE_CLIENT_ID`, `VITE_FARO_COLLECTOR_URL`, `VITE_FARO_APP_NAME`, `VITE_FARO_ENV`.
  - `banking-ui` keys: `VITE_BANKING_API_BASE_URL`, `VITE_GOOGLE_CLIENT_ID`, `VITE_FARO_COLLECTOR_URL`, `VITE_FARO_APP_NAME`, `VITE_FARO_ENV` (runtime script at [`banking-ui/docker/40-env-config.sh`](../banking-ui/docker/40-env-config.sh), `nginx.conf` matching `fintech-ui`).
  - `portfolio-ui` keys (build-time `scripts/write-env-config.mjs`, `runtime: static`): `VITE_SITE_URL`, `VITE_DEFAULT_THEME`, `VITE_GITHUB_USERNAME`, `VITE_ENABLE_LIVE_GITHUB`, `VITE_CONTACT_MODE`, `VITE_CONTACT_API_BASE_URL`, `VITE_FARO_COLLECTOR_URL`, `VITE_FARO_APP_NAME`, `VITE_FARO_ENV`, `VITE_FARO_TRACK_GEOLOCATION` (`"true"` in `prd`, `"false"` elsewhere; IP-based City-level geolocation double opt-in via shared Faro collector — see [`portfolio-ui/docs/LLD.md`](../portfolio-ui/docs/LLD.md)).
- **Dev/Preview Proxy (`vite.config.ts`):** `fintech-ui` routes `/expense-api/*` -> `http://127.0.0.1:8081` and `/wallet-api/*` -> `http://127.0.0.1:8082` on dev `5173`/preview `4173`. `banking-ui` routes `/banking-api/*` -> `http://127.0.0.1:8083` on dev `5174`/preview `4174` (perf workflow previews `banking-ui` on `5174`).
- **API & Auth (`src/api/httpClient.ts`, `src/lib/googleAuth.ts`, `src/components/AuthControls.tsx`):**
  - Tokens live in `sessionStorage` (`'fintech_auth_token'` in `fintech-ui`, `'banking_auth_token'` in `banking-ui`). When `VITE_GOOGLE_CLIENT_ID` is populated, Google Identity Services renders Sign-In (`email` + expiration check); when omitted (e.g. `perf` / local `test-auth`), UI shows a manual Bearer token input.
  - `createHttpClient` attaches `Authorization: Bearer <token>`, parses JSON `ProblemDetail` via `ApiError.fromProblemDetail` (rendered cleanly by `ProblemDetailAlert`), and forwards `api_request` / `api_error` measurements to Faro. `main.tsx` registers backend URLs for `traceparent` propagation (`fintech-ui`: expense + wallet; `banking-ui`: banking base URL).
- **Feature Modules:**
  - `fintech-ui/src/features/{expense,wallet}`: expense accounts/expenses CRUD and wallet strategy comparison, transfers, optimistic limit updates, and pool diagnostics.
  - `banking-ui/src/features/banking`: `BankingConsoleView` + `SessionCard`, `AccountsCard`, `AccountOperationsCard` (deposit/withdraw), `TransferCard`, `LedgerCard`, `DiagnosticsCard`, backed by `useBankingConsole` and `src/api/bankingApi.ts` (`establishSession`, `getMe`, `getHealth`, `getPoolDiagnostics`, accounts CRUD/nickname, ledger, deposits, withdrawals, transfers).
- **Bundle Gzip Budgets (`scripts/check-bundle-budget.mjs`, `npm run perf:budget`):**
  - Max single `.js`: `220 kB` (`UI_MAX_JS_GZIP_KB`)
  - Max single `.css`: `20 kB` (`UI_MAX_CSS_GZIP_KB`)
  - Max total `dist/assets/`: `320 kB` (`UI_MAX_TOTAL_GZIP_KB`)
  - `banking-ui` measured at ~189.6 kB JS / 9.5 kB CSS / 273.7 kB total gzip.
- **Tests (`vitest.config.ts`):** Includes `tests/**/*.test.{ts,tsx}`, runs setup cleanup in `tests/setup.ts` (`sessionStorage`, `__APP_CONFIG__`, `ResizeObserver` stub), and centralizes payload factories in `tests/fixtures.ts`. `banking-ui` has 6 test files/15 tests covering API routes, runtime config, formatting, `ProblemDetailAlert`, and end-to-end `App` auth/account/deposit/transfer/ledger flows.

---

## 7. Containerization, Observability & Performance Testing

### 7.1 Docker Multi-Stage Build Contract
- Every Dockerfile builds with **repo root (`.`)** as build context so Maven can resolve `pom.xml` and `common/*`.
- **Critical Maven Reactor Coupling:** Because every backend Dockerfile ([`01`](../01-junior-expense-tracker/Dockerfile), [`02`](../02-mid-sde2-fintech-wallet/Dockerfile), [`03`](../03-fintech-banking-core/Dockerfile)) copies root `pom.xml` plus every module's `pom.xml` and runs `mvn -B -pl <service> -am package -DskipTests`, Maven validates that **every `<module>` directory's `pom.xml` listed in root `pom.xml` exists inside the container image build context**. Adding a new `<module>` to root `pom.xml` requires adding `COPY <new-module>/pom.xml <new-module>/pom.xml` to all backend Dockerfiles as well. `03-fintech-banking-core/Dockerfile` also copies all three `common/*/src` trees (including `mail-library`).

### 7.2 Local & Remote Observability
- **Local stack ([`observability/docker-compose.yml`](../observability/docker-compose.yml)):** `prom/prometheus:v3.2.1` + `grafana/grafana:11.6.0` using `network_mode: host`, anonymous Admin enabled, scraping `:9090`, `:8081/actuator/prometheus`, `:8082/actuator/prometheus`, and `:8083/actuator/prometheus` every `5s`.
- **Provisioned Dashboards (`observability/grafana/dashboards/`):**
  - `platform-jvm.json` (`Platform — JVM Internals`)
  - `platform-apm.json` (`Platform — APM (HTTP, JPA & Security)`)
  - `platform-infrastructure.json` (`Platform — Process, OS & Pool Infrastructure`)
  - `fintech-business.json` (`Fintech — Business Metrics (Wallet & Expenses)`)
  - All dashboards use a portable `$datasource` selector, single-select `$environment`, and `$application`.

### 7.3 Performance Suite (`perf-tests/`)
- **`common/config.js`:** `SERVICE_REGISTRY` maps service folders to `healthPath` and `local`/`perf` URLs (entries: `01-junior-expense-tracker`, `02-mid-sde2-fintech-wallet`, `03-fintech-banking-core`, `fintech-ui`, `banking-ui`, `portfolio-ui`). `PROFILES` defines `smoke` (`2 VUs`, `15s`), `load` (`15 req/s`, `45s`, `30 maxVUs`), and `stress` (`ramping-arrival-rate` up to `75 req/s`, `60 maxVUs`). When `env === 'perf'`, `capForRemoteFreeTier` throttles `load` (`rate <= 8`) and `stress` (`startRate <= 5`, `stages <= 12`, `maxVUs <= 15`), and raises `setupTimeout` to `210s`.
- **`common/http.js`:** `waitForHealthy` polls up to `180s` (`95s` per request fallback); `requestJson` enforces `http.expectedStatuses(...)` so intentional `409` contention does not count against HTTP failure rate.
- **`common/thresholds.js`:** Scopes `http_req_failed{scenario:default}`, `http_req_duration{scenario:default}`, and `checks{scenario:default}` away from `setup()`/`teardown()`.
- **Service scripts (`services/*.js`):** `01` CRUD; `02` transfer concurrency + query/lock strategy; `03-fintech-banking-core` seeds two accounts via session/open/deposit setup, then alternates 1-cent ping-pong transfers with unique references, account/ledger reads, and pool diagnostics; `fintech-ui`, `banking-ui`, and `portfolio-ui` verify index HTML + `/env-config.js` (`no-store` on perf), with `portfolio-ui` also checking JSON-LD SEO markup. `perf-test.yml` runs `npm run perf:budget` for each selected UI folder.
- **`run.sh` & `common/perf_helper.py`:** Pre-warms health endpoints via `curl` (`180s`/`95s` on `perf`, `45s`/`5s` on `local`), captures logs + `--summary-export` (`p99` included via `--summary-trend-stats`), and generates `perf-tests/reports/index.html`, `$GITHUB_STEP_SUMMARY` tables, and `::error::` annotations.

---

## 8. CI/CD Workflows & Blueprint Contracts

`render/values/<env>/<service>.yaml` is the GitOps source of truth (public env vars in `publicEnvVars`, secret declarations in `secretEnvVars`, default `autoDeployTrigger: "off"` replacing deprecated `autoDeploy: false` so Blueprint syncs never trigger premature deploys), with `render/blueprint.template.yaml` for `runtime: image` services, `render/blueprint.static.template.yaml` for `runtime: static` CDN sites (such as `portfolio-ui`), `render/helpers.py` containing shared validation/rendering helpers, and `render/values.template.yaml` as the annotated sample for new services. `python3 render/render.py` deterministically generates one-service-per-Blueprint files under `render/generated-blueprints/<env>/<service>.yaml`, and `python3 render/render.py check` enforces zero drift plus explicit `SYNC_SECRET_*` mappings in `render-deploy.yml` (developers can run `git config core.hooksPath .githooks` once to enable [`.githooks/pre-commit`](../.githooks/pre-commit) for automatic regeneration/staging on commit). See [`render/README.md`](../render/README.md). Cross-service Render `fromService` references are not used because Blueprints contain one service each; UI API URLs are explicit public values.

| Workflow | Trigger | Discovery / Contract |
| :--- | :--- | :--- |
| [`pr-checks.yml`](../.github/workflows/pr-checks.yml) | PR -> `main` | Parses root `pom.xml` `<modules>` & reverse dependencies (BFS) + `**/package.json`; runs `maven-ci.yml` / `node-ci.yml`, validates `render/values` + generated per-service Blueprints/secret mappings via `python3 render/render.py check`, and reports required gatekeeper `PR Checks`. |
| [`maven-ci.yml`](../.github/workflows/maven-ci.yml) | `workflow_call` / dispatch | Temurin Java 21 + Maven cache; runs `mvn -B -pl <service> -am clean test` for root reactor modules. |
| [`node-ci.yml`](../.github/workflows/node-ci.yml) | `workflow_call` / dispatch | Node 22 + npm cache; runs `npm ci` + existing `lint`, `test`, `build` scripts. |
| [`docker-ghcr.yml`](../.github/workflows/docker-ghcr.yml) | `workflow_call` / dispatch | Builds `<service>/Dockerfile` (context `.`) and pushes `ghcr.io/<owner>/<repo>/<basename(service)>:<sha>` and `:<tag>`. |
| [`render-deploy.yml`](../.github/workflows/render-deploy.yml) | `workflow_call` / dispatch | Uses `render/deploy.py` subcommands as separate steps: resolves a single-service Blueprint at `render/generated-blueprints/<env>/<service>.yaml` (or by matching Render service name), finds the service ID in Render API v1, merges public `value:` env vars + non-empty mapped `SYNC_SECRET_*` secrets (`GRAFANA_OTLP_ENDPOINT`, `GRAFANA_OTLP_AUTH_HEADER`, `VITE_FARO_COLLECTOR_URL`, `PERF_BEARER_TOKEN`, `SPRING_MAIL_USERNAME`, `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`), and triggers `POST /services/{id}/deploys` unless `deploy=false` (manual env-secret sync mode). |
| [`main.yml`](../.github/workflows/main.yml) | `workflow_dispatch` | Supports `service=all` or comma-separated folder names (e.g. `03-fintech-banking-core,banking-ui`) for one environment; validates Blueprints, coordinates `discover` (from `render/values/<env>/`) -> `maven-ci` / `node-ci` -> `docker-ghcr` (`:<env>`) -> parallel `render-deploy` per selected service (`deploy` / `sync-env`). Skips CI & image builds when promoting/rolling back an existing `image-tag`, or when running sync-only (`sync-env=true`, `push-images=false`, `deploy=false`). |
| [`perf-test.yml`](../.github/workflows/perf-test.yml) | `workflow_call` / dispatch | Discovers `perf-tests/services/*.js` and selected UI folders (`package.json`); `local` builds JARs + previews selected Vite UIs (`fintech-ui:5173`, `banking-ui:5174`, `portfolio-ui:5175`) and runs `k6`; `perf` looks up Render external URLs via `RENDER_API_KEY` + per-service `render/generated-blueprints/perf/<service>.yaml`. |
