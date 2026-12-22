import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from '@/App'

describe('portfolio-ui App', () => {
  it('renders core sections, contact details, and curated projects', () => {
    window.__APP_CONFIG__ = { VITE_ENABLE_LIVE_GITHUB: 'false' }
    render(<App />)

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Aleem Ahamed Shaik/i)
    expect(screen.getByRole('heading', { level: 2, name: 'Work' })).toBeInTheDocument()
    expect(screen.getAllByText('Fintech Banking Core').length).toBeGreaterThan(0)
    expect(screen.getByText('spring-dev Cloud & GitOps Platform')).toBeInTheDocument()
    expect(screen.getByText('Splitwise (Utility Master)')).toBeInTheDocument()
    expect(screen.getByText('HiveMind')).toBeInTheDocument()
    expect(screen.getByText('FinCoach AI')).toBeInTheDocument()
    expect(screen.getByText(/shaikaleemahamed786@gmail\.com/)).toBeInTheDocument()
    expect(screen.getByText(/\+91 8125636609/)).toBeInTheDocument()
    expect(screen.getByText(/CPI 9\.67/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Print summary/i })).not.toBeInTheDocument()
  })

  it('filters projects and opens interactive case-study dialog', async () => {
    window.__APP_CONFIG__ = { VITE_ENABLE_LIVE_GITHUB: 'false' }
    const user = userEvent.setup()
    render(<App />)

    const projectTabs = screen.getByRole('tablist', { name: 'Project categories' })
    await user.click(within(projectTabs).getByRole('tab', { name: 'Applied AI' }))
    expect(screen.getAllByText('HiveMind').length).toBeGreaterThan(0)
    expect(screen.getByText('FinCoach AI')).toBeInTheDocument()
    expect(screen.queryByText('Splitwise (Utility Master)')).not.toBeInTheDocument()

    expect(await screen.findByText('No public link')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Full case study/i }))

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/No public link/i)).toBeInTheDocument()
    expect(within(dialog).getByText('4th Place · Bengaluru')).toBeInTheDocument()
    expect(within(dialog).getByText('Key highlights')).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Next project' }))
    expect(within(dialog).getByText('FinCoach AI')).toBeInTheDocument()
  })

  it('defaults to Carbon, shows all toolkit skills, filters, and switches to Studio theme', async () => {
    window.__APP_CONFIG__ = { VITE_ENABLE_LIVE_GITHUB: 'false' }
    const user = userEvent.setup()
    render(<App />)

    expect(document.documentElement.dataset.theme).toBe('graphite')
    expect(document.documentElement.classList.contains('dark')).toBe(true)

    const toolkitRegion = screen.getByRole('heading', { level: 2, name: 'Toolkit.' }).closest('section') as HTMLElement
    // All 4 domains visible immediately without clicking tabs
    expect(within(toolkitRegion).getByRole('button', { name: /^Java\b/i })).toBeInTheDocument()
    expect(within(toolkitRegion).getByRole('button', { name: /^React\b/i })).toBeInTheDocument()
    expect(within(toolkitRegion).getByRole('button', { name: /^Kubernetes\b/i })).toBeInTheDocument()
    expect(within(toolkitRegion).getByRole('button', { name: /^Vertex AI\b/i })).toBeInTheDocument()

    await user.click(within(toolkitRegion).getByRole('button', { name: /^Kubernetes\b/i }))
    expect(within(toolkitRegion).getByText(/Filtering Work by/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Search/i }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByRole('textbox'), 'Switch to Studio')
    await user.keyboard('{Enter}')

    expect(document.documentElement.dataset.theme).toBe('alabaster')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
  })

  it('validates always-visible contact form before submitting', async () => {
    window.__APP_CONFIG__ = { VITE_ENABLE_LIVE_GITHUB: 'false', VITE_CONTACT_MODE: 'mailto' }
    vi.stubGlobal('open', vi.fn())
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: /Send email/i }))
    expect(screen.getByText('Please enter your name.')).toBeInTheDocument()
    expect(screen.getByText('Please enter a valid email address.')).toBeInTheDocument()
    expect(screen.getByText(/between 10 and 2000 characters/i)).toBeInTheDocument()
  })
})
