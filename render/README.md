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
  existing Render value with an empty string. Optional banking SMTP secrets
  (`SPRING_MAIL_HOST`, `SPRING_MAIL_USERNAME`, `SPRING_MAIL_PASSWORD`) and
  observability secrets can be omitted per environment.

## One-time Render setup / migration

Because each service has its own Blueprint, register one Render Blueprint
instance per `(environment, service)` using the concrete path:

```text
render/generated-blueprints/<env>/<service-folder>.yaml
```

For example:

- `render/generated-blueprints/dev/01-junior-expense-tracker.yaml`
- `render/generated-blueprints/dev/banking-ui.yaml`
- `render/generated-blueprints/prd/03-fintech-banking-core.yaml`

A Render service must be owned by exactly one Blueprint. When migrating from
the old monolithic `render-<env>.yaml` files (removed), update existing
Blueprint instances/register the new per-service paths and make sure the same
service is not still managed by an old Blueprint. Syncing a Blueprint creates or
updates its service; deploy with `main.yml` only after the service exists in
Render and `RENDER_API_KEY` plus required GitHub secrets are configured in the
target GitHub Environment. Migrate one environment (for example `dev`) first and
verify Render did not create a suffixed duplicate service when adopting an
existing service name into its new per-service Blueprint.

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
