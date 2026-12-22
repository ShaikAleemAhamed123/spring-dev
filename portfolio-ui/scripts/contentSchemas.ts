import { z } from 'zod'

const safeHrefSchema = z
  .string()
  .trim()
  .min(1)
  .refine(
    (value) =>
      value.startsWith('#') ||
      value.startsWith('/') ||
      value.startsWith('https://') ||
      value.startsWith('http://') ||
      value.startsWith('mailto:') ||
      value.startsWith('tel:'),
    { message: 'URL must use https:, http:, mailto:, tel:, /, or # prefix' }
  )

export const toneSchema = z.enum(['cyan', 'emerald', 'amber'])
export const diagramToneSchema = z.enum(['primary', 'accent', 'emerald', 'amber'])
export const iconKeySchema = z.enum([
  'github',
  'linkedin',
  'mail',
  'phone',
  'external',
  'arrowDown',
  'shield',
  'activity',
  'layers',
  'sparkles',
  'server',
  'layout',
  'cloud',
  'graduation',
  'users',
  'award',
])

export const linkItemSchema = z.object({
  label: z.string().min(1),
  href: safeHrefSchema,
  external: z.boolean().optional(),
  icon: iconKeySchema.optional(),
})

export const metricSchema = z.object({
  value: z.string().min(1),
  label: z.string().min(1),
})

export const diagramNodeSchema = z.object({
  id: z.string().regex(/^[a-z0-9_-]+$/),
  label: z.string().min(1),
  role: z.string().min(1),
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  tone: diagramToneSchema,
})

export const diagramEdgeSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  label: z.string().optional(),
})

export const diagramSchema = z
  .object({
    nodes: z.array(diagramNodeSchema).min(2),
    edges: z.array(diagramEdgeSchema).min(1),
  })
  .superRefine((diagram, ctx) => {
    const ids = new Set(diagram.nodes.map((node) => node.id))
    if (ids.size !== diagram.nodes.length) {
      ctx.addIssue({ code: 'custom', message: 'Diagram node IDs must be unique' })
    }
    for (const edge of diagram.edges) {
      if (!ids.has(edge.from) || !ids.has(edge.to)) {
        ctx.addIssue({
          code: 'custom',
          message: `Diagram edge ${edge.from} -> ${edge.to} references unknown node`,
        })
      }
    }
  })

export const siteSchema = z.object({
  name: z.string().min(1),
  shortName: z.string().min(1),
  monogram: z.string().min(1).max(3),
  role: z.string().min(1),
  company: z.string().min(1),
  location: z.string().min(1),
  email: z.email(),
  phone: z.string().optional(),
  availability: z.string().min(1),
  siteUrl: z.union([z.literal(''), z.url()]),
  githubUsername: z.string().min(1),
  seo: z.object({
    title: z.string().min(1),
    description: z.string().min(1),
    keywords: z.array(z.string().min(1)).min(1),
    themeColor: z.string().min(4),
  }),
  nav: z
    .array(
      z.object({
        label: z.string().min(1),
        href: safeHrefSchema,
        sectionId: z.string().min(1),
      })
    )
    .min(1),
  socials: z.array(linkItemSchema).min(1),
  sections: z
    .array(
      z.object({
        id: z.enum([
          'hero',
          'summary',
          'projects',
          'experience',
          'achievements',
          'toolkit',
          'education',
          'contact',
        ]),
        enabled: z.boolean(),
      })
    )
    .min(1),
  features: z.object({
    commandPalette: z.boolean(),
    themeSwitcher: z.boolean(),
    liveGithubStats: z.boolean(),
    contactForm: z.boolean(),
    recruiterPrintMode: z.boolean(),
    ambientFx: z.boolean(),
  }),
  labels: z.object({
    skipToContent: z.string().min(1),
    commandTrigger: z.string().min(1),
    commandShortcut: z.string().min(1),
    commandPlaceholder: z.string().min(1),
    commandEmpty: z.string().min(1),
    printResumeLabel: z.string().min(1),
    themeLabel: z.string().min(1),
    menuLabel: z.string().min(1),
  }),
})

