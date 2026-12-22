# Render GitOps Configuration

This directory is the GitOps source of truth for Render deployments. Each Render
service has its own Blueprint per environment (one service per Blueprint).

```text
render/
  values/<env>/<service-folder>.yaml                 # source of truth (edit these)
  generated-blueprints/<env>/<service-folder>.yaml   # generated Blueprints (do not edit; register on Render)
  blueprint.template.yaml                            # Blueprint template for runtime: image services
  blueprint.static.template.yaml                     # Blueprint template for runtime: static CDN sites
  values.template.yaml                               # annotated sample values file for new services
  helpers.py                                         # reusable validation/defaults/template helpers
  render.py                                          # deterministic generator + validator CLI
  deploy.py                                          # Render API operations used by render-deploy.yml
```

Supported environments: `dev`, `perf`, `uat`, `prd`. Service filenames match
their repository folders and image basenames (for `runtime: image`) or `rootDir`
(for `runtime: static`): `01-junior-expense-tracker`,
`02-mid-sde2-fintech-wallet`, `03-fintech-banking-core`, `fintech-ui`,
`banking-ui`, `portfolio-ui`.

## Values contract

Each `render/values/<env>/<service-folder>.yaml` contains:

```yaml
name: fintech-banking-core-dev          # Render service name
runtime: image
plan: free
image: ghcr.io/shaikaleemahamed123/spring-dev/03-fintech-banking-core:dev
healthCheckPath: /api/health
publicEnvVars:                          # rendered as literal `value:` env vars
  SPRING_PROFILES_ACTIVE: dev,auth
  CORS_ALLOWED_ORIGINS: https://*.onrender.com
secretEnvVars:                          # rendered as `sync: false`; values live in GitHub Secrets
  - GRAFANA_OTLP_ENDPOINT
  - GRAFANA_OTLP_AUTH_HEADER
```

- **All public env vars belong in `publicEnvVars`.** Do not hand-edit generated
  files under `render/generated-blueprints/`.
- **Secrets belong in GitHub Secrets** (repository or GitHub Environment scope)
  and are declared in `secretEnvVars`. They render as `sync: false`; Render
  Blueprint sync never receives secret values.
- **Cross-service URLs are literal public values.** `fromService` only works
  inside one Render Blueprint, and these Blueprints contain one service each, so
  UI service values set explicit URLs such as
  `https://fintech-banking-core-dev.onrender.com`. Keep Render service names
  stable because the service URL follows the name.
