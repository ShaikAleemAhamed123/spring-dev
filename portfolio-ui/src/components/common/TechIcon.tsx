import {
  Activity,
  Bot,
  Braces,
  CloudCog,
  Cpu,
  Database,
  Gauge,
  GitBranch,
  KeyRound,
  Layers,
  Lock,
  MessageSquareMore,
  Network,
  Radar,
  ShieldCheck,
  Sparkles,
  Workflow,
  Zap,
} from 'lucide-react'
import { createElement, type SVGProps } from 'react'
import { cn } from 'cn'

interface TechGlyph {
  color: string
  path: string
}

const BRAND_GLYPHS: Record<string, TechGlyph> = {
  java: {
    color: '#E76F00',
    path: 'M8.5 17.5c2.2.7 6.8.6 8.3-.5M7 14.5c2.4.8 7.6.7 9.6-.4M10.5 12c2 .6 5.2.4 6.6-.4M12.8 3.2c.9 1.6-.9 2.9-1.7 4.1-.7 1.1.2 2.4 1.2 3.2M15.4 5.3c.6 1-.5 1.8-1 2.6-.4.7.1 1.5.7 2M18.2 12.2c1.4-.3 2.5.4 2.2 1.7-.3 1.2-1.8 1.9-3.1 1.6M5.5 20c3.6 1.2 10.6 1.2 13.6-.3',
  },
  spring: {
    color: '#6DB33F',
    path: 'M19.8 4.4c-1.1 2.2-3 2.9-5.8 3.2-5 .5-9.5 3.6-9.5 8.8 0 1.4.4 2.6 1 3.6 3.5-.3 7.3-2.4 9.2-5.4-1.8 3.7-5 5.9-8.8 6.4 1.2.6 2.6 1 4.1 1 5.5 0 10-4.4 10-10.2 0-2.7-.2-5.1-.2-7.4Z',
  },
  react: {
    color: '#0EA5E9',
    path: 'M12 13.3a1.3 1.3 0 1 0 0-2.6 1.3 1.3 0 0 0 0 2.6ZM12 9c4.97 0 9 1.34 9 3s-4.03 3-9 3-9-1.34-9-3 4.03-3 9-3ZM9.4 10.5c2.48-4.3 5.66-7.12 7.1-6.29 1.43.83.58 5-1.9 9.29-2.48 4.3-5.66 7.12-7.1 6.29-1.43-.83-.58-5 1.9-9.29ZM14.6 10.5c-2.48-4.3-5.66-7.12-7.1-6.29-1.43.83-.58 5 1.9 9.29 2.48 4.3 5.66 7.12 7.1 6.29 1.43-.83.58-5 1.9-9.29Z',
  },
  typescript: {
    color: '#3178C6',
    path: 'M4 4h16v16H4zM8.5 11.5h4.2M10.6 11.5V17M17.5 12.2c-.6-.6-2.4-.7-2.7.5-.3 1.1 1 1.4 2 1.8 1 .4 1.3 1.6.3 2.2-.9.6-2.3.4-3-.3',
  },
  javascript: {
    color: '#CA8A04',
    path: 'M4 4h16v16H4zM11 11.5v4.3c0 1.1-.8 1.7-1.9 1.4M17.5 12.2c-.6-.6-2.3-.7-2.6.5-.3 1.1 1 1.4 2 1.8 1 .4 1.2 1.6.2 2.2-.9.6-2.2.4-2.8-.3',
  },
  python: {
    color: '#3776AB',
    path: 'M12 3c-2.8 0-3 1.2-3 2.7v2.3h6v1H7.2C5.2 9 4 10.3 4 12.5S5 16 6.8 16H9v-2.2c0-1.6 1.2-2.8 2.9-2.8h4.2c1.4 0 2.4-1.1 2.4-2.5V5.7C18.5 4 16.5 3 12 3ZM12 21c2.8 0 3-1.2 3-2.7V16H9v-1h7.8c2 0 3.2-1.3 3.2-3.5S19 8 17.2 8H15v2.2c0 1.6-1.2 2.8-2.9 2.8H7.9c-1.4 0-2.4 1.1-2.4 2.5v2.8C5.5 20 7.5 21 12 21Z',
  },
  docker: {
    color: '#2496ED',
    path: 'M4 13h14c.8 0 1.7-.4 2.2-1.1-.5-.5-1.1-.7-1.8-.6.1-.8-.3-1.6-.9-2.1-.6.6-.9 1.5-.7 2.4H4ZM6 10h2.5v2H6zM9.2 10h2.5v2H9.2zM12.4 10h2.5v2h-2.5zM9.2 7.2h2.5v2H9.2zM12.4 7.2h2.5v2h-2.5zM4 13c-.3 4 2.7 7 7.5 7 4.2 0 7.3-2.4 8.5-7',
  },
  kubernetes: {
    color: '#326CE5',
    path: 'M12 3 19.8 7.5v9L12 21l-7.8-4.5v-9L12 3ZM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7ZM12 5v3.5M12 15.5V19M6 9l3 1.8M15 13.8l3 1.8M18 9l-3 1.8M9 13.8 6 15.6',
  },
  terraform: {
    color: '#7B42BC',
    path: 'M4 4.5 9.5 7.7v6.2L4 10.7V4.5ZM10.7 8.4l5.5 3.2v6.2l-5.5-3.2V8.4ZM17.4 10.5 22 7.8V14l-4.6 2.7v-6.2ZM10.7 15.8l5.5 3.2v4L10.7 19.8v-4Z',
  },
  postgresql: {
    color: '#4169E1',
    path: 'M12 4c-3.9 0-7 2-7 5.2 0 2.7 1.4 5.5 3.4 6.6l-.4 3.7 3.4-1.7h1.2l3.4 1.7-.4-3.7c2-1.1 3.4-3.9 3.4-6.6C19 6 15.9 4 12 4ZM9.5 10h.01M14.5 10h.01M10.5 14c1 .6 2 .6 3 0',
  },
  mongodb: {
    color: '#47A248',
    path: 'M12 2.5C9.3 6.2 7 9.4 7 13.2 7 16.5 9.1 19 11.4 20L12 22l.6-2C14.9 19 17 16.5 17 13.2c0-3.8-2.3-7-5-10.7ZM12 8v12',
  },
  grafana: {
    color: '#F46800',
    path: 'M12 5a7 7 0 1 0 6.7 5M12 5V3M17.5 6.8l1.6-1.4M12 12l4.5-4.5M12 9.5a2.5 2.5 0 1 1 0 5',
  },
  prometheus: {
    color: '#E6522C',
    path: 'M12 3a8 8 0 1 0 8 8 8 8 0 0 0-8-8ZM8.5 14.5c0-2 1.2-3 1.2-4.8 0-.8.4-1.6 1-2.2 0 1.4.8 2 1.3 2 .8 0 1.4-1 1.4-2.5 1 1 2.1 2.7 2.1 4.6 0 1.3-.3 2.2-.8 2.9M8 17h8M9.5 19.5h5',
  },
  tailwind: {
    color: '#06B6D4',
    path: 'M7 10c1-2.5 2.8-3.8 5-3.8 3.2 0 3.7 2.4 5.3 2.8 1.1.3 2.1-.1 3.2-1.5-1 2.5-2.8 3.8-5 3.8-3.2 0-3.7-2.4-5.3-2.8-1.1-.3-2.1.1-3.2 1.5ZM3.5 15.2c1-2.5 2.8-3.8 5-3.8 3.2 0 3.7 2.4 5.3 2.8 1.1.3 2.1-.1 3.2-1.5-1 2.5-2.8 3.8-5 3.8-3.2 0-3.7-2.4-5.3-2.8-1.1-.3-2.1.1-3.2 1.5Z',
  },
  vite: {
    color: '#7C3AED',
    path: 'M4 5.5 12 20l8-14.5-8 2.4L4 5.5ZM12 7.9l-2 5.2h3l-1.5 4.4',
  },
  fastapi: {
    color: '#009688',
    path: 'M12 3a9 9 0 1 0 9 9 9 9 0 0 0-9-9ZM13 6.5 8.5 13H12l-1 4.5 4.5-6.5H12l1-4.5Z',
  },
  github: {
    color: '#334155',
    path: 'M9 19c-4 1.3-4-2-5.5-2.5M14.5 21v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12.3 12.3 0 0 0-6.2 0C5.9 2.8 4.8 3.1 4.8 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 3.4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21',
  },
  helm: {
    color: '#0F1689',
    path: 'M12 4v16M4 12h16M6.3 6.3l11.4 11.4M17.7 6.3 6.3 17.7M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z',
  },
  otel: {
    color: '#4F46E5',
    path: 'M7 17a3 3 0 1 0 0 .01M17 7a3 3 0 1 0 0 .01M17 17a3 3 0 1 0 0 .01M9.2 14.8l5.6-5.6M10 17h4M17 10v4',
  },
  vertex: {
    color: '#4285F4',
    path: 'M12 3 4 19h16L12 3ZM12 10l3.2 6H8.8L12 10Z',
  },
}