export const heroSchema = z.object({
  eyebrow: z.string().min(1),
  headlineLead: z.string().min(1),
  headlineAccent: z.string().min(1),
  headlineTail: z.string().min(1),
  headlineCycle: z.array(z.string().min(1)).min(1).optional(),
  statement: z.string().min(1),
  highlightMetrics: z.array(metricSchema).min(1),
  actions: z
    .array(
      z.object({
        label: z.string().min(1),
        href: safeHrefSchema,
        variant: z.enum(['primary', 'outline', 'ghost']),
        icon: iconKeySchema.optional(),
        external: z.boolean().optional(),
      })
    )
    .min(1),
  telemetryHud: z.object({
    badge: z.string().min(1),
    statusLabel: z.string().min(1),
    tabs: z
      .array(
        z.object({
          id: z.string().min(1),
          label: z.string().min(1),
          subtitle: z.string().min(1),
          outcome: z.string().min(1),
          nodes: diagramSchema.shape.nodes,
          edges: diagramSchema.shape.edges,
          tags: z.array(z.string().min(1)).min(1),
        })
      )
      .min(1),
  }),
})

export const summarySchema = z.object({
  eyebrow: z.string().min(1),
  title: z.string().min(1),
  copy: z.string().min(1),
  principles: z
    .array(
      z.object({
        icon: iconKeySchema,
        title: z.string().min(1),
        body: z.string().min(1),
      })
    )
    .min(1),
})

export const projectItemSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  index: z.string().min(1),
  name: z.string().min(1),
  category: z.string().min(1),
  featured: z.boolean(),
  bentoSpan: z.enum(['wide', 'normal']).default('normal'),
  visible: z.boolean(),
  year: z.string().min(1),
  role: z.string().min(1),
  event: z.string().optional(),
  placement: z.string().optional(),
  collaborators: z.array(z.string().min(1)).optional(),
  summary: z.string().min(1),
  problem: z.string().min(1),
  solution: z.string().min(1),
  metrics: z.array(metricSchema),
  highlights: z.array(z.string().min(1)).min(1),
  tradeoffs: z.array(z.string().min(1)),
  facts: z.array(z.object({ label: z.string().min(1), value: z.string().min(1) })).min(1),
  tags: z.array(z.string().min(1)).min(1),
  links: z.array(linkItemSchema),
  githubRepo: z.string().regex(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/).optional(),
  cover: z
    .object({
      src: z.string().startsWith('/'),
      alt: z.string().min(1),
    })
    .optional(),
  tone: toneSchema,
  diagram: diagramSchema,
})

export const projectsSchema = z
  .object({
    eyebrow: z.string().min(1),
    title: z.string().min(1),
    subtitle: z.string().min(1),
    searchPlaceholder: z.string().min(1),
    noPublicLinkLabel: z.string().min(1),
    emptyState: z.string().min(1),
    categories: z.array(z.object({ id: z.string().min(1), label: z.string().min(1) })).min(1),
    items: z.array(projectItemSchema).min(1),
  })
  .superRefine((projects, ctx) => {
    const categoryIds = new Set(projects.categories.map((cat) => cat.id))
    const slugs = new Set<string>()
    for (const item of projects.items) {
      if (slugs.has(item.slug)) {
        ctx.addIssue({ code: 'custom', message: `Duplicate project slug: ${item.slug}` })
      }
      slugs.add(item.slug)
      if (!categoryIds.has(item.category)) {
        ctx.addIssue({
          code: 'custom',
          message: `Project ${item.slug} references unknown category: ${item.category}`,
        })
      }
    }
  })

export const experienceSchema = z.object({
  eyebrow: z.string().min(1),
  title: z.string().min(1),
  subtitle: z.string().min(1),
  items: z
    .array(
      z.object({
        company: z.string().min(1),
        role: z.string().min(1),
        period: z.string().min(1),
        location: z.string().min(1),
        summary: z.string().min(1),
        stats: z.array(
          z.object({
            value: z.number().nonnegative(),
            suffix: z.string().optional(),
            prefix: z.string().optional(),
            label: z.string().min(1),
          })
        ),
        highlights: z.array(z.string().min(1)).min(1),
        quickPoints: z.array(z.string().min(1)).optional(),
        chips: z.array(z.string().min(1)).min(1),
        tone: toneSchema,
      })
    )
    .min(1),
})

