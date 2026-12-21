import achievementsJson from '@content/achievements.json'
import contactJson from '@content/contact.json'
import educationJson from '@content/education.json'
import experienceJson from '@content/experience.json'
import heroJson from '@content/hero.json'
import projectsJson from '@content/projects.json'
import siteJson from '@content/site.json'
import summaryJson from '@content/summary.json'
import themesJson from '@content/themes.json'
import toolkitJson from '@content/toolkit.json'
import type { PortfolioData } from '@/types/portfolio'

export interface ContentRepository {
  load(): PortfolioData
}

const staticData: PortfolioData = {
  site: siteJson as PortfolioData['site'],
  hero: heroJson as PortfolioData['hero'],
  summary: summaryJson as PortfolioData['summary'],
  projects: projectsJson as PortfolioData['projects'],
  experience: experienceJson as PortfolioData['experience'],
  achievements: achievementsJson as PortfolioData['achievements'],
  toolkit: toolkitJson as PortfolioData['toolkit'],
  education: educationJson as PortfolioData['education'],
  contact: contactJson as PortfolioData['contact'],
  themes: themesJson as PortfolioData['themes'],
}

/**
 * Default repository backed by build-time Zod-validated JSON files in `content/`.
 * Keep UI components consuming `PortfolioData` so a remote/CMS source can be swapped cleanly later.
 */
export const staticContentRepository: ContentRepository = {
  load: () => staticData,
}

export function loadPortfolioData(): PortfolioData {
  return staticContentRepository.load()
}
