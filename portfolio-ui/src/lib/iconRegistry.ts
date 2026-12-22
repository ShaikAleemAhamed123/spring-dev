import {
  Activity,
  ArrowDown,
  Award,
  Cloud,
  ExternalLink,
  GraduationCap,
  Layers,
  LayoutTemplate,
  Mail,
  Phone,
  Server,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react'
import { createElement, type SVGProps } from 'react'
import type { IconKey } from '@/types/portfolio'

type IconComponent = React.ComponentType<SVGProps<SVGSVGElement>>

function GitHubIcon(props: SVGProps<SVGSVGElement>) {
  return createElement(
    'svg',
    { viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': true, ...props },
    createElement('path', {
      d: 'M12 .5C5.65.5.5 5.65.5 12a11.5 11.5 0 0 0 7.86 10.92c.58.1.79-.25.79-.56v-2c-3.2.7-3.87-1.36-3.87-1.36-.52-1.34-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.2 1.77 1.2 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.29 1.18-3.09-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.16 1.18a10.9 10.9 0 0 1 5.76 0c2.19-1.49 3.16-1.18 3.16-1.18.62 1.58.23 2.75.11 3.04.74.8 1.18 1.83 1.18 3.09 0 4.41-2.69 5.38-5.25 5.67.41.35.78 1.06.78 2.13v3.16c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z',
    })
  )
}

function LinkedInIcon(props: SVGProps<SVGSVGElement>) {
  return createElement(
    'svg',
    { viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': true, ...props },
    createElement('path', {
      d: 'M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 9h4v12H3V9Zm7 0h3.8v1.64h.05c.53-1 1.83-2.06 3.77-2.06 4.03 0 4.78 2.65 4.78 6.1V21h-4v-5.6c0-1.34-.02-3.06-1.86-3.06-1.87 0-2.16 1.46-2.16 2.96V21h-4V9Z',
    })
  )
}

const ICON_MAP: Record<IconKey, IconComponent> = {
  github: GitHubIcon,
  linkedin: LinkedInIcon,
  mail: Mail as IconComponent,
  phone: Phone as IconComponent,
  external: ExternalLink as IconComponent,
  arrowDown: ArrowDown as IconComponent,
  shield: ShieldCheck as IconComponent,
  activity: Activity as IconComponent,
  layers: Layers as IconComponent,
  sparkles: Sparkles as IconComponent,
  server: Server as IconComponent,
  layout: LayoutTemplate as IconComponent,
  cloud: Cloud as IconComponent,
  graduation: GraduationCap as IconComponent,
  users: Users as IconComponent,
  award: Award as IconComponent,
}

export function resolveIcon(key?: IconKey): IconComponent {
  if (!key) {
    return ExternalLink as IconComponent
  }
  return ICON_MAP[key] ?? (ExternalLink as IconComponent)
}
