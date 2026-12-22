import { expect, test } from '@playwright/test'

const SHOT_DIR = process.env.PW_SHOT_DIR || ''

test.describe('portfolio-ui interactive E2E', () => {
  test('renders updated hero, Work, Toolkit tabs, always-open Contact, and Experience stability', async ({
    page,
  }, testInfo) => {
    const consoleErrors: string[] = []
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text())
      }
    })

    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Aleem Ahamed Shaik')
    await expect(page.getByRole('heading', { level: 2, name: 'Work' })).toBeVisible()

    // Workbench & stack rail are removed; single seamless fixed 3D ambient canvas exists
    expect(await page.locator('canvas.fixed').count()).toBe(1)
    expect(await page.getByText('Interactive workbench').count()).toBe(0)
    expect(await page.locator('#hero dl').count()).toBe(0)
    expect(await page.getByRole('button', { name: /Print summary/i }).count()).toBe(0)

    // Experience precedes Work
    const expY = (await page.locator('#experience').boundingBox())?.y ?? 0
    const projY = (await page.locator('#projects').boundingBox())?.y ?? 0
    expect(expY).toBeLessThan(projY)

    // Contact form is visible by default (no hidden toggle)
    await expect(page.locator('#contact form')).toBeVisible()

    // No horizontal overflow at any viewport
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    )
    expect(overflow).toBeLessThanOrEqual(1)

    // Move mouse over Hero canvas to confirm interactive cursor response & capture frame
    await page.mouse.move(760, 420)
    await page.waitForTimeout(160)

    if (SHOT_DIR && testInfo.project.name === 'desktop-chrome') {
      await page.screenshot({ path: `${SHOT_DIR}/v6-desktop-top.png` })
      await page.screenshot({ path: `${SHOT_DIR}/v6-desktop-full.png`, fullPage: true })
      await page.locator('#projects').scrollIntoViewIfNeeded()
      await page.screenshot({ path: `${SHOT_DIR}/v6-work.png` })
      await page.locator('#toolkit').scrollIntoViewIfNeeded()
      await page.screenshot({ path: `${SHOT_DIR}/v6-toolkit.png` })
      await page.locator('#contact').scrollIntoViewIfNeeded()
      await page.screenshot({ path: `${SHOT_DIR}/v6-contact.png` })
    }
    if (SHOT_DIR && testInfo.project.name === 'widescreen-chrome') {
      await page.screenshot({ path: `${SHOT_DIR}/v6-widescreen-top.png` })
    }
    if (SHOT_DIR && testInfo.project.name === 'mobile-chrome') {
      await page.screenshot({ path: `${SHOT_DIR}/v6-mobile-top.png` })
    }

    // Verify /env-config.js runtime contract
    const envRes = await page.request.get('/env-config.js')
    expect(envRes.status()).toBe(200)
    expect(await envRes.text()).toContain('window.__APP_CONFIG__')

    // Verify static Resume PDF is served directly with PDF content type
    const resumeRes = await page.request.get('/Aleem_Ahamed_Shaik_Resume.pdf')
    expect(resumeRes.status()).toBe(200)
    expect(resumeRes.headers()['content-type']).toContain('application/pdf')

    // Tech icons inside Toolkit
    expect(await page.locator('#toolkit [role="tabpanel"] button svg').count()).toBeGreaterThan(6)

    // Toolkit tab switch works cleanly
    await page.locator('#toolkit').scrollIntoViewIfNeeded()
    await page.locator('#toolkit').getByRole('tab', { name: /Cloud & Observability/i }).click()
    await expect(page.locator('#toolkit').getByRole('button', { name: /Kubernetes/i })).toBeVisible()

    // Experience tab switch stability (zero jump / double stack)
    const exp = page.locator('#experience')
    await exp.scrollIntoViewIfNeeded()
    const slot = exp.locator('.min-h-\\[360px\\]')
    const beforeY = (await slot.boundingBox())?.y ?? 0
    await exp.getByRole('tab', { name: /Intern · Channel Market Integration/i }).click()
    await page.waitForTimeout(80)
    const midY = (await slot.boundingBox())?.y ?? 0
    await page.waitForTimeout(260)
    const afterY = (await slot.boundingBox())?.y ?? 0
    expect(Math.abs(midY - beforeY)).toBeLessThanOrEqual(4)
    expect(Math.abs(afterY - beforeY)).toBeLessThanOrEqual(4)
    expect(await slot.locator('article:visible').count()).toBe(1)

    // Command palette theme switching to Obsidian (dark)
    await page.getByRole('button', { name: /Search/i }).click()
    const palette = page.getByRole('dialog')
    await expect(palette).toBeVisible()
    await palette.getByRole('textbox').fill('Obsidian')
    await page.keyboard.press('Enter')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'graphite')

    if (SHOT_DIR && testInfo.project.name === 'desktop-chrome') {
      await page.locator('#hero').scrollIntoViewIfNeeded()
      await page.waitForTimeout(380)
      await page.screenshot({ path: `${SHOT_DIR}/v6-obsidian-top.png` })
    }

    // Project case study dialog
    if (testInfo.project.name !== 'mobile-chrome') {
      await page.locator('#projects').scrollIntoViewIfNeeded()
      await page.getByRole('button', { name: /Full case study/i }).click()
      await expect(page.getByRole('dialog')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toBeHidden()
    } else {
      await page.locator('#projects').scrollIntoViewIfNeeded()
      await page.getByRole('button', { name: /HiveMind/i }).click()
      await expect(page.getByRole('dialog')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toBeHidden()
    }

    expect(consoleErrors).toEqual([])
  })
})
