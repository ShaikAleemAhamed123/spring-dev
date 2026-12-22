# High-Level Design (HLD) — `portfolio-ui`

## 1. System Context & Objectives

`portfolio-ui` is the public-facing engineering portfolio for **Aleem Ahamed Shaik** within the `spring-dev` monorepo. It is designed to satisfy four primary objectives:

1. **Instant availability for recruiters:** Deployed as a **Render Static Site (`runtime: static`)** on a global CDN — zero container spin-downs, zero cold starts, and zero workspace free-tier web-service hours consumed.
2. **Enterprise-standard engineering parity:** Mirrors [`fintech-ui`](../../fintech-ui) and [`banking-ui`](../../banking-ui) across React 19, strict TypeScript, Vite 8, Tailwind CSS v4, shadcn/ui (`radix-nova`), `oxlint`, Vitest/RTL, Grafana Faro RUM, gzipped bundle budgets, and k6 verification.
3. **Zero-hardcoding extensibility:** All copy, taxonomy, SVG architecture schematics, contact details, section toggles, feature flags, and theme palettes live in Zod-validated `content/*.json` files paired with environment-level `VITE_*` configuration.
4. **Full monorepo CI/CD integration:** Participates automatically in PR change detection, `node-ci.yml`, `render/render.py check`, `main.yml` (`deploy-static`), `render-deploy.yml`, and `perf-test.yml`.

---

## 2. Architecture & System Topology

```mermaid
flowchart LR
    Visitor["Recruiter / Hiring Manager / k6"]
    GH["GitHub REST API\n(Optional live stars & language)"]
    Contact["Contact Target\n(mailto draft / Webhook / Future API)"]
    Faro["Grafana Cloud Faro\n(RUM, Web Vitals & UX events)"]

    subgraph CDN["Render Static Site — Global CDN (Vite dev :5175 / preview :4175)"]
        EnvJs["Build-generated /env-config.js\n(Cache-Control: no-store)"]
        SPA["React 19 + TS + shadcn/ui SPA\n(/assets/* immutable 1y cache)"]
        Content["Build-time Zod-Validated\ncontent/*.json + themes.json"]
        SEO["Vite SEO Plugin\n(meta, OG, JSON-LD, robots, sitemap)"]
    end

    Visitor --> SPA
    EnvJs -. "window.__APP_CONFIG__" .-> SPA
    Content -. "Static imports (0 kB Zod)" .-> SPA
    SEO -. "Injected at build" .-> SPA
    SPA -. "TTL-cached fetch + silent fallback" .-> GH
    SPA -- "Validated submit" --> Contact
    SPA -. "Web Vitals + errors + events" .-> Faro
```

### Key Architectural Trade-offs

| Decision | Chosen Option | Rationale |
| :--- | :--- | :--- |
| Hosting runtime | **Render Static Site (`runtime: static`)** | Free global CDN with zero cold starts (unlike free Docker web services which sleep after 15 min); already supported by `main.yml` `deploy-static` |
| Framework | **Vite 8 + React 19 SPA** | 1:1 parity with `fintech-ui`/`banking-ui`; avoids introducing a second frontend framework (Next.js/Astro) into the monorepo |
| Schema validation | **Build-time-only Zod v4** | Validates all JSON & cross-references at build/test time while shipping `0 kB` of Zod to visitors |
| Contact backend | **Option A: Pluggable `ContactTransport`** | Ships cleanly with zero extra Render services (`mailto` default, `webhook`, or future `04-portfolio-api` via `api` mode with zero UI changes) |
| Visual layer | **Declarative SVG + 2D `<canvas>`** | Crisp SVG schematics with interactive tooltips (zero diagram library weight) paired with a lightweight fixed `AmbientSceneCanvas` (pauses when hidden, static under `prefers-reduced-motion`) |
| Motion library | **`motion` (`LazyMotion` + `domAnimation`)** | Spring physics and shared-element `layoutId` indicators inside a tight chunk budget, honoring `prefers-reduced-motion` |
| Default theme | **`graphite` (`Carbon`, dark)** | Set consistently in `content/themes.json`, `content/site.json` (`themeColor: #0C0F14`), and all `render/values/*/portfolio-ui.yaml` (`VITE_DEFAULT_THEME`) |
| Faro collector topology | **Single shared collector** | All three UIs reuse the repo-level `VITE_FARO_COLLECTOR_URL` secret (filtered by `app`/`env`) instead of provisioning per-UI secrets; production origin `https://portfolio-ui-j3y5.onrender.com` must be allowlisted in that app's CORS **Allowed origins** |
| Visitor geolocation | **Double opt-in (`Level 3: City`, `prd` only)** | Controlled via public env var `VITE_FARO_TRACK_GEOLOCATION` (`"true"` in `prd`, `"false"` elsewhere) + Grafana Cloud **Settings → Geolocation**; IP-based MaxMind lookup (no browser prompt; VPN/proxy/carrier NAT reports egress city, not physical city) |

