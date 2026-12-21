import { useEffect, useState } from 'react'
import { fetchGitHubRepoStats } from '@/api/githubClient'
import type { GitHubRepoStats, ProjectItem } from '@/types/portfolio'

export function useGithubStats(projects: ProjectItem[], enabled: boolean) {
  const [statsByRepo, setStatsByRepo] = useState<Record<string, GitHubRepoStats>>({})

  useEffect(() => {
    if (!enabled) {
      return
    }
    const repos = Array.from(
      new Set(projects.map((project) => project.githubRepo).filter((repo): repo is string => Boolean(repo)))
    )
    if (repos.length === 0) {
      return
    }

    const controller = new AbortController()
    void Promise.all(
      repos.map(async (repo) => {
        const stats = await fetchGitHubRepoStats(repo, { signal: controller.signal })
        return stats ? ([repo, stats] as const) : null
      })
    ).then((results) => {
      if (controller.signal.aborted) {
        return
      }
      const next: Record<string, GitHubRepoStats> = {}
      for (const entry of results) {
        if (entry) {
          next[entry[0]] = entry[1]
        }
      }
      if (Object.keys(next).length > 0) {
        setStatsByRepo(next)
      }
    })

    return () => controller.abort()
  }, [enabled, projects])

  return statsByRepo
}
