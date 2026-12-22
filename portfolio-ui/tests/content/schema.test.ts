import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildSeoMetaHtml, validatePortfolioContent } from '../../scripts/seoPlugin.ts'

const rootDir = path.resolve(import.meta.dirname, '..', '..')
const contentDir = path.join(rootDir, 'content')
const publicDir = path.join(rootDir, 'public')

describe('content/*.json schemas and SEO generation', () => {
  it('validates all portfolio JSON files and cross-references', () => {
    const site = validatePortfolioContent(contentDir, publicDir)
    expect(site.name).toBe('Aleem Ahamed Shaik')
    expect(site.email).toBe('shaikaleemahamed786@gmail.com')
    expect(site.socials.some((item) => item.label === 'LinkedIn')).toBe(true)
    expect(site.socials.some((item) => /twitter|instagram/i.test(item.label))).toBe(false)
  })

  it('excludes unrequested friend entries and legacy webhook URLs', () => {
    const experience = fs.readFileSync(path.join(contentDir, 'experience.json'), 'utf8')
    const achievements = fs.readFileSync(path.join(contentDir, 'achievements.json'), 'utf8')
    const contact = fs.readFileSync(path.join(contentDir, 'contact.json'), 'utf8')

    expect(experience).not.toMatch(/GE Healthcare|Freelancer/i)
    expect(experience).toMatch(/Channel Market Integration/i)
    expect(achievements).not.toMatch(/Quarterly Excellence|Codeutsava|Vigyan/i)
    expect(achievements).toMatch(/4TH/)
    expect(achievements).toMatch(/Google engineers/i)
    expect(contact).not.toMatch(/n8n\.cloud|portfolioreactapp-backend/i)
    const contactJson = JSON.parse(contact) as { resume: { href: string } }
    const heroJson = JSON.parse(fs.readFileSync(path.join(contentDir, 'hero.json'), 'utf8')) as {
      actions: Array<{ label: string; href: string }>
    }
    const heroResumeHref = heroJson.actions.find((item) => item.label === 'Resume')?.href
    expect(contactJson.resume.href).toBe('/Aleem_Ahamed_Shaik_Resume.pdf')
    expect(heroResumeHref).toBe('/Aleem_Ahamed_Shaik_Resume.pdf')
    expect(fs.existsSync(path.join(publicDir, 'Aleem_Ahamed_Shaik_Resume.pdf'))).toBe(true)
    expect(fs.existsSync(path.join(publicDir, 'Aleem_Ahamed_Shaik_Resume.docx'))).toBe(true)
  })

  it('emits escaped SEO metadata and JSON-LD Person schema', () => {
    const site = validatePortfolioContent(contentDir, publicDir)
    const html = buildSeoMetaHtml(site, 'https://portfolio-ui-j3y5.onrender.com')
    expect(html).toContain('<title>Aleem Ahamed Shaik')
    expect(html).toContain('rel="canonical" href="https://portfolio-ui-j3y5.onrender.com"')
    expect(html).toContain('application/ld+json')
    expect(html).toContain('"@type":"Person"')
  })
})
