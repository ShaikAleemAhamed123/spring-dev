# Render GitOps Configuration

This directory is the GitOps source of truth for Render deployments. Each Render
service has its own Blueprint per environment (one service per Blueprint).

```text
render/
  values/<env>/<service-folder>.yaml                 # source of truth (edit these)
  generated-blueprints/<env>/<service-folder>.yaml   # generated Blueprints (do not edit; register on Render)
  blueprint.template.yaml                            # single Blueprint template with {{placeholders}}
  values.template.yaml                               # annotated sample values file for new services
  helpers.rb                                         # reusable validation/defaults/template helpers
  render.rb                                          # deterministic generator + validator CLI
  deploy.rb                                          # Render API operations used by render-deploy.yml
```

Supported environments: `dev`, `perf`, `uat`, `prd`. Service filenames match
their repository folders and GHCR image basenames (`01-junior-expense-tracker`,
`02-mid-sde2-fintech-wallet`, `03-fintech-banking-core`, `fintech-ui`,
`banking-ui`).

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
- Every `secretEnvVars` key must have an explicit `SYNC_SECRET_<KEY>: ${{ secrets.<KEY> }}`
  mapping in [`.github/workflows/render-deploy.yml`](../.github/workflows/render-deploy.yml).
  `render.rb check` fails if a key is declared without a mapping.

## Blueprint template and helpers

- [`blueprint.template.yaml`](./blueprint.template.yaml) is the single Render
  Blueprint shape for all environments and services. Placeholders such as
  `{{name}}`, `{{image}}`, and `{{envVarsBlock}}` are filled from each values
  file by `render.rb`; `{{envVarsBlock}}` is built from `publicEnvVars` +
  `secretEnvVars` by the helpers.
- [`helpers.rb`](./helpers.rb) is the Ruby equivalent of Helm's `_helpers.tpl`:
  it centralizes schema validation, defaults (`runtime: image`, `plan: free`),
  env-var rendering, and template placeholder substitution. Extend helpers here
  rather than duplicating rendering logic elsewhere.
- [`values.template.yaml`](./values.template.yaml) is an annotated starter for
  new services. Copy it to each `render/values/<env>/<service-folder>.yaml`,
  replace the example values, and run `ruby render/render.rb`.

## Working with values

```bash
# Regenerate render/generated-blueprints/** after editing values
ruby render/render.rb

# Validate values, blueprint drift, and secret mappings (used by PR Checks + main.yml)
ruby render/render.rb check
```

PR Checks runs `ruby render/render.rb check`; the Monorepo Pipeline also runs it
before discovering services.

## CI/CD and manual Render operations

- **Deploy one or more services in one environment:**
  Run **Monorepo Pipeline** (`.github/workflows/main.yml`) with
  `environment=<env>` and `service=all` or a comma-separated folder list, e.g.
  `03-fintech-banking-core,banking-ui`. The workflow runs Maven/Node CI for the
  selected services, pushes GHCR images, and invokes `render-deploy.yml` for each
  selected service in parallel (backends and UIs can be deployed together in one
  dispatch).
- **Sync public env vars + secrets manually without deploying:**
  Run **Render Deploy** (`.github/workflows/render-deploy.yml`) with
  `environment=<env>`, `service=<folder or Render service name>`, and
  `deploy=false`. It reads the matching
  `render/generated-blueprints/<env>/<service>.yaml`, merges public `value:` env vars and
  non-empty mapped GitHub Secrets onto the Render service, and skips the deploy
  trigger. Use this after rotating a GitHub Environment secret; GitHub does not
  trigger workflows when a secret changes.
- **Normal deployments:** `render-deploy.yml` also merges public values and
  secrets before triggering the Render deploy, so value/secret changes in Git
  propagate with the pipeline. Its steps call `render/deploy.rb` subcommands
  (`resolve-target`, `resolve-service-id`, `sync-env`, `trigger-deploy`) so the
  workflow remains orchestration-only. **Structural changes** (service
  name/plan/health check/image definition/groups) still require a Render
  Blueprint sync for the affected `render/generated-blueprints/<env>/<service>.yaml`.
- **Missing/empty secrets** are skipped with a warning; they never overwrite an
  existing Render value with an empty string. Optional banking mail secrets
  (`BREVO_API_KEY`, `SPRING_MAIL_USERNAME`), optional SMTP fallback
  (`SPRING_MAIL_HOST`, `SPRING_MAIL_PASSWORD`), and observability secrets can be
  omitted per environment.

## First-time environment launch runbook

Use this order the first time an environment (for example `dev`, `perf`, `uat`,
or `prd`) is set up or when migrating from the removed monolithic
`render-<env>.yaml` Blueprints. Nothing in GitHub Actions syncs Blueprints;
Render syncs them from the committed files in the linked Git branch.

### 1. Configure GitHub prerequisites

Add secrets in GitHub **Settings -> Secrets and variables -> Actions**, in the
matching GitHub Environment (`dev`, `perf`, `uat`, `prd`) or at repository scope:

- Required for CD: `RENDER_API_KEY` (used by `render-deploy.yml` and
  `resolve_render_perf_urls.rb`).
- Optional observability: `GRAFANA_OTLP_ENDPOINT`,
  `GRAFANA_OTLP_AUTH_HEADER`, `VITE_FARO_COLLECTOR_URL`.
