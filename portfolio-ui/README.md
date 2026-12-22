# Developer Portfolio (`portfolio-ui`)

React 19 + TypeScript + Vite 8 + Tailwind CSS v4 + shadcn/ui (`radix-nova`) + `motion` portfolio web application for **Aleem Ahamed Shaik**, hosted as a zero-cold-start **Render Static Site** (`runtime: static`) with full monorepo CI/CD, Grafana Faro RUM, bundle budgets, and k6 parity.

- **High-Level Design:** [docs/HLD.md](docs/HLD.md)
- **Low-Level Design:** [docs/LLD.md](docs/LLD.md)

## Key Features

- **100% JSON-Driven Content (`content/*.json`):** Validated at build time with **Zod v4** (`0 kB` shipped to the browser); includes section toggles, feature flags, category taxonomy, declarative SVG architecture diagrams, and theme presets.
- **Dynamic Multi-Theme Design System:** Switchable `alabaster` (**Studio**, default light), `graphite` (**Carbon**, dark), and `sandstone` (**Forest**, light) presets wired directly into shadcn/ui semantic CSS tokens.
- **Seamless Ambient Canvas & Master-Detail Work Showcase:** Single fixed `AmbientSceneCanvas` renders a cursor-reactive 3D wave lattice in the hero that transitions into calm off-screen concentric drafting arcs and a cursor-only micro-constellation below; **Toolkit** displays all `42` tools across `4` domains simultaneously; **Work** pairs a frosted master-detail switcher with an inline `Overview` / `Architecture` toggle and case-study dialog.
- **`⌘K` / `Ctrl+K` Command Palette:** Jump to sections, open project dossiers, filter by skill, switch themes, copy email, or open Resume.
- **Pluggable Contact Transport (`Option A`):** Strategy adapter supporting `mailto` (default — always-visible quick-note form opens a pre-filled email draft directly), `webhook` (e.g., Formspree/Web3Forms), and `api` (future backend returning RFC 9457 `ProblemDetail`).
- **Optional Live GitHub Enrichment:** Fetches public stars, primary language, and last-updated date with a 1-hour `localStorage` TTL cache and silent fallback when offline or rate-limited.
- **Print Stylesheet:** `@media print` layout styles produce a clean light-mode PDF when printed from the browser (the standalone `Print summary` UI button is disabled via `site.features.recruiterPrintMode: false`).
- **Observability & Performance:** Grafana Faro RUM + Web Vitals, build-time SEO/Open Graph/JSON-LD `Person` schema + `sitemap.xml`/`robots.txt`, enforced `220/20/320 kB` gzip budgets, and k6 availability/latency checks.

## Run & Verify Locally

Requirements: Node.js `>= 22` (see `.node-version` / `mise.toml`).

```bash
cd ~/dev/portfolio-ui
npm ci
npm run dev          # http://localhost:5175

npm run lint         # oxlint
npm test             # Vitest + React Testing Library (tests/)
npm run build        # tsc -b && vite build && write-env-config.mjs
npm run perf:budget  # build + gzip asset budget check (220/20/320 kB)
npm run test:e2e     # Optional local Playwright E2E (requires build + browsers)
```

## Editing Content & Themes

All copy, links, metrics, projects, experience, and theme palettes live under `content/`:

| File | Controls |
| :--- | :--- |
| `content/site.json` | Identity, email/phone, socials, SEO meta, nav links, section order/visibility, feature flags, UI labels |
| `content/hero.json` | Hero eyebrow, headline, statement, CTAs (plus optional schema fields retained for extensibility) |
| `content/summary.json` | Executive summary and engineering principle cards |
| `content/projects.json` | Category taxonomy, curated project entries (`visible` flag, `bentoSpan`, ROI `metrics`, declarative SVG `diagram`, optional `cover`) |
| `content/experience.json` | Roles, periods, animated counters, bullet highlights, clickable skill chips |
| `content/achievements.json` | Awards, presenter highlights, hackathon placements |
| `content/toolkit.json` | Capability matrix groups (`icon` mapped via `src/lib/iconRegistry.ts`) |
| `content/education.json` | Degree, CPI, campus leadership, competitive coding |
| `content/contact.json` | Email/phone (`showPhone` toggle), Resume URL (`/Aleem_Ahamed_Shaik_Resume.pdf`; ATS-friendly `.docx` source also hosted at `/Aleem_Ahamed_Shaik_Resume.docx`), form copy, `{year}` footer template |
| `content/themes.json` | Named theme presets (`alabaster` / Studio, `graphite` / Carbon, `sandstone` / Forest) mapped to CSS custom properties |

Any invalid URL, duplicate slug, broken diagram edge reference, or missing theme token fails `npm run build` and `npm test` via `scripts/contentSchemas.ts`.

To use a real project screenshot instead of the generated SVG schematic, place the image in `public/covers/<file>` and set `"cover": { "src": "/covers/<file>", "alt": "..." }` on the project entry.

## Runtime Environment Configuration

`scripts/write-env-config.mjs` runs at the end of `npm run build` and emits `dist/env-config.js` (`window.__APP_CONFIG__`), served with `Cache-Control: no-store` on Render Static Sites:

| Key | Default | Purpose |
| :--- | :--- | :--- |
| `VITE_SITE_URL` | `site.json` `siteUrl` | Canonical URL for `<link rel="canonical">`, Open Graph, `robots.txt`, and `sitemap.xml` |
| `VITE_DEFAULT_THEME` | `alabaster` | Environment-level default theme override (`alabaster`, `graphite`, `sandstone`) |
| `VITE_GITHUB_USERNAME` | `ShaikAleemAhamed123` | Optional GitHub handle override |
| `VITE_ENABLE_LIVE_GITHUB` | `true` | Toggle client-side GitHub repo stats enrichment |
| `VITE_CONTACT_MODE` | `mailto` | Contact transport: `mailto` \| `webhook` \| `api` |
| `VITE_CONTACT_API_BASE_URL` | `""` | Endpoint URL for `webhook` or `api` mode (also forwarded to Faro CORS trace matchers) |
| `VITE_FARO_COLLECTOR_URL` | `""` | Optional Grafana Cloud Faro collector URL (synced from GitHub Secrets) |
| `VITE_FARO_APP_NAME` | `portfolio-ui` | Faro application identifier |
| `VITE_FARO_ENV` | Build mode / env | Faro environment tag (`local`, `dev`, `perf`, `uat`, `prd`) |

Because Render Static Sites compile assets at build time, changing any `VITE_*` variable requires a rebuild (`render-deploy.yml` with `deploy=true` handles env sync followed by deploy trigger automatically).

## Deployment (Render Static Site)

`portfolio-ui` is deployed as a free **Render Static Site** (`runtime: static`, zero cold starts, global CDN):

- Values source of truth: `render/values/{dev,perf,uat,prd}/portfolio-ui.yaml`
- Generated Blueprints: `render/generated-blueprints/{dev,perf,uat,prd}/portfolio-ui.yaml` (run `python3 render/render.py`)
- Releases are triggered manually via [`main.yml`](../.github/workflows/main.yml) (`deploy-static` skips Docker/GHCR).
- `autoDeploy: false` prevents merges from bypassing `main.yml`.
