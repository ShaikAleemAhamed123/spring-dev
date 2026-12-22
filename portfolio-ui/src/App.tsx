import { useCallback, useEffect, useMemo, useState } from 'react'
import { LazyMotion, MotionConfig, domAnimation } from 'motion/react'
import { AmbientSceneCanvas } from '@/components/fx/AmbientSceneCanvas'
import { CommandPalette } from '@/components/common/CommandPalette'
import { ScrollChrome } from '@/components/fx/ScrollChrome'
import { AchievementsSection } from '@/features/achievements/AchievementsSection'
import { ContactSection } from '@/features/contact/ContactSection'
import { EducationSection } from '@/features/education/EducationSection'
import { ExperienceSection } from '@/features/experience/ExperienceSection'
import { Header } from '@/features/header/Header'
import { HeroSection } from '@/features/hero/HeroSection'
import { ProjectsSection } from '@/features/projects/ProjectsSection'
import { SummarySection } from '@/features/summary/SummarySection'
import { ToolkitSection } from '@/features/toolkit/ToolkitSection'
import { useGithubStats } from '@/hooks/useGithubStats'
import { useScrollSpy } from '@/hooks/useScrollSpy'
import { useTheme } from '@/hooks/useTheme'
import { loadPortfolioData } from '@/lib/content/load'
import { getBooleanConfig } from '@/lib/runtimeConfig'
import { recordPortfolioEvent } from '@/lib/telemetry'
import type { SectionId } from '@/types/portfolio'

export default function App() {
  const data = useMemo(() => loadPortfolioData(), [])
  const { themeId, presets, selectTheme } = useTheme(data.themes)
  const isDarkTheme = presets.find(([id]) => id === themeId)?.[1]?.mode === 'dark'

  const enabledSections = useMemo(
    () => data.site.sections.filter((section) => section.enabled).map((section) => section.id),
    [data.site.sections]
  )
  const activeSection = useScrollSpy(enabledSections)

  const liveGithubEnabled =
    data.site.features.liveGithubStats && getBooleanConfig('VITE_ENABLE_LIVE_GITHUB', true)
  const statsByRepo = useGithubStats(data.projects.items, liveGithubEnabled)

  const [commandOpen, setCommandOpen] = useState(false)
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null)
  const [activeSkillFilter, setActiveSkillFilter] = useState<string | null>(null)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [announcement, setAnnouncement] = useState('')

  useEffect(() => {
    if (!data.site.features.commandPalette) {
      return
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setCommandOpen((prev) => {
          const next = !prev
          if (next) {
            recordPortfolioEvent('command_palette_open')
          }
          return next
        })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [data.site.features.commandPalette])

  const handleCopyText = useCallback(
    (value: string, key: string) => {
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(value).catch(() => {})
      }
      setCopiedKey(key)
      setAnnouncement(`${key} ${data.contact.copiedLabel}`)
      recordPortfolioEvent('contact_copy', { field: key })
      window.setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current))
      }, 1800)
    },
    [data.contact.copiedLabel]
  )

  const handleSelectSkill = useCallback((skill: string) => {
    setActiveSkillFilter((current) => (current === skill ? null : skill))
    recordPortfolioEvent('skill_filter', { skill })
  }, [])

  const sectionRenderers: Record<SectionId, React.ReactNode> = {
    hero: <HeroSection hero={data.hero} site={data.site} />,
    summary: <SummarySection summary={data.summary} />,
    projects: (
      <ProjectsSection
        projects={data.projects}
        statsByRepo={statsByRepo}
        activeSkillFilter={activeSkillFilter}
        onClearSkillFilter={() => setActiveSkillFilter(null)}
        onSelectSkillFilter={handleSelectSkill}
        selectedSlug={selectedSlug}
        onSelectSlug={setSelectedSlug}
      />
    ),
    experience: (
      <ExperienceSection
        experience={data.experience}
        highlightedSkill={activeSkillFilter}
        onSelectSkill={handleSelectSkill}
      />
    ),
    achievements: <AchievementsSection achievements={data.achievements} />,
    toolkit: (
      <ToolkitSection
        toolkit={data.toolkit}
        projects={data.projects}
        experience={data.experience}
        highlightedSkill={activeSkillFilter}
        onSelectSkill={handleSelectSkill}
      />
    ),
    education: <EducationSection education={data.education} />,
    contact: (
      <ContactSection
        contact={data.contact}
        site={data.site}
        onCopyText={handleCopyText}
        copiedKey={copiedKey}
      />
    ),
  }

  return (
    <LazyMotion features={domAnimation}>
      <MotionConfig reducedMotion="user">
        <div className="canvas-ambient relative min-h-screen">
          <AmbientSceneCanvas enabled={data.site.features.ambientFx} isDark={isDarkTheme} />

          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-primary-foreground"
          >
            {data.site.labels.skipToContent}
          </a>

          <ScrollChrome />

          <Header
            site={data.site}
            activeSection={activeSection}
            themeId={themeId}
            presets={presets}
            onSelectTheme={selectTheme}
            onOpenCommand={() => setCommandOpen(true)}
          />

          <main id="main-content" className="relative z-10">
            {enabledSections.map((sectionId) => (
              <div key={sectionId}>{sectionRenderers[sectionId]}</div>
            ))}
          </main>

          {data.site.features.commandPalette && (
            <CommandPalette
              open={commandOpen}
              onOpenChange={setCommandOpen}
              data={data}
              onOpenProject={setSelectedSlug}
              onFilterSkill={handleSelectSkill}
              onSelectTheme={selectTheme}
              onCopyEmail={() => handleCopyText(data.contact.email, 'email')}
            />
          )}

          <div className="sr-only" role="status" aria-live="polite">
            {announcement}
          </div>
        </div>
      </MotionConfig>
    </LazyMotion>
  )
}
