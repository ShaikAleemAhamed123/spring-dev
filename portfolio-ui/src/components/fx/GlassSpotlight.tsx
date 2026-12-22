import { useCallback, type HTMLAttributes, type PointerEvent, type ReactNode } from 'react'
import { cn } from 'cn'

interface GlassSpotlightProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode
}

/**
 * Updates --gx / --gy CSS variables directly on the DOM node on pointer move
 * (zero React re-renders) to render a liquid-glass specular sheen under the cursor.
 */
export function GlassSpotlight({ children, className, onPointerMove, onPointerLeave, ...props }: GlassSpotlightProps) {
  const handleMove = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      if (event.pointerType === 'mouse') {
        const rect = event.currentTarget.getBoundingClientRect()
        event.currentTarget.style.setProperty('--gx', `${event.clientX - rect.left}px`)
        event.currentTarget.style.setProperty('--gy', `${event.clientY - rect.top}px`)
        event.currentTarget.dataset.glow = 'on'
      }
      onPointerMove?.(event)
    },
    [onPointerMove]
  )

  const handleLeave = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      delete event.currentTarget.dataset.glow
      onPointerLeave?.(event)
    },
    [onPointerLeave]
  )

  return (
    <div
      className={cn('glass-spotlight', className)}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      {...props}
    >
      {children}
    </div>
  )
}
