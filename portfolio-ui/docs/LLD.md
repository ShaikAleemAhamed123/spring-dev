# Low-Level Design (LLD) — `portfolio-ui`

## 1. Module & Directory Layout

```text
portfolio-ui/
├── .node-version                     # Node 22 (matches banking-ui)
├── components.json                   # shadcn/ui radix-nova configuration
├── content/                          # 10 JSON data/theme files (source of truth)
├── docs/                             # HLD.md and LLD.md
├── e2e/portfolio.spec.ts             # Optional local Playwright smoke suite (`npm run test:e2e`)
├── scripts/
│   ├── contentSchemas.ts             # Build-time-only Zod v4 schemas + cross-reference invariants
│   ├── seoPlugin.ts                  # Vite plugin: validation, meta/JSON-LD injection, robots/sitemap
│   ├── write-env-config.mjs          # Emits dist/env-config.js (`window.__APP_CONFIG__`)
│   └── check-bundle-budget.mjs       # Enforces 220/20/320 kB gzip asset budgets
├── src/
│   ├── api/                          # httpClient.ts, contactTransport.ts, githubClient.ts
│   ├── components/ui/                # shadcn/ui primitives (Radix-backed)
│   ├── components/common/            # ArchitectureDiagram, CommandPalette, CountUp, TechIcon, ThemeSwitcher, ErrorBoundary, ProblemDetailAlert
│   ├── components/fx/                # AmbientSceneCanvas, GlassSpotlight, MagneticButton, ScrollChrome
│   ├── features/                     # header, hero, summary, projects, experience, achievements, toolkit, education, contact
│   ├── hooks/                        # useTheme, useReducedMotion, useScrollSpy, useGithubStats, useContactForm
│   ├── lib/                          # content/load.ts, theme/theme.ts, iconRegistry.ts, runtimeConfig.ts, telemetry.ts, format.ts
│   └── types/                        # api.ts (ProblemDetail/ApiError), portfolio.ts
└── tests/                            # Vitest + RTL unit/schema/integration suites
```

---

## 2. Content Schemas & Invariants (`scripts/contentSchemas.ts`)

Every JSON file in `content/` is parsed via Zod v4 in `portfolioSeoPlugin()` (`buildStart`, `transformIndexHtml`, `generateBundle`) and covered by `tests/content/schema.test.ts`:

- **URL Safety (`safeHrefSchema`):** Permits only `https://`, `http://`, `mailto:`, `tel:`, `/`, or `#` prefixes.
- **Diagram Integrity (`diagramSchema`):** Requires `>= 2` unique node IDs (coordinates clamped `0..100`) and validates every edge `from`/`to` resolves to an existing node.
- **Project Integrity (`projectsSchema`):** Rejects duplicate slugs and verifies every project `category` exists in `categories[]`. `metrics[]` is optional so ROI-less builds never carry forced filler numbers.
- **Theme Integrity (`themesSchema`):** Verifies `themes.default` exists in `presets` and every preset supplies mandatory shadcn tokens (`--background`, `--foreground`, `--card`, `--primary`, `--primary-foreground`, `--border`).
- **Missing Cover Fallback:** Non-existent `cover.src` paths emit a build warning and automatically fall back to the declarative SVG `ArchitectureDiagram`.

---

## 3. Data Repository & Runtime State Flow

