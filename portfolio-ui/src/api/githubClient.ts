import type { GitHubRepoStats } from '@/types/portfolio'

const CACHE_PREFIX = 'portfolio-ui:gh-repo:'
const DEFAULT_TTL_MS = 60 * 60 * 1000 // 1 hour

interface GitHubApiResponse {
  stargazers_count?: number
  forks_count?: number
  language?: string | null
  pushed_at?: string
}

function readCache(repo: string, ttlMs: number): GitHubRepoStats | null {
  try {
    const raw = window.localStorage.getItem(`${CACHE_PREFIX}${repo}`)
    if (!raw) {
      return null
    }
    const parsed = JSON.parse(raw) as GitHubRepoStats
    if (Date.now() - parsed.fetchedAt > ttlMs) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

function writeCache(repo: string, stats: GitHubRepoStats): void {
  try {
    window.localStorage.setItem(`${CACHE_PREFIX}${repo}`, JSON.stringify(stats))
  } catch {
    // ignore storage errors
  }
}

/**
 * Best-effort enrichment of public GitHub repository metadata.
 * Always falls back cleanly (`null`) when disabled, offline, or rate-limited.
 */
export async function fetchGitHubRepoStats(
  repo: string,
  options: { fetchFn?: typeof fetch; ttlMs?: number; signal?: AbortSignal } = {}
): Promise<GitHubRepoStats | null> {
  const { fetchFn = fetch, ttlMs = DEFAULT_TTL_MS, signal } = options
  const cleanRepo = repo.trim()
  if (!cleanRepo) {
    return null
  }

  const cached = readCache(cleanRepo, ttlMs)
  if (cached) {
    return cached
  }

  try {
    const response = await fetchFn(`https://api.github.com/repos/${cleanRepo}`, {
      headers: { Accept: 'application/vnd.github+json' },
      signal,
    })
    if (!response.ok) {
      return null
    }
    const data = (await response.json()) as GitHubApiResponse
    if (typeof data.stargazers_count !== 'number' || typeof data.pushed_at !== 'string') {
      return null
    }
    const stats: GitHubRepoStats = {
      stars: data.stargazers_count,
      forks: typeof data.forks_count === 'number' ? data.forks_count : 0,
      language: data.language ?? null,
      pushedAt: data.pushed_at,
      fetchedAt: Date.now(),
    }
    writeCache(cleanRepo, stats)
    return stats
  } catch {
    return null
  }
}