- **Service auto-deploy defaults to `autoDeployTrigger: "off"`** (replacing
  Render's deprecated `autoDeploy: false`) in both `image` and `static`
  templates so Blueprint syncs never trigger premature deploys before
  `main.yml` builds images and runs `sync-env`. Quote `"off"` in YAML values
  so PyYAML 1.1 does not coerce bare `off` to boolean `false`. Note that
  **Blueprint Auto-Sync** is a separate UI-only toggle in Render's Dashboard.
- Every `secretEnvVars` key must have an explicit `SYNC_SECRET_<KEY>: ${{ secrets.<KEY> }}`
  mapping in [`.github/workflows/render-deploy.yml`](../.github/workflows/render-deploy.yml).
  `render.py check` fails if a key is declared without a mapping.

## Blueprint template and helpers

- [`blueprint.template.yaml`](./blueprint.template.yaml) is the single Render
  Blueprint shape for all environments and services. Placeholders such as
  `{{name}}`, `{{image}}`, and `{{envVarsBlock}}` are filled from each values
  file by `render.py`; `{{envVarsBlock}}` is built from `publicEnvVars` +
  `secretEnvVars` by the helpers.
- [`helpers.py`](./helpers.py) is the Python equivalent of Helm's `_helpers.tpl`:
  it centralizes schema validation, defaults (`runtime: image`, `plan: free`),
  env-var rendering, and template placeholder substitution. Extend helpers here
  rather than duplicating rendering logic elsewhere.
- [`values.template.yaml`](./values.template.yaml) is an annotated starter for
  new services. Copy it to each `render/values/<env>/<service-folder>.yaml`,
  replace the example values, and run `python3 render/render.py`.

## Working with values

Prerequisites: Python 3 and PyYAML (`python3 -m pip install -r requirements.txt`).
All Render automation scripts (generator, validator, deployer, and CI discovery
helpers) are Python.

```bash
# Regenerate render/generated-blueprints/** after editing values
python3 render/render.py

# Validate values, blueprint drift, and secret mappings (used by PR Checks + main.yml)
python3 render/render.py check

# Optional one-time setup: auto-regenerate & stage blueprints on commit
git config core.hooksPath .githooks
```

[`.githooks/pre-commit`](../.githooks/pre-commit) runs `python3 render/render.py`,
stages `render/generated-blueprints/`, and runs `python3 render/render.py check`
whenever changes under `render/values/`, `render/blueprint*.template.yaml`,
`render/helpers.py`, or `render/render.py` are staged. It aborts if unstaged or
untracked Render source files would skew generation, and validates drift if
`render/generated-blueprints/` is staged alone (blocking accidental hand-edits).

PR Checks runs `python3 render/render.py check`; the Monorepo Pipeline also runs it
before discovering services.

## CI/CD and manual Render operations

### Day-to-day `Monorepo Pipeline` (`main.yml`) cheat sheet

| Action | `push-images` | `deploy` | `sync-env` | `image-tag` |
| :--- | :--- | :--- | :--- | :--- |
| **Normal release** | `true` | `true` | `false` *(deploy always syncs first)* | `""` |
| **Sync env/secrets only** *(skips CI & image builds)* | `false` | `false` | `true` | `""` |
| **SHA rollback / promote** *(skips CI & image builds)* | `false` | `true` | `false` *(deploy always syncs first)* | `<full-40-char-sha>` |
| **Build images only** *(skips Render)* | `true` | `false` | `false` | `""` |

- **Deploy one or more services in one environment:**
  Run **Monorepo Pipeline** (`.github/workflows/main.yml`) with
  `environment=<env>` and `service=all` or a comma-separated folder list, e.g.
  `03-fintech-banking-core,banking-ui`. The workflow runs Maven/Node CI for the
  selected services, pushes GHCR images (automatically skipped for
  `runtime: static` sites), and invokes `render-deploy.yml` for each selected
  service in parallel (backends and UIs can be deployed together in one
  dispatch).
- **Sync public env vars + secrets manually without deploying:**
  Run either **Monorepo Pipeline** (`.github/workflows/main.yml`) with
  `push-images=false`, `deploy=false`, `sync-env=true` (skips CI & image
  builds) or **Render Deploy** (`.github/workflows/render-deploy.yml`) with
  `environment=<env>`, `service=<folder or Render service name>`, and
  `deploy=false`. It reads the matching
  `render/generated-blueprints/<env>/<service>.yaml`, merges public `value:` env vars and
  non-empty mapped GitHub Secrets onto the Render service, and skips the deploy
  trigger. Use this after rotating a GitHub Environment secret; GitHub does not
  trigger workflows when a secret changes.
- **Normal deployments:** `render-deploy.yml` also merges public values and
  secrets before triggering the Render deploy, so value/secret changes in Git
  propagate with the pipeline. Its steps call `render/deploy.py` subcommands
  (`resolve-target`, `resolve-service-id`, `sync-env`, `trigger-deploy`) so the
  workflow remains orchestration-only. **Structural changes** (`routes`,
  `headers`, `healthCheckPath`, `plan`, `buildCommand`, `staticPublishPath`,
  `autoDeployTrigger`, service name/image repo) require a **Manual Sync** on
  Render for the affected `render/generated-blueprints/<env>/<service>.yaml`
  because Render REST API v1 has no endpoint to trigger a Blueprint sync. If
  the same PR adds a new secret, run `main.yml` (`push-images=false`,
  `deploy=false`, `sync-env=true`) first -> click **Manual Sync** in Render ->
  then run `main.yml` (`deploy=true`).
- **Missing/empty secrets** are skipped with an explicit `::warning::`
  (reporting whether Render still holds an existing value or neither side is
  set); they never overwrite an existing Render value with an empty string.
  Optional banking mail secrets (`GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`,
  `GMAIL_REFRESH_TOKEN`, and sender `SPRING_MAIL_USERNAME`) and observability
  secrets can be omitted per environment.

## First-time environment launch runbook

Use this order the first time an environment (for example `dev`, `perf`, `uat`,
or `prd`) is set up or when migrating from the removed monolithic
`render-<env>.yaml` Blueprints. Nothing in GitHub Actions syncs Blueprints;
Render syncs them from the committed files in the linked Git branch.

### 1. Configure GitHub prerequisites

Add secrets in GitHub **Settings -> Secrets and variables -> Actions**, in the
matching GitHub Environment (`dev`, `perf`, `uat`, `prd`) or at repository scope:

- Required for CD: `RENDER_API_KEY` (used by `render-deploy.yml` and
  `resolve_render_perf_urls.py`).
- Optional observability: `GRAFANA_OTLP_ENDPOINT`,
  `GRAFANA_OTLP_AUTH_HEADER`, `VITE_FARO_COLLECTOR_URL` (single repo-level
  Faro collector shared across `fintech-ui`, `banking-ui`, and `portfolio-ui`
  — add each deployed UI origin, such as
  `https://portfolio-ui-j3y5.onrender.com`, to **Allowed origins** in that
  shared Grafana Cloud Frontend app; `portfolio-ui` `prd` enables City-level
  IP geolocation via public env var `VITE_FARO_TRACK_GEOLOCATION: "true"`
  plus **Settings → Geolocation → Level 3: City** in Grafana Cloud).
- `03-fintech-banking-core` email in `dev` / `uat` / `prd`: `GMAIL_CLIENT_ID`,
  `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, and `SPRING_MAIL_USERNAME`
  (the sending Gmail address). Render Free blocks outbound SMTP ports `25`,
  `465`, and `587`, so the service sends through the Gmail API over HTTPS port
  `443` using a Personal-mode Google OAuth client. See
  [Gmail API mail delivery](#gmail-api-mail-delivery-personal-mode-sender-project).
- Optional `perf` remote k6 authentication: `PERF_BEARER_TOKEN` (also synced to
  Render `perf` backends; if omitted on both sides they use the
  `test-perf-token` default).

No GitHub secret is needed for GHCR push (`docker-ghcr.yml` uses `GITHUB_TOKEN`)
or for Blueprint sync itself. Keep GHCR packages **Public** so Render can pull
them without registry credentials. For Google Sign-In in `dev` / `uat` / `prd`,
add each UI `.onrender.com` origin under **Authorized JavaScript origins** in
Google Cloud Console.

### 2. Validate and commit the GitOps values

1. Edit `render/values/<env>/<service-folder>.yaml` (never edit files under
   `render/generated-blueprints/`).
2. Run `python3 render/render.py` and commit both the values change and regenerated
   Blueprints.
3. Run `python3 render/render.py check` (also enforced by PR Checks and `main.yml`)
   and merge/push so Render can read the commit from the branch linked to its
   Blueprint.

### 3. Build and push initial GHCR images (Docker services only)

Skip this step for `runtime: static` sites (e.g. `portfolio-ui`); `main.yml`
automatically skips `docker-ghcr` for them even when `push-images: true`.

Run **Monorepo Pipeline** (`.github/workflows/main.yml`) with:

| Input | Value |
| :--- | :--- |
| `environment` | target environment (`dev`, `perf`, `uat`, `prd`) |
| `service` | comma-separated folders, e.g. `03-fintech-banking-core,banking-ui`, or `all` |
| `push-images` | `true` |
| `deploy` | `false` (Blueprints/services may not exist yet) |
| `image-tag` | empty |

This pushes both tags for each selected service:

- `:<environment>` — mutable tag, e.g. `:dev`, `:perf`, `:uat`, `:prd`
  (overwritten by every later build for that environment).
- `:<full-git-sha>` — immutable tag for the exact commit, e.g.
  `:90310f0d2105109b23e80867e9c390a210a94ced`.

The values files refer to the matching `<environment>` tag; set the new GHCR
packages to **Public** before Render syncs or deploys.

### 4. Register and sync one Blueprint per service on Render

In Render, clear/retire old monolithic Blueprints so each Render service is
owned by exactly one Blueprint, then create/sync one **Blueprint** instance per
`(environment, service)` using the concrete committed path:

```text
render/generated-blueprints/<env>/<service-folder>.yaml
```

For example:

- `render/generated-blueprints/dev/03-fintech-banking-core.yaml`
- `render/generated-blueprints/dev/banking-ui.yaml`
- `render/generated-blueprints/prd/03-fintech-banking-core.yaml`

Point each Blueprint at the branch containing the committed files (merge to
`main` first if Render is linked to `main`). Syncing creates/updates the Render
service using the name, plan, image URL, health check, `autoDeployTrigger: "off"`,
and public values from the Blueprint. After registering, set **Blueprint
Auto-Sync: No** in Render's Dashboard Settings on `prd` (Dashboard-only toggle;
no YAML key exists) so only `main.yml` drives releases and **Manual Sync** is
used intentionally for structural changes. Verify Render did not create a
suffixed duplicate service when adopting an existing service name. `sync: false`
secrets are not populated by Blueprint sync; step 5 handles them.

### 5. Sync public env vars and secrets without deploying

Either run **Monorepo Pipeline** (`.github/workflows/main.yml`) with
`push-images=false`, `deploy=false`, `sync-env=true` (skips CI & image builds),
or run **Render Deploy** (`.github/workflows/render-deploy.yml`) once per
service that needs env-var/secret sync, with:

| Input | Value |
| :--- | :--- |
| `environment` | target environment |
| `service` | service folder or Render service name |
| `blueprint` | empty (uses `render/generated-blueprints/<env>/<service>.yaml`) |
| `image-tag` | empty |
| `secret-keys` | empty (all declared `secretEnvVars` are included) |
| `deploy` | `false` |

It merges the Blueprint's `publicEnvVars` and non-empty mapped `SYNC_SECRET_*`
GitHub Secrets onto the Render service's runtime env vars, then skips the deploy
trigger. Empty/missing secrets are skipped and never overwrite existing values;
an unmapped declared secret logs a warning. Re-run this whenever a GitHub Secret
changes because GitHub does not trigger workflows on secret updates. For the
banking services run it for `03-fintech-banking-core` to sync Gmail/OTLP secrets
and for `banking-ui` (and `portfolio-ui` / `fintech-ui`) to sync the shared
`VITE_FARO_COLLECTOR_URL`.

### 6. Deploy

Run **Monorepo Pipeline** with:

| Input | Value |
| :--- | :--- |
| `environment` | target environment |
| `service` | comma-separated folders, e.g. `03-fintech-banking-core,banking-ui`, or `all` |
| `push-images` | `false` to reuse step 3 images (or `true` to rebuild latest commit) |
| `deploy` | `true` |
| `image-tag` | full 40-character commit SHA from step 3 to pin it, or empty to deploy the blueprint `:<environment>` tag |

If you run with `push-images: true`, `deploy: true`, and an empty `image-tag`,
`main.yml` builds both tags and automatically passes the full `github.sha` to
`render-deploy.yml`, pinning the deployment to that commit. `render-deploy.yml`
syncs public env vars and secrets again before triggering Render deploys in
parallel for all selected services. Short SHAs are not image tags; only use a
tag value that was actually pushed.

### 7. Verify

- Check health endpoints for the services you deployed, for example:
  - `https://fintech-banking-core-dev.onrender.com/api/health`
  - `https://fintech-banking-core-uat.onrender.com/api/health`
  - `https://fintech-banking-core.onrender.com/api/health`
  - `https://fintech-banking-core-perf.onrender.com/api/health`
  - UI services answer on `/` at their matching `fintech-*-ui-<env>.onrender.com`
    name (`fintech-banking-ui-<env>.onrender.com`,
    `fintech-console-ui-<env>.onrender.com`; `prd` drops the `-prd` suffix).
- Confirm Render service env vars include the expected public values and
  non-empty secrets.
- For `03-fintech-banking-core`, exercise a real Google sign-In/transfer (it has
  no demo seeder) and confirm a test notification email is sent without delivery
  errors in Render logs (or check `fintech_banking_emails_total{outcome="sent"}`;
  Render Free blocks SMTP, so use the Gmail API HTTPS path).
- For remote perf testing, run **Performance Tests (k6)** with
  `environment=perf`; it uses the `perf` GitHub Environment `RENDER_API_KEY`
  and `PERF_BEARER_TOKEN` to resolve URLs and authenticate against
  `perf,test-auth` backends.

### Gmail API mail delivery (Personal mode sender project)

Render Free blocks outbound SMTP ports `25`, `465`, and `587`. Banking
notifications therefore use the Gmail API over HTTPS port `443`:

- `03-fintech-banking-core` auto-configures `GmailApiMailService` only when
  `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, and `GMAIL_REFRESH_TOKEN` are all
  present.
- The service exchanges the stored refresh token at
  `https://oauth2.googleapis.com/token` for a cached short-lived access token,
  then posts a base64url-encoded MIME message to
  `https://gmail.googleapis.com/gmail/v1/users/me/messages/send`.
- The OAuth scope is only `https://www.googleapis.com/auth/gmail.send`; the
  refresh token needs no mailbox-read permission.
- `SPRING_MAIL_USERNAME` remains the sender Gmail address env var (bound to
  `common.mail.gmail.sender` in `application.yml`). The name is retained for
  secret compatibility even though there is no SMTP configuration or code.

#### Two Google OAuth projects (Sign-In vs Gmail sender)

The repository intentionally uses two separate Google Cloud projects/OAuth
clients:

| Purpose | Project / client | Config / secrets | Notes |
| :--- | :--- | :--- | :--- |
| User sign-in | Existing `spring-dev` Web client | Public `GOOGLE_CLIENT_ID` (backend) and `VITE_GOOGLE_CLIENT_ID` (UI) | Used only by Google Identity Services sign-in and backend ID-token `aud` validation; no client secret or refresh token is stored |
| Sending banking email | New Personal-mode project (for example `fintech-gmail-sender`) | `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, and sender `SPRING_MAIL_USERNAME` | Created while signed in as the sending Gmail account; requests only `gmail.send` |

Why keep them separate:

- The Sign-In client stays a public web client with no sender-mail credentials.
- Publishing or changing OAuth branding/verification for Gmail sending never
  affects Google Sign-In for `banking-ui`.
- A **Personal mode** project is restricted to the single Google account that
  created it, requires no test users/publishing/branding/verification or owned
  domain, and its refresh token does not expire after 7 days. Existing
  External/Internal projects cannot switch to Personal mode, so the Gmail sender
  setup is a separate project.
- Users can still sign in to the banking app with any Google account via the
  Sign-In client; only the server-side notification sender uses the Personal
  mode refresh token.

#### One-time Gmail sender setup

1. In a private browser window, sign in to Google Cloud as the **sending Gmail
   account** (the address that will appear in `From`).
2. Open `https://console.cloud.google.com/auth/overview/personal`, create a new
   project, choose **Web application**, and add redirect URI
   `https://developers.google.com/oauthplayground`.
3. Copy the OAuth **Client ID** and **Client secret** from the creation dialog.
4. Enable **Gmail API** under **APIs & Services -> Library**.
5. In `https://developers.google.com/oauthplayground`, open settings, enable
   **Use your own OAuth credentials**, enter the client ID/secret, authorize
   scope `https://www.googleapis.com/auth/gmail.send` with the same Gmail
   account, then exchange the code and copy the **refresh token**.
6. Store GitHub Secrets (repository or matching GitHub Environment):
   `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, and
   `SPRING_MAIL_USERNAME` (same Gmail address). Never commit these values.
7. Add new secrets under `secretEnvVars` in
   `render/values/<env>/03-fintech-banking-core.yaml` and map them as
   `SYNC_SECRET_<KEY>: ${{ secrets.<KEY> }}` in `render-deploy.yml`; run
   `python3 render/render.py` and commit values plus generated Blueprints.
8. Run **Render Deploy** with `deploy=false` to sync secrets, then deploy
   `03-fintech-banking-core` (`render-deploy.yml` with `deploy=true` or
   `main.yml`). GitHub Secret updates do not trigger workflows themselves.
9. Sign in / trigger a notification and verify:
   - Render logs show `Email sent via Gmail ... (messageId=...)`.
   - Prometheus shows `fintech_banking_emails_total{outcome="sent"}` for the
     relevant `type` (`welcome`, `account_opened`, `deposit`, `withdrawal`,
     `transfer_debit`, `transfer_credit`).
   - If a send fails, logs contain the Gmail API HTTP status and truncated
     error body (for example `invalid_grant` means the refresh token was
     revoked/expired or the wrong client credentials were supplied).
   - Check the recipient inbox and spam folder. Messages sent from the user's
     own Gmail account through Gmail API are authenticated by Google, but
     recipient-side filtering can still apply.
   - Validated in `prd` on 2026-12-19: all six notification types (`welcome`,
     `account_opened`, `deposit`, `withdrawal`, `transfer_debit`,
     `transfer_credit`) were accepted by the Gmail API and received.

#### Refresh-token lifetime, recipients, and limits

- **Access token vs refresh token:** access tokens expire hourly and are cached
  in memory by `GmailApiMailService` until shortly before expiry; an HTTP `401`
  from Gmail triggers one forced refresh-token exchange and retry.
- **Refresh-token lifetime:** Personal mode removes the 7-day Testing expiry,
  so the refresh token is long-lived. It can still become invalid if the user
  revokes the app's access in Google Account connections, changes the Gmail
  account password (Google revokes Gmail-scoped grants), leaves it unused for
  roughly six months, exceeds the maximum number of live refresh tokens, or a
  Google Workspace/admin policy blocks it.
- **Recovery:** if logs show `invalid_grant`, regenerate a refresh token at
  OAuth Playground using the same Personal-mode client ID/secret and
  `gmail.send` scope, update GitHub Secret `GMAIL_REFRESH_TOKEN`, sync secrets
  to Render (`render-deploy.yml`, `deploy=false`), then redeploy/restart the
  service. The app logs the failure and increments
  `fintech_banking_emails_total{outcome="failed"}`.
- **Fixed sender, per-customer recipients:** the sender is always the single
  Personal-mode Gmail account (`SPRING_MAIL_USERNAME`), independent of who is
  signed in to the browser. Sign-in still uses the separate `spring-dev`
  `GOOGLE_CLIENT_ID`; any Google account that can sign in becomes a customer.
  First sign-in sends `welcome` to that customer's email; account-opened,
  deposit, and withdrawal mail goes to the account owner; a transfer sends
  `transfer_debit` to the source owner and `transfer_credit` to the destination
  owner. Delivery is asynchronous and does not require the recipient to be
  online.
- **Gmail limits:** consumer Gmail accounts have daily sending limits
  (roughly 500 messages/day). This is sufficient for low-volume demo use; use a
  Google Workspace account or a dedicated transactional provider at higher
  volume.

The obsolete Brevo and SMTP paths (`BREVO_API_KEY`, `BREVO_SENDER_NAME`,
`SPRING_MAIL_HOST`, `SPRING_MAIL_PORT`, `SPRING_MAIL_PASSWORD`,
`spring.mail.*`) are no longer read by the application. Existing Render env vars
from those paths are not deleted automatically by `render/deploy.py sync-env`
and can be removed manually; old GitHub Secrets can also be deleted.

### Environment notes

| Environment | Active profile | Service names | Notes |
| :--- | :--- | :--- | :--- |
| `dev` / `uat` | `<env>,auth` | `fintech-banking-core-<env>`, `banking-ui` name `fintech-banking-ui-<env>` | Google OIDC; Gmail API HTTPS mail secrets optional; Blueprint sync + secret sync required |
| `prd` | `prd,auth` | `fintech-banking-core`, `fintech-banking-ui`, `fintech-console-ui`, etc. | Google OIDC; add production UI origins in Google Cloud; no `-prd` suffix |
| `perf` | `perf,test-auth` | `fintech-banking-core-perf`, `fintech-banking-ui-perf`, `portfolio-ui-perf`, etc. | Shared `PERF_BEARER_TOKEN`; remote k6 uses `perf` environment secrets |

## Adding a service or environment

1. Copy `render/values.template.yaml` to
   `render/values/<env>/<service-folder>.yaml` for every environment using the
   exact folder basename in `image` (enforced by `render.py`).
2. Declare any secret keys under `secretEnvVars`, add their mapping in
   `render-deploy.yml`, and store values in GitHub Secrets.
3. Run `python3 render/render.py` and commit both values and generated Blueprints
   under `render/generated-blueprints/`. Do not edit the template-rendered
   Blueprints by hand.
4. Register the new `render/generated-blueprints/<env>/<service-folder>.yaml`
   paths as Render Blueprints. For a new environment, add the directory under
   `render/values/` and `render/generated-blueprints/` and extend the environment
   choices in the workflows (`main.yml`, `render-deploy.yml`, `perf-test.yml` if
   remote perf applies).