export const achievementsSchema = z.object({
  eyebrow: z.string().min(1),
  title: z.string().min(1),
  items: z
    .array(
      z.object({
        badge: z.string().min(1),
        period: z.string().min(1),
        title: z.string().min(1),
        context: z.string().min(1),
        detail: z.string().min(1),
        tone: toneSchema,
        links: z.array(linkItemSchema),
      })
    )
    .min(1),
})

export const toolkitSchema = z.object({
  eyebrow: z.string().min(1),
  title: z.string().min(1),
  subtitle: z.string().min(1),
  groups: z
    .array(
      z.object({
        no: z.string().min(1),
        title: z.string().min(1),
        icon: iconKeySchema,
        tone: toneSchema,
        items: z.array(z.string().min(1)).min(1),
      })
    )
    .min(1),
})

export const educationSchema = z.object({
  eyebrow: z.string().min(1),
  title: z.string().min(1),
  items: z
    .array(
      z.object({
        icon: iconKeySchema,
        label: z.string().min(1),
        heading: z.string().min(1),
        meta: z.string().min(1),
        body: z.string().min(1),
      })
    )
    .min(1),
})

export const contactSchema = z.object({
  eyebrow: z.string().min(1),
  title: z.string().min(1),
  subtitle: z.string().min(1),
  email: z.email(),
  phone: z.string().optional(),
  showPhone: z.boolean(),
  copyEmailLabel: z.string().min(1),
  copyPhoneLabel: z.string().min(1),
  copiedLabel: z.string().min(1),
  backToTopLabel: z.string().min(1),
  resume: linkItemSchema,
  form: z.object({
    title: z.string().min(1),
    description: z.string().min(1),
    nameLabel: z.string().min(1),
    namePlaceholder: z.string().min(1),
    emailLabel: z.string().min(1),
    emailPlaceholder: z.string().min(1),
    messageLabel: z.string().min(1),
    messagePlaceholder: z.string().min(1),
    submitLabel: z.string().min(1),
    sendingLabel: z.string().min(1),
    mailtoDraftLabel: z.string().min(1),
    successTitle: z.string().min(1),
    successBody: z.string().min(1),
    mailtoSuccessBody: z.string().min(1),
    errorFallback: z.string().min(1),
    errors: z.object({
      name: z.string().min(1),
      email: z.string().min(1),
      message: z.string().min(1),
    }),
  }),
  footerTemplate: z.string().min(1),
})

export const themesSchema = z
  .object({
    default: z.string().min(1),
    respectSystemPreference: z.boolean(),
    presets: z.record(
      z.string().min(1),
      z.object({
        label: z.string().min(1),
        description: z.string().min(1),
        mode: z.enum(['dark', 'light']),
        swatch: z.string().min(4),
        tokens: z.record(z.string().startsWith('--'), z.string().min(1)),
      })
    ),
  })
  .superRefine((themes, ctx) => {
    if (!themes.presets[themes.default]) {
      ctx.addIssue({
        code: 'custom',
        message: `Default theme preset "${themes.default}" does not exist in presets`,
      })
    }
    const requiredTokens = [
      '--background',
      '--foreground',
      '--card',
      '--primary',
      '--primary-foreground',
      '--border',
    ]
    for (const [key, preset] of Object.entries(themes.presets)) {
      for (const token of requiredTokens) {
        if (!preset.tokens[token]) {
          ctx.addIssue({
            code: 'custom',
            message: `Theme preset "${key}" is missing required token ${token}`,
          })
        }
      }
    }
  })

export const CONTENT_SCHEMA_MAP = {
  'site.json': siteSchema,
  'hero.json': heroSchema,
  'summary.json': summarySchema,
  'projects.json': projectsSchema,
  'experience.json': experienceSchema,
  'achievements.json': achievementsSchema,
  'toolkit.json': toolkitSchema,
  'education.json': educationSchema,
  'contact.json': contactSchema,
  'themes.json': themesSchema,
} as const