const KEY_BY_LABEL: Record<string, string> = {
  java: 'java',
  'spring boot': 'spring',
  'auto-configuration': 'spring',
  react: 'react',
  typescript: 'typescript',
  javascript: 'javascript',
  python: 'python',
  fastapi: 'fastapi',
  docker: 'docker',
  kubernetes: 'kubernetes',
  helm: 'helm',
  terraform: 'terraform',
  postgresql: 'postgresql',
  mongodb: 'mongodb',
  grafana: 'grafana',
  'grafana faro': 'grafana',
  prometheus: 'prometheus',
  'tailwind css': 'tailwind',
  vite: 'vite',
  'github actions': 'github',
  opentelemetry: 'otel',
  'vertex ai': 'vertex',
  'google adk': 'vertex',
  'google oidc': 'vertex',
}

function BrandSvg({
  glyph,
  className,
  tinted,
}: {
  glyph: TechGlyph
  className?: string
  tinted?: boolean
}) {
  return createElement(
    'svg',
    {
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: tinted ? glyph.color : 'currentColor',
      strokeWidth: 1.8,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': true,
      className: cn('size-3.5 shrink-0', className),
    } satisfies SVGProps<SVGSVGElement>,
    createElement('path', { d: glyph.path })
  )
}

interface TechIconProps {
  name: string
  tinted?: boolean
  className?: string
}

