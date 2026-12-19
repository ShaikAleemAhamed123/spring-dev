# Fintech Banking Core (`03-fintech-banking-core`)

Real-world-style retail banking backend (port `8083`) built on the platform starters
(`common/authentication-library`, `common/observability-library`, `common/mail-library`)
using `02-mid-sde2-fintech-wallet` as the JPA/error/transaction template.

## Capabilities

- **Google signup / signin exchange:** `POST /api/auth/session` resolves the caller by immutable
  Google subject and email. A first-time customer is provisioned atomically with a default
  `CHECKING` USD account (`Everyday Checking`, `FNB` + 10 digits, `$0.00` balance) and a queued
  welcome email; returning customers record `lastLoginAt` without opening a new account.
- **Bank accounts & balances:** Open `CHECKING` or `SAVINGS` accounts in any 3-letter ISO currency,
  list/get accounts, update nicknames, and view the double-entry ledger per account.
- **Idempotent money movement:** Deposits, withdrawals, and transfers require/accept a
  `referenceId`. Replaying the same reference returns `HTTP 200` with the original receipt and
  `replay: true`; reusing a reference with different parameters returns `409 REFERENCE_CONFLICT`.
- **Concurrency & audit:** Deposits/withdrawals lock the account row with `PESSIMISTIC_WRITE`;
  transfers lock source and destination accounts in ascending ID order (deadlock-free). Attempt
  audits are written through a cross-bean `REQUIRES_NEW` `AuditLogService` so failed attempts
  survive rollback. Every transaction writes `AUDIT_RECORD`, `BANK_TRANSACTION`, and
  `LEDGER_ENTRY` (`DEBIT`/`CREDIT`) rows.
- **Async email notifications:** Welcome, account-opened, deposit, withdrawal, and transfer
  debit/credit alerts are dispatched after commit on the bounded `notificationExecutor`
  (`core=4`, `max=8`, `queue=50`, `banking-async-`, `CallerRunsPolicy`). Mail is only queued when
  a `MailService` bean is available; delivery failures are logged/metered and never fail the API call.

## Auth & Environment Profiles

Exactly one auth profile is required (never set in `application.yml`); combine it with an optional
environment profile through `SPRING_PROFILES_ACTIVE`:

| Profile combination | Behavior |
| :--- | :--- |
| `local,no-auth` | All endpoints open; deterministic demo principal from `banking.demo-*`. |
| `local,test-auth` / `perf,test-auth` | Shared bearer token (`PERF_BEARER_TOKEN`, default `test-perf-token`) for fixed principal `PERF_PRINCIPAL` (default `perf-banker@fintech.local`), role `BANKING_USER`. |
| `dev,auth` / `uat,auth` / `prd,auth` | Google OIDC/JWT validation (`GOOGLE_CLIENT_ID`, verified email required), role `BANKING_USER`. |

```yaml
spring:
  mail:
    host: ${SPRING_MAIL_HOST:}         # optional SMTP fallback (blocked on Render Free)
    port: ${SPRING_MAIL_PORT:587}
    username: ${SPRING_MAIL_USERNAME:} # sender (From) address; verified Brevo sender for API mail
    password: ${SPRING_MAIL_PASSWORD:}
common:
  mail:
    subject-prefix: ${MAIL_SUBJECT_PREFIX:[Fintech Banking] }
    brevo:
      api-key: ${BREVO_API_KEY:}       # non-blank selects Brevo HTTPS API
      sender-name: ${BREVO_SENDER_NAME:Fintech Banking}
```

Setting `BREVO_API_KEY` selects the Brevo HTTPS transactional API (`POST https://api.brevo.com/v3/smtp/email` on port `443`), which works on Render Free where outbound SMTP ports `25`/`465`/`587` are blocked. `SPRING_MAIL_USERNAME` must be a sender email verified in Brevo. When `BREVO_API_KEY` is blank, SMTP remains available as a fallback if `SPRING_MAIL_HOST` is set.

### Email deliverability / custom sender domain

Brevo HTTPS delivery is working, but sender reputation/authentication still controls inbox placement. Observed in `prd` on 2026-12-19: a welcome email from a verified Gmail sender was accepted by Brevo (`fintech_banking_emails_total{outcome="sent",type="welcome"}`) and landed in Gmail **spam**. Gmail, Yahoo, and Microsoft require aligned DKIM + DMARC; a consumer-domain sender such as `@gmail.com` cannot satisfy those checks because its DNS/DKIM keys are not under our control.

For production deliverability later, no code changes are needed — only Brevo/DNS/GitHub Secret updates:

1. In Brevo -> **Senders, Domains & Dedicated IPs -> Domains**, add an owned sending domain.
2. Add Brevo's DNS records at the registrar (domain verification, DKIM, DMARC `_dmarc` TXT, plus SPF if Brevo requires it) and wait for verification/authentication.
3. Use a verified sender on that domain for `SPRING_MAIL_USERNAME`, update the GitHub Secret, sync to Render via `render-deploy.yml`, and redeploy.
4. Also note `BREVO_API_KEY` must be a Brevo **API** key (`xkeysib-...`), not an SMTP key (`xsmtpsib-...`), which returns HTTP `401` from the HTTPS API.

