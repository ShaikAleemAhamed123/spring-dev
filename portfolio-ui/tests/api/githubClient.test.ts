import { describe, expect, it, vi } from 'vitest'
import { fetchGitHubRepoStats } from '@/api/githubClient'

describe('githubClient', () => {
  it('fetches and caches GitHub repo metadata', async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          stargazers_count: 14,
          forks_count: 3,
          language: 'Java',
          pushed_at: '2026-12-19T12:00:00Z',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    )

    const first = await fetchGitHubRepoStats('ShaikAleemAhamed123/spring-dev', { fetchFn })
    const second = await fetchGitHubRepoStats('ShaikAleemAhamed123/spring-dev', { fetchFn })

    expect(first?.stars).toBe(14)
    expect(first?.language).toBe('Java')
    expect(second?.stars).toBe(14)
    expect(fetchFn).toHaveBeenCalledTimes(1)
  })

  it('returns null gracefully when rate-limited', async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response('rate limited', { status: 403 }))
    const stats = await fetchGitHubRepoStats('ShaikAleemAhamed123/utilityAPI', { fetchFn })
    expect(stats).toBeNull()
  })
})
