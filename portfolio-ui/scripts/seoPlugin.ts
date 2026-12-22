import fs from 'node:fs'
import path from 'node:path'
import type { Plugin } from 'vite'
import { CONTENT_SCHEMA_MAP, siteSchema } from './contentSchemas.ts'

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

export function validatePortfolioContent(contentDir: string, publicDir: string) {
  let parsedSite: ReturnType<typeof siteSchema.parse> | null = null

  for (const [fileName, schema] of Object.entries(CONTENT_SCHEMA_MAP)) {
    const filePath = path.join(contentDir, fileName)
    if (!fs.existsSync(filePath)) {
      throw new Error(`Missing required content file: ${filePath}`)
    }
    const raw: unknown = JSON.parse(fs.readFileSync(filePath, 'utf8'))
    const result = schema.safeParse(raw)
    if (!result.success) {
      const issues = result.error.issues
        .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
        .join('\n')
      throw new Error(`Content validation failed in content/${fileName}:\n${issues}`)
    }

    if (fileName === 'site.json') {
      parsedSite = result.data as ReturnType<typeof siteSchema.parse>
    }

    if (fileName === 'projects.json') {
      const projects = result.data as { items: Array<{ slug: string; cover?: { src: string } }> }
      for (const item of projects.items) {
        if (item.cover?.src) {
          const coverPath = path.join(publicDir, item.cover.src.replace(/^\/+/, ''))
          if (!fs.existsSync(coverPath)) {
            console.warn(
              `[portfolio-seo] Cover image missing for "${item.slug}" at ${item.cover.src}; falling back to SVG schematic.`
            )
          }
        }
      }
    }
  }

  if (!parsedSite) {
    throw new Error('site.json failed to parse')
  }
  return parsedSite
}

export function buildSeoMetaHtml(
  site: ReturnType<typeof siteSchema.parse>,
  canonicalUrl: string
): string {
  const title = escapeHtml(site.seo.title)
  const description = escapeHtml(site.seo.description)
  const keywords = escapeHtml(site.seo.keywords.join(', '))
  const themeColor = escapeHtml(site.seo.themeColor)
  const sameAs = site.socials
    .filter((item) => item.external && item.href.startsWith('https://'))
    .map((item) => item.href)

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: site.name,
    jobTitle: site.role,
    worksFor: { '@type': 'Organization', name: site.company },
    address: { '@type': 'PostalAddress', addressLocality: site.location },
    email: `mailto:${site.email}`,
    url: canonicalUrl || undefined,
    sameAs,
  }

  const lines = [
    `<title>${title}</title>`,
    `    <meta name="description" content="${description}" />`,
    `    <meta name="keywords" content="${keywords}" />`,
    `    <meta name="theme-color" content="${themeColor}" />`,
    `    <meta property="og:type" content="website" />`,
    `    <meta property="og:title" content="${title}" />`,
    `    <meta property="og:description" content="${description}" />`,
    `    <meta name="twitter:card" content="summary_large_image" />`,
    `    <meta name="twitter:title" content="${title}" />`,
    `    <meta name="twitter:description" content="${description}" />`,
  ]
  if (canonicalUrl) {
    const safeUrl = escapeHtml(canonicalUrl)
    const ogImageUrl = escapeHtml(`${canonicalUrl}/og-image.png`)
    lines.push(`    <link rel="canonical" href="${safeUrl}" />`)
    lines.push(`    <meta property="og:url" content="${safeUrl}" />`)
    lines.push(`    <meta property="og:image" content="${ogImageUrl}" />`)
    lines.push(`    <meta property="og:image:width" content="1200" />`)
    lines.push(`    <meta property="og:image:height" content="630" />`)
    lines.push(`    <meta name="twitter:image" content="${ogImageUrl}" />`)
  }
  lines.push(
    `    <script type="application/ld+json">${JSON.stringify(jsonLd).replaceAll('<', '\\u003c')}</script>`
  )
  return lines.join('\n')
}

export function portfolioSeoPlugin(): Plugin {
  const rootDir = path.resolve(import.meta.dirname, '..')
  const contentDir = path.join(rootDir, 'content')
  const publicDir = path.join(rootDir, 'public')
  let cachedSite: ReturnType<typeof siteSchema.parse> | null = null

  const loadSite = () => {
    cachedSite = validatePortfolioContent(contentDir, publicDir)
    return cachedSite
  }

  const resolveCanonicalUrl = (site: ReturnType<typeof siteSchema.parse>) => {
    const envUrl = process.env.VITE_SITE_URL?.trim()
    return (envUrl || site.siteUrl || '').replace(/\/+$/, '')
  }

  return {
    name: 'portfolio-seo-plugin',
    buildStart() {
      loadSite()
    },
    transformIndexHtml(html) {
      const site = cachedSite ?? loadSite()
      const meta = buildSeoMetaHtml(site, resolveCanonicalUrl(site))
      return html.replace('<!-- PORTFOLIO_SEO_META -->', meta)
    },
    generateBundle() {
      const site = cachedSite ?? loadSite()
      const canonical = resolveCanonicalUrl(site)
      const sitemapLine = canonical ? `\nSitemap: ${canonical}/sitemap.xml\n` : '\n'
      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        source: `User-agent: *\nAllow: /${sitemapLine}`,
      })
      if (canonical) {
        const lastmod = new Date().toISOString().slice(0, 10)
        this.emitFile({
          type: 'asset',
          fileName: 'sitemap.xml',
          source:
            `<?xml version="1.0" encoding="UTF-8"?>\n` +
            `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
            `  <url>\n` +
            `    <loc>${escapeHtml(canonical)}/</loc>\n` +
            `    <lastmod>${lastmod}</lastmod>\n` +
            `    <changefreq>monthly</changefreq>\n` +
            `    <priority>1.0</priority>\n` +
            `  </url>\n` +
            `</urlset>\n`,
        })
      }
    },
  }
}