See [`render/README.md`](../render/README.md#email-deliverability-follow-up-custom-sender-domain) for the full checklist and observability verification steps.

Other settings: `PORT` (`8083`), `CORS_ALLOWED_ORIGINS`, `BANKING_DEMO_EMAIL`,
`BANKING_DEMO_SUB`, `BANKING_DEMO_NAME`, optional `BREVO_SENDER_NAME`. On Render `dev`/`uat`/`prd`,
`SPRING_MAIL_USERNAME` (sender) and `BREVO_API_KEY` are optional `sync: false` env vars mapped from
GitHub Secrets in `render-deploy.yml`; when neither Brevo nor SMTP is configured, the service boots
without a `MailService` bean and reports `notificationQueued: false`.

## API

| Method & Path | Auth | Description |
| :--- | :--- | :--- |
| `GET /api/health` | Public | Health probe (`{"status":"UP","service":"fintech-banking-core"}`). |
| `POST /api/auth/session` | Required | Idempotent Google signup/signin; optional body `{"fullName":"..."}`. Returns customer, `defaultAccount` (new signup only), `newCustomer`, `welcomeEmailQueued`. |
| `GET /api/auth/me` | Required | Current customer profile. |
| `GET /api/accounts` | Required | Accounts owned by the caller, ordered by ID. |
| `POST /api/accounts` | Required | Open account (`type`, `currency`, `initialDeposit`, optional `nickname`) -> `201` `AccountOpenResponse`. |
| `GET /api/accounts/{id}` | Required | Account details/balance. |
| `PATCH /api/accounts/{id}` | Required | Update nickname. |
| `GET /api/accounts/{id}/transactions` | Required | Double-entry ledger entries for the account. |
| `POST /api/accounts/{id}/deposits` | Required | Deposit (`amount`, optional `referenceId`/`description`) -> `201`/replay `200`. |
| `POST /api/accounts/{id}/withdrawals` | Required | Withdraw (`amount`, optional `referenceId`/`description`) -> `201`/replay `200`. |
| `POST /api/transfers` | Required | Transfer (`fromAccountId`, `toAccountNumber`, `amount`, required `referenceId`, optional `description`) -> `201`/replay `200`. |
| `GET /api/diagnostics/pools` | Required | Live Tomcat worker, HikariCP, and async notification pool stats. |

Mutations return `TransactionResponse`: `receipt`, `replay`, and `notificationQueued`.

### Domain Errors (`ProblemDetail`)

`GlobalExceptionHandler` returns RFC 9457 `application/problem+json` with `errorCode`,
`timestamp`, and (for validation failures) `fieldErrors`:

| Error code | HTTP | Cause |
| :--- | :--- | :--- |
| `CUSTOMER_NOT_FOUND` / `CUSTOMER_ALREADY_EXISTS` | `404` / `409` | Session/profile conflicts. |
| `ACCOUNT_NOT_FOUND` / `ACCOUNT_ACCESS_DENIED` / `ACCOUNT_NOT_ACTIVE` | `404` / `403` / `422` | Ownership and status checks. |
| `INSUFFICIENT_FUNDS` / `CURRENCY_MISMATCH` | `422` | Withdrawal/transfer balance or currency rules. |
| `REFERENCE_CONFLICT` / `DATA_INTEGRITY_VIOLATION` | `409` | Idempotency key reuse or concurrent unique insert. |
| `OPTIMISTIC_LOCK_CONFLICT` | `409` | `@Version` optimistic locking conflict. |
| `INVALID_REQUEST` / `VALIDATION_FAILED` | `400` | Malformed payload/domain argument or bean validation. |

### Metrics (`MetricsRecorder`)

Counters/timers include `fintech.banking.auth.sessions`, `fintech.banking.auth.session.duration`,
`fintech.banking.accounts.opened`, `fintech.banking.account.open.duration`,
`fintech.banking.deposits`, `fintech.banking.deposit.duration`,
`fintech.banking.withdrawals`, `fintech.banking.withdrawal.duration`,
`fintech.banking.transfers`, `fintech.banking.transfer.duration`,
`fintech.banking.transfer.amount`, `fintech.banking.emails`, and `fintech.banking.errors`,
tagged with `outcome` (and `type`/`error_code` where relevant) plus the shared `application` and
`environment` tags.

## Build, Test & Run

```bash
# Module tests (plus shared starters)
mvn -B -pl 03-fintech-banking-core -am test

# Run locally after installing shared libraries once
mvn -B install -DskipTests
mvn -pl 03-fintech-banking-core spring-boot:run -Dspring-boot.run.profiles=local,no-auth
mvn -pl 03-fintech-banking-core spring-boot:run -Dspring-boot.run.profiles=local,test-auth
```

Integration tests cover all three auth modes, idempotent signup/deposit/withdraw/transfer flows,
`REQUIRES_NEW` audit rollback survival, concurrency/lock ordering, mail notifications, and
observability tags. Docker builds use the repo root as context (`03-fintech-banking-core/Dockerfile`).