---

## 3. Configuration & Theming Layers

1. **Content Layer (`content/*.json`):** Single source of truth for identity, experience, ROI-oriented projects, achievements, toolkit, education, contact, and theme tokens.
2. **Build Layer (`scripts/seoPlugin.ts`):** Validates content with Zod, checks cross-references, warns on missing cover images, injects SEO `<meta>` / Open Graph / JSON-LD `Person` schema into `index.html`, and generates `robots.txt` and `sitemap.xml`.
3. **Environment Layer (`scripts/write-env-config.mjs` + `src/lib/runtimeConfig.ts`):** Generates `dist/env-config.js` during `npm run build` so Render env vars (`render-deploy.yml`) configure Faro, default theme, GitHub enrichment, and contact transport identically to `fintech-ui`/`banking-ui`.

---

## 4. Security, Accessibility & Non-Functional Requirements

- **Security Headers (Render `headers`):** `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Cache-Control: no-store` on `/env-config.js`, `immutable` 1-year caching on `/assets/*`.
- **Input & URL Safety:** Zod enforces allowed URL schemes (`https:`, `http:`, `mailto:`, `tel:`, `/`, `#`); external links automatically receive `target="_blank" rel="noopener noreferrer"`; contact form validates client-side and includes a hidden honeypot field plus minimum fill-time payload timestamp.
- **Accessibility:** Skip-to-content link, semantic landmarks, Radix `Dialog`/`Sheet` focus trapping, keyboard traversal (`⌘K`, `↑`/`↓`/`Enter`/`Esc`, `←`/`→` in project dossier), `aria-live` copy announcements, `MotionConfig reducedMotion="user"`, and `@media print` resume styling (UI print button gated by `site.features.recruiterPrintMode`, currently `false`).
- **Performance Budgets:** Enforced by `scripts/check-bundle-budget.mjs` (`≤ 220 kB` single JS gzip, `≤ 20 kB` single CSS gzip, `≤ 320 kB` total assets gzip).

---

## 5. CI/CD & Observability Integration

- **Pull Requests (`pr-checks.yml`):** `detect_changes.py` discovers `portfolio-ui/package.json` and runs `node-ci.yml` (`npm ci`, `lint`, `test`, `build`); `render/render.py check` validates all 24 Blueprints (20 `image` + 4 `static`) and secret mappings.
- **Releases (`main.yml`):** Manual `workflow_dispatch` runs `node-ci.yml`, skips Docker/GHCR, and executes `deploy-static` → `render-deploy.yml` (`sync-env` + `trigger-deploy` with git SHA `commitId` when applicable).
- **Performance (`perf-test.yml`):** Discovers `perf-tests/services/portfolio-ui.js`, runs `npm run perf:budget`, previews locally on `:5175` (or queries Render `serviceDetails.url` on `perf`), and executes k6 availability/header checks.
- **Observability:** `@grafana/faro-web-sdk` + `@grafana/faro-web-tracing` are lazy-loaded via dynamic `import()` and emit Web Vitals, UI errors, API measurements, and UX events (`theme_switch`, `command_palette_open`, `project_dossier_open`, `skill_filter`, `contact_copy`, `contact_submit`) when the shared `VITE_FARO_COLLECTOR_URL` secret is configured. Production enables `VITE_FARO_TRACK_GEOLOCATION: "true"` (paired with Grafana Cloud **Level 3: City**); browser ad/tracker blockers (`(blocked:other)`) fail silently without affecting UX, and VPN/proxy/carrier-NAT traffic reflects the exit gateway's city.
