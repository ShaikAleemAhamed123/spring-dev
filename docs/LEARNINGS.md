# Engineering Learnings & Knowledge Base

A living log of practical gotchas, design insights, and operational lessons discovered across the `spring-dev` monorepo. Unlike [`HLD.md`](./HLD.md) and [`LLD.md`](./LLD.md) (which describe *what* the system is), this file captures *why* things behaved surprisingly and *how* to solve them next time.

---

## Contents

1. [Docker & Local Observability](#1-docker--local-observability)
2. [Frontend Runtime Config, Build & CSS](#2-frontend-runtime-config-build--css)
3. [Grafana Faro RUM & Telemetry](#3-grafana-faro-rum--telemetry)
4. [Render GitOps & CI/CD](#4-render-gitops--cicd)
5. [Spring Boot & Platform Gotchas](#5-spring-boot--platform-gotchas)
6. [How to Add New Learnings](#6-how-to-add-new-learnings)

---

## 1. Docker & Local Observability

### `network_mode: host` vs. Bridge Networking
Think of bridge mode as putting each container on a **second machine connected to a virtual LAN** with your laptop:

```text
Your Laptop (Host) ── 0.0.0.0:8081/8082/8083  (gateway: 172.17.0.1 / 172.18.0.1)
        │
  [ Virtual Bridge Network: observability_default (172.18.0.0/16) ]
        ├── prometheus  (172.18.0.2)
        └── grafana     (172.18.0.3)
```

In bridge mode, every container gets its **own isolated `127.0.0.1`**, so switching [`observability/docker-compose.yml`](../observability/docker-compose.yml) off `network_mode: host` requires four changes:
1. **Compose creates the default bridge automatically** — no explicit `networks:` block is needed unless you share networks across Compose files or pin a subnet.
2. **Expose ports to the host:** Add `ports: ["9090:9090"]` on `prometheus` and `ports: ["3000:3000"]` on `grafana` so your browser can hit `localhost:9090` / `localhost:3000`.
3. **Container → container (`Grafana` → `Prometheus`):** Use the Compose service DNS name (`url: http://prometheus:9090` in `datasource.yml`), not `127.0.0.1:9090`.
4. **Container → host (`Prometheus` → Spring Boot `:8081/:8082/:8083`):**
   - Add `extra_hosts: ["host.docker.internal:host-gateway"]` on Linux (built into Docker Desktop on macOS/Windows, missing on native Linux Docker Engine). It is a `<hostname>:<IP>` pair — Docker writes `172.17.0.1 host.docker.internal` into the container's `/etc/hosts`.
   - Point scrape targets to `host.docker.internal:8081/8082/8083` (keep self-scrape as `127.0.0.1:9090`).
   - Host services must bind to `0.0.0.0` (Spring Boot default), not `127.0.0.1`.
   - If a host firewall (`ufw`/`firewalld`) is active, allow Docker's private pool: `sudo ufw allow from 172.16.0.0/12 to any port 8081:8083 proto tcp`.

**Why this repo uses `network_mode: host`:** On Linux, it collapses all of the above into plain `127.0.0.1` with zero `ports:`, `extra_hosts`, or bridge firewall rules. Switch to bridge mode if you need macOS/Windows portability or stricter isolation.

### Docker Bridge IP Stability & Inspection
- **Daemon-level pool (`172.16.0.0/12`):** Belongs to `dockerd`, not Compose. Defaults to `172.17.0.0/16` (`docker0`, fixed) then `172.18.0.0/16`–`172.31.0.0/16` (overflows to `192.168.x.x` past ~15 networks). Survives daemon restarts; only changes if overridden via `default-address-pools` / `bip` in `/etc/docker/daemon.json` (common when corporate VPNs collide with `172.x`).
- **`docker stop` / `kill` / `restart`:** Compose network persists — subnet, gateway, and `br-<id>` interface stay the same.
- **`docker compose down`:** Deletes the Compose network — the next `up` creates a new `br-<id>` and can pick a different `/16` slice inside `172.16.0.0/12` (still covered by a `172.16.0.0/12` firewall rule).
- **Inspect commands:**
  ```bash
  docker network ls
  docker network inspect observability_default --format '{{range .IPAM.Config}}{{.Subnet}} (gateway {{.Gateway}}){{end}}'
  ip -br addr show | grep -E 'docker0|br-'
  docker exec fintech-prometheus getent hosts host.docker.internal
  ```

### Grafana Provisioning vs. Dashboard JSONs vs. Named Volumes
- **`./grafana/provisioning:/etc/grafana/provisioning:ro`** — loader configuration scanned on startup:
  - `datasources/datasource.yml` registers Prometheus (`access: proxy` means Grafana's **backend** queries Prometheus; browsers only talk to `:3000`).
  - `dashboards/dashboards.yml` contains **no charts** — only the folder name, `15s` poll interval, and `options.path: /var/lib/grafana/dashboards`.
- **`./grafana/dashboards:/var/lib/grafana/dashboards:ro`** — mounts the actual dashboard JSON files at the path `dashboards.yml` watches (layered read-only on top of the named volume).
- **`grafana-data:/var/lib/grafana` & `prometheus-data:/prometheus`** — persistent named volumes storing Grafana's SQLite DB (`grafana.db`, UI edits/alerts) and Prometheus's TSDB blocks/WAL across restarts (`docker compose down -v` wipes them).

### Prometheus Single Port, Lifecycle & Restart Policies
- **One HTTP server on `:9090`:** Serves the React UI at `/` and JSON APIs at `/api/v1/query`, `/api/v1/query_range`, and `/api/v1/labels` — Grafana queries those JSON endpoints directly via `http://127.0.0.1:9090` (or `http://prometheus:9090` in bridge mode).
- **`--web.enable-lifecycle`:** Enables `POST /-/reload` (hot-reload `prometheus.yml` without restarting) and `POST /-/quit`. Disabled by default; never expose without auth on public networks.
- **`restart: unless-stopped`:** Auto-restarts on crashes and daemon/machine reboots, while respecting an explicit `docker stop` (unlike `always`).

---

## 2. Frontend Runtime Config, Build & CSS

### Two-Mode `/env-config.js` (`window.__APP_CONFIG__`) & `import.meta.env`
- **All runtime config lives in one global object (`window.__APP_CONFIG__`)** loaded synchronously via `<script src="/env-config.js"></script>` before React mounts.
- **Docker/Nginx UIs (`fintech-ui`, `banking-ui`):** Build one generic image with zero env vars baked in. At **container startup**, Nginx runs `/docker-entrypoint.d/40-env-config.sh` to write `/usr/share/nginx/html/env-config.js` from live container env vars (same pattern works in K8s/OpenShift/ECS with ConfigMaps/Secrets).
- **Static sites (`portfolio-ui`):** Have no container runtime, so `scripts/write-env-config.mjs` runs at **build time** (end of `npm run build`) to emit `dist/env-config.js` from CI/Render `process.env`. Changing any `VITE_*` var requires a rebuild.
- **`import.meta.env` fallback:** Vite's compile-time env object (only exposes `VITE_`-prefixed keys so backend secrets can't leak). `runtimeConfig.ts` checks `window.__APP_CONFIG__?.[key]` first (prod/Docker/Render), then falls back to `import.meta.env[key]` (local `npm run dev` and Vitest).
- **Never store real secrets in `env-config.js`** — every visitor's browser downloads it.

### Why Static Sites Need `VITE_SITE_URL`
- SPA routing and relative asset links keep working even if `VITE_SITE_URL` is wrong, **but** absolute URLs generated at build time depend on it: Open Graph link previews (`og:url`, `og:image`, `twitter:image`), `<link rel="canonical">`, `robots.txt` `Sitemap:`, `sitemap.xml`, and JSON-LD `Person.url`.
- Always update both `VITE_SITE_URL` and any hard-linked URLs (e.g., downloaded resume `.docx`/`.pdf` header link) once a platform assigns the final hostname.

### Vite 8 / LightningCSS Drops Unprefixed `backdrop-filter`
- Declaring `-webkit-backdrop-filter:` **after** `backdrop-filter:` causes Vite 8 / LightningCSS to silently strip the unprefixed `backdrop-filter:` rule, leaving Chromium with `backdrop-filter: none`.
- **Rule:** Always write `-webkit-backdrop-filter:` **first** and `backdrop-filter:` **second**.
- Also avoid `backdrop-blur-sm` + heavy dark dimming on modal overlays (`DialogOverlay`/`SheetOverlay`) — pre-blurring the page destroys the crisp smoked-glass refraction on the dialog itself.

---

## 3. Grafana Faro RUM & Telemetry

### Default vs. Custom Metrics
- **`getWebInstrumentations()` + `TracingInstrumentation`** automatically collect Core Web Vitals (`LCP`, `INP`, `CLS`, `FCP`, `TTFB`), sessions, page views, console/JS errors, unhandled promise rejections, `fetch`/XHR spans, and W3C `traceparent` headers.
- Custom calls (`pushEvent`, `pushMeasurement`, `pushError`) are only for domain UX events, enriched `ProblemDetail` `error_code`s, or React `ErrorBoundary` `componentStack`.

### `(blocked:other)` vs. Real CORS Failures
- **`(blocked:other)` in Chromium/Brave** is almost always an **ad/tracker blocker** (Brave Shields, uBlock Origin, Privacy Badger) or DNS filter blocking `faro-collector-*.grafana.net` — not a Grafana CORS error. Faro fails silently without breaking the UI.
- **Real CORS errors** show up when an `OPTIONS` preflight returns **no `Access-Control-Allow-Origin` header**. Test directly with:
  ```bash
  curl -s -o /dev/null -D - -X OPTIONS \
    -H "Origin: https://<your-site>" \
    -H "Access-Control-Request-Method: POST" \
    -H "Access-Control-Request-Headers: content-type" \
    "<FARO_COLLECTOR_URL>"
  ```
- When sharing one repo-level `VITE_FARO_COLLECTOR_URL` across multiple UIs, add **every** deployed UI origin to **Allowed origins** on the Grafana Cloud Frontend app that actually owns that collector key ID (filter signals by `app` / `env`).

### Geolocation Double Opt-In & VPN Caveat
- Requires **both**: SDK `trackGeolocation: true` (sets `session.overrides.geoLocationTrackingEnabled`) **and** Grafana Cloud **Settings → Geolocation → Enable geolocation** (e.g., **Level 3: City**).
- Lookup is **server-side IP-based** (MaxMind GeoLite2) — no browser GPS permission prompt, and `Permissions-Policy: geolocation=()` does **not** block it.
- Corporate VPN/proxy/VDI and mobile carrier-NAT users resolve to the **exit gateway / regional hub city**, not their physical city. Treat City as approximate.

### Enterprise Rollout Notes
- In regulated/firewalled orgs, point the same SDK at an internal **Grafana Alloy (`faro.receiver`)** (also avoids ad-blockers).
- Allow `traceparent` in backend `Access-Control-Allow-Headers` and restrict `propagateTraceHeaderCorsUrls` strictly to your own API origins (don't leak trace headers to third-party APIs).
- Prefer lazy dynamic `import()` (as in `portfolio-ui/src/lib/telemetry.ts`) to keep initial JS bundles slim, and upload source maps in CI so minified stack traces resolve cleanly.

---

## 4. Render GitOps & CI/CD

### `autoDeployTrigger: "off"` vs. `autoDeploy` vs. Blueprint `Auto-Sync`
- **`autoDeploy: false` is deprecated on Render** — use `autoDeployTrigger: "off"` (quoted in YAML so PyYAML 1.1 doesn't coerce bare `off` to boolean `false`).
- **Prebuilt Docker image services** (`runtime: image`) don't expose a Git Auto-Deploy toggle in Render's Service Settings UI — only Git-backed services (like static sites) do.
- **Blueprint `Auto-Sync` (`Yes`/`No`)** is a separate **Dashboard-only toggle** (no YAML key exists). On `prd`, setting `Auto-Sync: No` alongside `autoDeployTrigger: "off"` guarantees merges to `main` never mutate Render until you explicitly run `main.yml` or click **Manual Sync**.

### What Needs Manual Sync vs. `main.yml`
- **Render REST API v1 has no endpoint to trigger a Blueprint sync.**
- **`main.yml` / `render-deploy.yml` handle:** app code deploys, SHA rollbacks/promotions, and all `publicEnvVars` / `secretEnvVars` updates via `PUT /services/{id}/env-vars` + `POST /services/{id}/deploys`.
- **Manual Sync in Render is only needed for structural Blueprint fields:** `routes`, `headers`, `healthCheckPath`, `plan`, `buildCommand`, `staticPublishPath`, `autoDeployTrigger`, or image repo path. (If the same PR adds a new secret, run `main.yml` sync-only first -> **Manual Sync** -> `main.yml` `deploy=true`.)

### Secrets, Warnings & GKE Comparison
- Render Blueprint sync **ignores `sync: false` secrets on existing services** (only evaluated at initial creation) — `render-deploy.yml` is what updates them from GitHub Secrets.
- `render/deploy.py` cannot inspect app code for defaults, and splitting `requiredSecretEnvVars` away from `secretEnvVars` adds drift risk when all current secrets are optional. Today, empty mapped secrets emit an explicit `::warning::` noting whether Render still holds a value or neither side is set.
- **GKE/GitOps parallel:** Kubernetes solves this declaratively on the manifest (`secretKeyRef.optional: false` vs `true` + ESO/Secret Manager + `CreateContainerConfigError` keeping old ReplicaSets live) paired with app-startup fail-fast validation (like `CommonAuthAutoConfiguration` for `SPRING_PROFILES_ACTIVE`).

### Why Generated Blueprints Are Committed (+ Pre-Commit Hook)
- Render pulls Blueprint YAML directly from Git (CI never uploads Blueprint files), and committing `render/generated-blueprints/` lets reviewers inspect the exact Render diff in PRs.
- Enable the tracked zero-dependency hook once per clone: `git config core.hooksPath .githooks`. It auto-regenerates & stages Blueprints on staged Render source edits, aborts on mixed unstaged/untracked source edits, and blocks hand-edited generated Blueprints.

### `main.yml` Rollbacks & `sync-env`
- Always skip CI (`maven-ci` / `node-ci`) when `image-tag` is set — otherwise rolling back to an older healthy SHA would run tests against a potentially broken `main` HEAD and block recovery.
- `deploy: true` always syncs env/secrets first; `sync-env: true` with `push-images: false` and `deploy: false` runs a fast sync-only pass (skipping CI and image builds).
- Always check `gh pr view <num> --json state` before pushing follow-up commits to an existing PR branch so nothing lands orphaned on a merged branch.

---

## 5. Spring Boot & Platform Gotchas

- **YAML 1.1 "Norway problem" in PyYAML:** Bare `off`, `on`, `yes`, `no` parse as booleans (`False`/`True`) under `yaml.safe_load`. Quote them (e.g., `"off"`, `"true"`, `"false"`, `"22"`).
- **Render Free blocks outbound SMTP (`25`/`465`/`587`):** `03-fintech-banking-core` uses the Gmail API over HTTPS port `443` via a separate Personal-mode Google OAuth project (isolating Gmail consent from public Google Sign-In `GOOGLE_CLIENT_ID`).
- **Never annotate a Java `record` `@ConfigurationProperties` class with `@Configuration`:** Records are implicitly `final` with no no-arg constructor, breaking CGLIB proxying — register via `@EnableConfigurationProperties(...)` instead.
- **Keep `AGENTS.md` / `HLD.md` / `LLD.md` / `README.md` in sync with code in the same PR** so operational decisions never drift from running apps.

---

## 6. How to Add New Learnings

Append concise, factual entries under the matching section (or add a new numbered section):
- **Problem / Surprise:** One line on what happened or confused you.
- **Why / Root Cause:** The underlying mechanism (command, config key, or platform rule).
- **Rule / Fix:** Exact action or command to reuse next time.