/**
 * Lightweight inline SVG icon registry for tools & frameworks (zero extra CDN or npm weight).
 */
export function TechIcon({ name, tinted = true, className }: TechIconProps) {
  const norm = name.trim().toLowerCase()
  const brandKey = KEY_BY_LABEL[norm]
  if (brandKey && BRAND_GLYPHS[brandKey]) {
    return <BrandSvg glyph={BRAND_GLYPHS[brandKey]} tinted={tinted} className={className} />
  }

  const cls = cn('size-3.5 shrink-0', className)
  if (norm.includes('temporal') || norm.includes('workflow')) return <Workflow className={cls} />
  if (norm.includes('grpc') || norm.includes('mq')) return <Network className={cls} />
  if (norm.includes('sse') || norm.includes('rest')) return <Zap className={cls} />
  if (norm.includes('rag') || norm.includes('ai eval')) return <Sparkles className={cls} />
  if (norm.includes('agent')) return <Bot className={cls} />
  if (norm.includes('relic') || norm.includes('k6')) return <Gauge className={cls} />
  if (norm.includes('jwt') || norm.includes('oidc')) return <KeyRound className={cls} />
  if (norm.includes('security')) return <Lock className={cls} />
  if (norm.includes('problem')) return <ShieldCheck className={cls} />
  if (norm.includes('shadcn') || norm.includes('radix')) return <Layers className={cls} />
  if (norm.includes('rechart')) return <Activity className={cls} />
  if (norm.includes('render')) return <CloudCog className={cls} />
  if (norm.includes('zustand')) return <Braces className={cls} />
  if (norm.includes('elk')) return <Radar className={cls} />
  if (norm.includes('maven') || norm.includes('git')) return <GitBranch className={cls} />
  if (norm.includes('payment') || norm.includes('msg')) return <MessageSquareMore className={cls} />
  if (norm.includes('sql') || norm.includes('db')) return <Database className={cls} />
  return <Cpu className={cls} />
}
