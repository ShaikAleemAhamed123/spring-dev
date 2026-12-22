export type Tone = 'cyan' | 'emerald' | 'amber'
export type DiagramTone = 'primary' | 'accent' | 'emerald' | 'amber'
export type SectionId =
  | 'hero'
  | 'summary'
  | 'projects'
  | 'experience'
  | 'achievements'
  | 'toolkit'
  | 'education'
  | 'contact'

export type IconKey =
  | 'github'
  | 'linkedin'
  | 'mail'
  | 'phone'
  | 'external'
  | 'arrowDown'
  | 'shield'
  | 'activity'
  | 'layers'
  | 'sparkles'
  | 'server'
  | 'layout'
  | 'cloud'
  | 'graduation'
  | 'users'
  | 'award'

export interface LinkItem {
  label: string
  href: string
  external?: boolean
  icon?: IconKey
}

export interface MetricItem {
  value: string
  label: string
}

export interface DiagramNode {
  id: string
  label: string
  role: string
  x: number
  y: number
  tone: DiagramTone
}

export interface DiagramEdge {
  from: string
  to: string
  label?: string
}

export interface ArchitectureDiagramData {
  nodes: DiagramNode[]
  edges: DiagramEdge[]
}

export interface SiteContent {
  name: string
  shortName: string
  monogram: string
  role: string
  company: string
  location: string
  email: string
  phone?: string
  availability: string
  siteUrl: string
  githubUsername: string
  seo: {
    title: string
    description: string
    keywords: string[]
    themeColor: string
  }
  nav: Array<{ label: string; href: string; sectionId: string }>
  socials: LinkItem[]
  sections: Array<{ id: SectionId; enabled: boolean }>
  features: {
    commandPalette: boolean
    themeSwitcher: boolean
    liveGithubStats: boolean
    contactForm: boolean
    recruiterPrintMode: boolean
    ambientFx: boolean
  }
  labels: {
    skipToContent: string
    commandTrigger: string
    commandShortcut: string
    commandPlaceholder: string
    commandEmpty: string
    printResumeLabel: string
    themeLabel: string
    menuLabel: string
  }
}

export interface HeroContent {
  eyebrow: string
  headlineLead: string
  headlineAccent: string
  headlineTail: string
  headlineCycle?: string[]
  statement: string
  highlightMetrics: MetricItem[]
  actions: Array<{
    label: string
    href: string
    variant: 'primary' | 'outline' | 'ghost'
    icon?: IconKey
    external?: boolean
  }>
  telemetryHud: {
    badge: string
    statusLabel: string
    tabs: Array<{
      id: string
      label: string
      subtitle: string
      outcome: string
      nodes: DiagramNode[]
      edges: DiagramEdge[]
      tags: string[]
    }>
  }
}

export interface SummaryContent {
  eyebrow: string
  title: string
  copy: string
  principles: Array<{
    icon: IconKey
    title: string
    body: string
  }>
}

export interface ProjectItem {
  slug: string
  index: string
  name: string
  category: string
  featured: boolean
  bentoSpan: 'wide' | 'normal'
  visible: boolean
  year: string
  role: string
  event?: string
  placement?: string
  collaborators?: string[]
  summary: string
  problem: string
  solution: string
  metrics: MetricItem[]
  highlights: string[]
  tradeoffs: string[]
  facts: Array<{ label: string; value: string }>
  tags: string[]
  links: LinkItem[]
  githubRepo?: string
  cover?: { src: string; alt: string }
  tone: Tone
  diagram: ArchitectureDiagramData
}

export interface ProjectsContent {
  eyebrow: string
  title: string
  subtitle: string
  searchPlaceholder: string
  noPublicLinkLabel: string
  emptyState: string
  categories: Array<{ id: string; label: string }>
  items: ProjectItem[]
}

export interface ExperienceItem {
  company: string
  role: string
  period: string
  location: string
  summary: string
  stats: Array<{ value: number; suffix?: string; prefix?: string; label: string }>
  highlights: string[]
  quickPoints?: string[]
  chips: string[]
  tone: Tone
}

export interface ExperienceContent {
  eyebrow: string
  title: string
  subtitle: string
  items: ExperienceItem[]
}

export interface AchievementItem {
  badge: string
  period: string
  title: string
  context: string
  detail: string
  tone: Tone
  links: LinkItem[]
}

export interface AchievementsContent {
  eyebrow: string
  title: string
  items: AchievementItem[]
}

export interface ToolkitGroup {
  no: string
  title: string
  icon: IconKey
  tone: Tone
  items: string[]
}

export interface ToolkitContent {
  eyebrow: string
  title: string
  subtitle: string
  groups: ToolkitGroup[]
}

export interface EducationContent {
  eyebrow: string
  title: string
  items: Array<{
    icon: IconKey
    label: string
    heading: string
    meta: string
    body: string
  }>
}

export interface ContactContent {
  eyebrow: string
  title: string
  subtitle: string
  email: string
  phone?: string
  showPhone: boolean
  copyEmailLabel: string
  copyPhoneLabel: string
  copiedLabel: string
  backToTopLabel: string
  resume: LinkItem
  form: {
    title: string
    description: string
    nameLabel: string
    namePlaceholder: string
    emailLabel: string
    emailPlaceholder: string
    messageLabel: string
    messagePlaceholder: string
    submitLabel: string
    sendingLabel: string
    mailtoDraftLabel: string
    successTitle: string
    successBody: string
    mailtoSuccessBody: string
    errorFallback: string
    errors: {
      name: string
      email: string
      message: string
    }
  }
  footerTemplate: string
}

export interface ThemePreset {
  label: string
  description: string
  mode: 'dark' | 'light'
  swatch: string
  tokens: Record<string, string>
}

export interface ThemesConfig {
  default: string
  respectSystemPreference: boolean
  presets: Record<string, ThemePreset>
}

export interface PortfolioData {
  site: SiteContent
  hero: HeroContent
  summary: SummaryContent
  projects: ProjectsContent
  experience: ExperienceContent
  achievements: AchievementsContent
  toolkit: ToolkitContent
  education: EducationContent
  contact: ContactContent
  themes: ThemesConfig
}

export interface GitHubRepoStats {
  stars: number
  forks: number
  language: string | null
  pushedAt: string
  fetchedAt: number
}
