import { useRef } from 'react'
import { m, useMotionValue, useSpring } from 'motion/react'
import { useReducedMotion } from '@/hooks/useReducedMotion'
import { cn } from 'cn'

interface MagneticButtonProps {
  children: React.ReactNode
  strength?: number
  className?: string
}

/**
 * Tactile spring-driven magnetic wrapper for key interactive CTAs on fine pointer devices.
 */
export function MagneticButton({ children, strength = 0.22, className }: MagneticButtonProps) {
  const reducedMotion = useReducedMotion()
  const ref = useRef<HTMLDivElement | null>(null)
  const rawX = useMotionValue(0)
  const rawY = useMotionValue(0)
  const x = useSpring(rawX, { stiffness: 320, damping: 22, mass: 0.4 })
  const y = useSpring(rawY, { stiffness: 320, damping: 22, mass: 0.4 })

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (reducedMotion || event.pointerType !== 'mouse' || !ref.current) {
      return
    }
    const rect = ref.current.getBoundingClientRect()
    rawX.set((event.clientX - (rect.left + rect.width / 2)) * strength)
    rawY.set((event.clientY - (rect.top + rect.height / 2)) * strength)
  }

  function handlePointerLeave() {
    rawX.set(0)
    rawY.set(0)
  }

  return (
    <m.div
      ref={ref}
      style={reducedMotion ? undefined : { x, y }}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={cn('inline-block', className)}
    >
      {children}
    </m.div>
  )
}
