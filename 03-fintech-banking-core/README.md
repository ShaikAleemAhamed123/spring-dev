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
common:
  mail:
    subject-prefix: ${MAIL_SUBJECT_PREFIX:[Fintech Banking] }
    gmail:
      client-id: ${GMAIL_CLIENT_ID:}
      client-secret: ${GMAIL_CLIENT_SECRET:}
      refresh-token: ${GMAIL_REFRESH_TOKEN:}
      sender: ${SPRING_MAIL_USERNAME:}   # sending Gmail address (env name retained)
      sender-name: ${GMAIL_SENDER_NAME:Fintech Banking}
```

Notification mail is delivered over HTTPS via the Gmail API
(`POST https://gmail.googleapis.com/gmail/v1/users/me/messages/send` on port
`443`), which works on Render Free where outbound SMTP ports `25`/`465`/`587`
are blocked. All three Gmail OAuth credentials plus the sender address must be
present for the auto-configured `GmailApiMailService` to register. The refresh
token is scoped to `https://www.googleapis.com/auth/gmail.send` and is
exchanged for cached short-lived access tokens.

### Gmail OAuth projects: Sign-In vs sender

Two Google Cloud projects/OAuth clients are intentionally separate:

1. **Sign-In (`spring-dev`):** public Web client ID in `GOOGLE_CLIENT_ID` /
   `VITE_GOOGLE_CLIENT_ID`; used only for Google Identity Services sign-in and
   backend ID-token audience validation.
2. **Gmail sender (Personal mode):** created while signed into the sending Gmail
   account; supplies `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`,
   `GMAIL_REFRESH_TOKEN`, and the sender Gmail address. Personal mode has no
   domain, verification, or 7-day test-token expiry, but only that Google
   account can authorize it.

Keeping them separate prevents changing the Gmail-send consent screen from
affecting the public sign-in client. See
[`render/README.md`](../render/README.md#gmail-api-mail-delivery-personal-mode-sender-project)
for the full setup and Render secret-sync checklist.

Other settings: `PORT` (`8083`), `CORS_ALLOWED_ORIGINS`, `BANKING_DEMO_EMAIL`,
`BANKING_DEMO_SUB`, `BANKING_DEMO_NAME`, optional `GMAIL_SENDER_NAME`. On Render
`dev`/`uat`/`prd`, `SPRING_MAIL_USERNAME`, `GMAIL_CLIENT_ID`,
`GMAIL_CLIENT_SECRET`, and `GMAIL_REFRESH_TOKEN` are optional `sync: false` env
vars mapped from GitHub Secrets in `render-deploy.yml`; when credentials are
absent the service boots without a `MailService` bean and reports
`notificationQueued: false`.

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