- **`ContentRepository` (`src/lib/content/load.ts`):** Exposes `load(): PortfolioData`, isolating UI components from the storage mechanism (static JSON today; swappable for remote CMS later).
- **Root State (`src/App.tsx`):**
  - `themeId` / `selectTheme` via `useTheme(data.themes)` — priority order: `localStorage` → `VITE_DEFAULT_THEME` → `prefers-color-scheme` (when `respectSystemPreference: true`) → `themes.default`.
  - `activeSection` via `useScrollSpy(enabledSections)` using an `rAF`-throttled scroll-position spy (probe line at `34%` viewport height, pinning the final section within `48px` of page bottom).
  - `statsByRepo` via `useGithubStats` (disabled cleanly when `VITE_ENABLE_LIVE_GITHUB=false` or `site.features.liveGithubStats=false`).
  - `activeSkillFilter` cross-links **Toolkit**, **Experience**, and **Projects** (clicking a skill chip toggles filtering/highlighting across all three sections).
  - `selectedSlug` opens `ProjectDossierDialog` with `ArrowLeft`/`ArrowRight` project traversal and Radix focus restoration on `Esc`.
  - `commandOpen` bound globally to `⌘K` / `Ctrl+K` (when `site.features.commandPalette` is enabled).

---

## 4. Theme Token Mapping (`src/lib/theme/theme.ts`)

`applyThemePreset(id, preset)` updates:
1. `document.documentElement.dataset.theme = id`
2. `document.documentElement.classList.toggle('dark', preset.mode === 'dark')`
3. `document.documentElement.style.colorScheme = preset.mode`
4. Every CSS custom property defined in `preset.tokens` (`--background`, `--primary`, `--signal-primary`, `--signal-emerald`, `--signal-amber`, `--signal-soft`, `--grid-line`, etc.)
5. `<meta name="theme-color">` to match `--background`.

Tailwind v4 `@theme inline` maps semantic utility classes (`bg-card`, `text-primary`, `border-border`, `text-signal-emerald`) straight to those live CSS variables.

---

## 5. Adapter Contracts

### 5.1 Contact Transport (`src/api/contactTransport.ts`)
- Strategy interface: `ContactTransport { mode: ContactMode; submit(payload): Promise<ContactResult> }`
- Mode resolution (`resolveContactMode`): falls back safely to `mailto` if `api` or `webhook` is selected without a non-empty `VITE_CONTACT_API_BASE_URL`.
  - **`mailto`:** Constructs URL-encoded `mailto:<email>?subject=...&body=...` draft and opens it via `window.location.href`.
  - **`webhook`:** `POST` JSON `{ name, email, message, _gotcha }` directly to the configured endpoint (Formspree/Web3Forms compatible).
  - **`api`:** `POST` JSON `{ name, email, message, website, startedAt }` to `<baseUrl>/api/contact`; translates RFC 9457 `application/problem+json` errors into `ApiError` rendered by `ProblemDetailAlert`.

### 5.2 GitHub Metadata Client (`src/api/githubClient.ts`)
- Calls `GET https://api.github.com/repos/<owner>/<repo>` with `Accept: application/vnd.github+json`.
- Caches responses in `localStorage` under `portfolio-ui:gh-repo:<repo>` with a 1-hour TTL.
- Returns `null` on non-2xx responses (including `403` rate limits), malformed payloads, aborts, or network errors so static project cards never fail to render.

### 5.3 HTTP Client (`src/api/httpClient.ts`)
- Records request duration, status, and optional `errorCode` to Grafana Faro (`recordApiTelemetry`).
- Parses `ProblemDetail` (`detail`, `title`, `errorCode`, `fieldErrors`) and fallback `{ error }` payloads into `ApiError`.

### 5.4 Telemetry (`src/lib/telemetry.ts`)
- Lazy-loads `@grafana/faro-web-sdk` and `@grafana/faro-web-tracing` via dynamic `import()` only when `VITE_FARO_COLLECTOR_URL` is non-empty (no-op in local/test runs).
- Forwards `trackGeolocation` (`getBooleanConfig('VITE_FARO_TRACK_GEOLOCATION', false)`) into `initializeFaro`, setting `session.overrides.geoLocationTrackingEnabled`. IP-based lookup runs server-side in Grafana Cloud (not `navigator.geolocation`), so `Permissions-Policy: geolocation=()` does not block it; VPN/proxy/carrier-NAT traffic resolves to the exit gateway city.
- Shares the single repo-level `VITE_FARO_COLLECTOR_URL` collector across `fintech-ui`, `banking-ui`, and `portfolio-ui`; events are tagged with `app: portfolio-ui` and `env: <VITE_FARO_ENV>`.