- `03-fintech-banking-core` email in `dev` / `uat` / `prd`: `BREVO_API_KEY`
  (Brevo transactional API key) and `SPRING_MAIL_USERNAME` (a sender email
  verified in Brevo; also the `From` address). Render Free blocks outbound SMTP
  ports `25`, `465`, and `587`, so `BREVO_API_KEY` selects Brevo's HTTPS API
  (`POST https://api.brevo.com/v3/smtp/email` on port `443`).
  `SPRING_MAIL_HOST`, `SPRING_MAIL_PORT` (default `587`), and
  `SPRING_MAIL_PASSWORD` remain optional SMTP fallback settings for local or
  paid plans. There is no `MAIL_FROM` variable. Use a Brevo **API** key
  (`xkeysib-...`), not an SMTP key (`xsmtpsib-...`); the HTTPS API rejects SMTP
  keys with HTTP `401`. See
  [Email deliverability follow-up](#email-deliverability-follow-up-custom-sender-domain)
  for custom-domain DKIM/DMARC setup.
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
2. Run `ruby render/render.rb` and commit both the values change and regenerated
   Blueprints.
3. Run `ruby render/render.rb check` (also enforced by PR Checks and `main.yml`)
   and merge/push so Render can read the commit from the branch linked to its
   Blueprint.

### 3. Build and push initial GHCR images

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
service using the name, plan, image URL, health check, and public values from
the Blueprint. Verify Render did not create a suffixed duplicate service when
adopting an existing service name. `sync: false` secrets are not populated by
Blueprint sync; step 5 handles them.

### 5. Sync public env vars and secrets without deploying

Run **Render Deploy** (`.github/workflows/render-deploy.yml`) once per service
that needs env-var/secret sync, with:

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
banking services run it for `03-fintech-banking-core` to sync Brevo/OTLP secrets
and for `banking-ui` to sync `VITE_FARO_COLLECTOR_URL`.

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
  Render Free blocks SMTP, so use Brevo HTTPS mail).
- For remote perf testing, run **Performance Tests (k6)** with
  `environment=perf`; it uses the `perf` GitHub Environment `RENDER_API_KEY`
  and `PERF_BEARER_TOKEN` to resolve URLs and authenticate against
  `perf,test-auth` backends.

### Email deliverability follow-up (custom sender domain)

Brevo's HTTPS API solves Render Free's blocked outbound SMTP ports, but not
inbox placement. Observed in `prd` on 2026-12-19: a welcome email from a
verified Gmail sender was accepted by Brevo
(`fintech_banking_emails_total{outcome="sent",type="welcome"}`) and landed in
Gmail **spam**. Gmail, Yahoo, and Microsoft require aligned DKIM + DMARC for
senders; a consumer-domain `From` address (e.g. `@gmail.com`) cannot satisfy
those checks because you do not control that domain's DNS/DKIM keys.

To fix deliverability later (no application code or Render Blueprint change
needed; sender comes from `SPRING_MAIL_USERNAME`):

1. In Brevo -> **Senders, Domains & Dedicated IPs -> Domains**, add an owned
   sending domain (e.g. `yourdomain.com`).
2. Publish the exact DNS records Brevo provides at your registrar:
   domain-verification record, DKIM record(s), and DMARC record (`_dmarc`
   TXT), plus SPF records if Brevo requires them for your setup.
3. Wait for DNS propagation, then click **Verify / Authenticate** in Brevo
   until the domain and sender show as compliant/active.
4. Add and verify a sender on that domain (e.g.
   `notifications@yourdomain.com`).
5. Update the GitHub Secret `SPRING_MAIL_USERNAME` to that exact verified
   sender address. Keep `BREVO_API_KEY` as a Brevo **API** key (`xkeysib-...`);
   Brevo SMTP keys (`xsmtpsib-...`) return HTTP `401` from the HTTPS API.
6. Sync secrets to Render and redeploy `03-fintech-banking-core` in the target
   environment (`render-deploy.yml` with `deploy=false` then deploy, or with
   `deploy=true`). GitHub Secret updates do not trigger workflows themselves.
7. Sign in / trigger a notification and verify
   `fintech_banking_emails_total{outcome="sent"}` in Prometheus plus inbox
   placement (check spam during transition).

When configured, record the chosen domain, sender address, and DKIM/DMARC
verification date in this section.

### Environment notes

| Environment | Active profile | Service names | Notes |
| :--- | :--- | :--- | :--- |
| `dev` / `uat` | `<env>,auth` | `fintech-banking-core-<env>`, `banking-ui` name `fintech-banking-ui-<env>` | Google OIDC; Brevo HTTPS mail secrets optional; Blueprint sync + secret sync required |
| `prd` | `prd,auth` | `fintech-banking-core`, `fintech-banking-ui`, `fintech-console-ui`, etc. | Google OIDC; add production UI origins in Google Cloud; no `-prd` suffix |
| `perf` | `perf,test-auth` | `fintech-banking-core-perf`, `fintech-banking-ui-perf`, etc. | Shared `PERF_BEARER_TOKEN`; remote k6 uses `perf` environment secrets |

## Adding a service or environment

1. Copy `render/values.template.yaml` to
   `render/values/<env>/<service-folder>.yaml` for every environment using the
   exact folder basename in `image` (enforced by `render.rb`).
2. Declare any secret keys under `secretEnvVars`, add their mapping in
   `render-deploy.yml`, and store values in GitHub Secrets.
3. Run `ruby render/render.rb` and commit both values and generated Blueprints
   under `render/generated-blueprints/`. Do not edit the template-rendered
   Blueprints by hand.
4. Register the new `render/generated-blueprints/<env>/<service-folder>.yaml`
   paths as Render Blueprints. For a new environment, add the directory under
   `render/values/` and `render/generated-blueprints/` and extend the environment
   choices in the workflows (`main.yml`, `render-deploy.yml`, `perf-test.yml` if
   remote perf applies).
