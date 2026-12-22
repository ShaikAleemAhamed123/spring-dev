import { useId, useState } from 'react'
import { cn } from 'cn'
import type { ArchitectureDiagramData, DiagramNode, DiagramTone } from '@/types/portfolio'

const TONE_STROKE_LIGHT: Record<DiagramTone, string> = {
  primary: 'var(--signal-primary)',
  accent: 'var(--foreground)',
  emerald: 'var(--signal-emerald)',
  amber: 'var(--signal-amber)',
}

const TONE_STROKE_DARK: Record<DiagramTone, string> = {
  primary: '#818CF8',
  accent: '#E2E8F0',
  emerald: '#34D399',
  amber: '#FBBF24',
}

interface ArchitectureDiagramProps {
  data: ArchitectureDiagramData
  ariaLabel: string
  interactive?: boolean
  compact?: boolean
  inverted?: boolean
  activeNodeId?: string | null
  activeEdgeKey?: string | null
  onNodeSelect?: (node: DiagramNode) => void
  className?: string
}

/**
 * Declarative SVG architecture schematic with interactive hover/click & animated trace playback.
 */
export function ArchitectureDiagram({
  data,
  ariaLabel,
  interactive = true,
  compact = false,
  inverted = false,
  activeNodeId = null,
  activeEdgeKey = null,
  onNodeSelect,
  className,
}: ArchitectureDiagramProps) {
  const [hoveredNode, setHoveredNode] = useState<DiagramNode | null>(null)
  const patternId = useId()
  const viewW = 600
  const viewH = compact ? 186 : 224
  const nodeW = compact ? 128 : 136
  const nodeH = compact ? 44 : 50

  const byId = new Map(data.nodes.map((node) => [node.id, node]))
  const palette = inverted ? TONE_STROKE_DARK : TONE_STROKE_LIGHT
  const cardBg = inverted ? '#161B26' : 'var(--card)'
  const fg = inverted ? '#F2F4F8' : 'var(--foreground)'
  const muted = inverted ? '#9AA3B5' : 'var(--muted-foreground)'
  const border = inverted ? 'rgba(242,244,248,0.18)' : 'var(--border)'
  const gridDot = inverted ? 'rgba(242,244,248,0.1)' : 'var(--grid-line)'
  const focusedNode = hoveredNode ?? (activeNodeId ? byId.get(activeNodeId) ?? null : null)

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-md border',
        inverted
          ? 'border-dark-border bg-[#0A0D12]'
          : 'border-border bg-subtle/50',
        className
      )}
    >
      <svg
        viewBox={`0 0 ${viewW} ${viewH}`}
        className="h-auto w-full"
        role="img"
        aria-label={ariaLabel}
      >
        <defs>
          <pattern id={patternId} width="18" height="18" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="0.9" fill={gridDot} />
          </pattern>
        </defs>
        <rect width={viewW} height={viewH} fill={`url(#${patternId})`} />

        {data.edges.map((edge, idx) => {
          const from = byId.get(edge.from)
          const to = byId.get(edge.to)
          if (!from || !to) {
            return null
          }
          const x1 = (from.x / 100) * viewW
          const y1 = (from.y / 100) * viewH
          const x2 = (to.x / 100) * viewW
          const y2 = (to.y / 100) * viewH
          const midX = (x1 + x2) / 2
          const midY = (y1 + y2) / 2
          const edgeKey = `${edge.from}->${edge.to}`
          const isHot =
            activeEdgeKey === edgeKey ||
            (focusedNode !== null &&
              (focusedNode.id === edge.from || focusedNode.id === edge.to))
          const hotStroke = inverted ? '#818CF8' : 'var(--signal-primary)'
          return (
            <g key={`${edgeKey}-${idx}`}>
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={isHot ? hotStroke : border}
                strokeWidth={isHot ? '2.25' : '1.4'}
              />
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={hotStroke}
                strokeOpacity={isHot ? '1' : '0.42'}
                strokeWidth={isHot ? '2.25' : '1.4'}
                className="animate-signal-flow"
              />
              {edge.label && !compact && (
                <g transform={`translate(${midX}, ${midY})`}>
                  <rect
                    x="-28"
                    y="-9"
                    width="56"
                    height="18"
                    rx="4"
                    fill={cardBg}
                    stroke={isHot ? hotStroke : border}
                  />
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={isHot ? fg : muted}
                    fontSize="9"
                    fontWeight="500"
                    fontFamily="var(--font-mono)"
                  >
                    {edge.label}
                  </text>
                </g>
              )}
            </g>
          )
        })}

        {data.nodes.map((node) => {
          const cx = (node.x / 100) * viewW
          const cy = (node.y / 100) * viewH
          const isHot = focusedNode?.id === node.id || activeNodeId === node.id
          const accent = palette[node.tone]
          return (
            <g
              key={node.id}
              transform={`translate(${cx - nodeW / 2}, ${cy - nodeH / 2})`}
              className={interactive ? 'cursor-pointer transition-transform duration-150' : undefined}
              tabIndex={interactive ? 0 : undefined}
              role={interactive ? 'button' : undefined}
              aria-label={`${node.label}: ${node.role}`}
              onClick={() => interactive && onNodeSelect?.(node)}
              onMouseEnter={() => interactive && setHoveredNode(node)}
              onMouseLeave={() => interactive && setHoveredNode(null)}
              onFocus={() => interactive && setHoveredNode(node)}
              onBlur={() => interactive && setHoveredNode(null)}
            >
              <rect
                width={nodeW}
                height={nodeH}
                rx="6"
                fill={cardBg}
                stroke={isHot ? accent : border}
                strokeWidth={isHot ? '2.2' : '1.2'}
              />
              <circle cx="14" cy={nodeH / 2 - (compact ? 0 : 7)} r={isHot ? '4.5' : '3.5'} fill={accent} />
              <text
                x="24"
                y={compact ? nodeH / 2 : nodeH / 2 - 7}
                dominantBaseline="central"
                fill={fg}
                fontSize={compact ? '10.5' : '11.5'}
                fontWeight="600"
                fontFamily="var(--font-display)"
              >
                {node.label}
              </text>
              {!compact && (
                <text
                  x="14"
                  y={nodeH / 2 + 10}
                  dominantBaseline="central"
                  fill={muted}
                  fontSize="8.5"
                  fontFamily="var(--font-mono)"
                >
                  {node.role.length > 22 ? `${node.role.slice(0, 21)}…` : node.role}
                </text>
              )}
            </g>
          )
        })}
      </svg>

      {interactive && focusedNode && (
        <div
          className={cn(
            'pointer-events-none absolute right-2.5 bottom-2.5 left-2.5 flex items-center justify-between gap-2 rounded border px-3 py-1.5 text-xs backdrop-blur-sm',
            inverted
              ? 'border-dark-border bg-[#131720]/95 text-dark-fg'
              : 'border-border bg-popover/95 text-foreground'
          )}
          role="status"
        >
          <span className="font-display font-semibold">{focusedNode.label}</span>
          <span className={cn('font-mono text-[11px]', inverted ? 'text-dark-muted' : 'text-muted-foreground')}>
            {focusedNode.role}
          </span>
        </div>
      )}
    </div>
  )
}