---

## 6. Component Highlights

- **`HeroSection`:** Cycles `hero.headlineCycle` (`Backend systems` → `React & TypeScript` → `Payment platforms` → `Observability` → `GitOps & CI/CD` → `Applied AI`) with a re-drawn inline SVG underline and steady second line (`built for scale.`) inside a reserved `min-h-[1.35em]` slot (static fallback under `prefers-reduced-motion`, `@media print`, and `sr-only`).

- **`ArchitectureDiagram`:** Converts percentage coordinates (`0..100`) to an SVG `600×220` (`600×180` compact) canvas with unique `useId()` dot-grid patterns, animated `stroke-dashoffset` flow lines (disabled under `prefers-reduced-motion`), and focusable/hoverable node tooltips.
- **`CommandPalette`:** Lightweight accessible filter listbox inside shadcn `Dialog` (avoids extra `cmdk` bundle weight), supporting `ArrowUp`, `ArrowDown`, `Enter`, and `Esc` across Navigate, Projects, Filter by skill, Actions, and Themes.
- **`AmbientSceneCanvas`:** Single fixed `pointer-events-none` `<canvas>` across the page using exact 1:1 viewport pointer coordinates. Renders a cursor-reactive 3D-projected wave lattice in the hero and transitions into calm off-screen concentric drafting arcs and sparse floating nodes that connect only near the cursor (static under `prefers-reduced-motion`, hidden on print, paused when tab is hidden).
- **`GlassSpotlight`:** Zero-re-render pointer spotlight updating `--gx`/`--gy` custom properties for subtle frosted-panel hover illumination.
- **`TechIcon`:** Compact inline SVG brand icon registry used across Experience, Work, and Toolkit chips with zero external CDN or npm icon-pack overhead.
- **`ScrollChrome`:** Progressive-enhancement companion to CSS `animation-timeline: scroll()` progress hairline and frosted shrinking sticky header (`is-scrolled` class fallback when scroll-driven animations are unsupported).
- **`CountUp`:** Renders numeric metrics immediately in tabular numerals so printouts, anchor jumps, screenshots, and reduced-motion sessions never stall at `0`.

---

## 7. Build-Time Scripts & Verification

- **`scripts/seoPlugin.ts`:** Runs Zod validation, escapes HTML attributes, escapes `<` as `\u003c` inside JSON-LD, and emits `robots.txt` + `sitemap.xml` (when canonical URL is known).
- **`scripts/write-env-config.mjs`:** Writes strictly allowlisted `VITE_*` keys (including `VITE_FARO_TRACK_GEOLOCATION`) via `JSON.stringify` into `dist/env-config.js` after `vite build`.
- **Test Coverage:**
  - `tests/content/schema.test.ts` — full JSON schema & SEO validation plus guardrails confirming excluded entries/legacy URLs stay absent.
  - `tests/lib/theme.test.ts` — precedence, system polarity, CSS variable application (defaults to `graphite` / Carbon).
  - `tests/lib/runtimeConfig.test.ts` — `window.__APP_CONFIG__` precedence & boolean parsing (including `VITE_FARO_TRACK_GEOLOCATION`).
  - `tests/api/contactTransport.test.ts` — `mailto`, `webhook`, `api`, fallback, and `ProblemDetail` handling.
  - `tests/api/githubClient.test.ts` — caching & rate-limit resilience.
  - `tests/App.test.tsx` — section rendering, filtering, dossier keyboard traversal, `No public link`, `⌘K` palette theme switching, and form validation.
  - `e2e/portfolio.spec.ts` — Playwright smoke across desktop (`1440×900`), widescreen (`1920×1080`), and mobile (`Pixel 7`).
