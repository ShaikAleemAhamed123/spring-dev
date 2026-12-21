import { useEffect, useRef } from 'react'
import { useReducedMotion } from '@/hooks/useReducedMotion'

interface AmbientSceneCanvasProps {
  enabled: boolean
  isDark: boolean
}

interface DriftParticle {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  size: number
  isSecondary: boolean
}

function makeParticles(count: number): DriftParticle[] {
  const list: DriftParticle[] = []
  let seed = 4219
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let i = 0; i < count; i += 1) {
    list.push({
      x: rand(),
      y: rand(),
      z: 0.25 + rand() * 0.75,
      vx: (rand() - 0.5) * 0.00018,
      vy: (rand() - 0.5) * 0.00012 - 0.00004,
      size: 1.4 + rand() * 2.2,
      isSecondary: rand() > 0.55,
    })
  }
  return list
}

const PARTICLES = makeParticles(34)

/**
 * Single fixed full-viewport ambient canvas:
 * - Hero viewport: crisp cursor-reactive 3D wave lattice.
 * - Rest of page: smoothly cross-fades out the wireframe grid into calm, grid-free
 *   drifting gradient orbs + subtle parallax depth particles so reading stays effortless.
 */
export function AmbientSceneCanvas({ enabled, isDark }: AmbientSceneCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const reducedMotion = useReducedMotion()

  useEffect(() => {
    if (!enabled) {
      return
    }
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) {
      return
    }

    let width = 0
    let height = 0
    let dpr = 1
    let rafId = 0
    let t = 0
    let smoothScroll = 0

    // Fixed inset-0 canvas => viewport clientX/clientY are exact 1:1 local pixels
    const pointer = { x: -9999, y: -9999, tx: -9999, ty: -9999, active: false }

    const COLS = 20
    const ROWS = 13

    const readColors = () => {
      const style = getComputedStyle(document.documentElement)
      return {
        primary: style.getPropertyValue('--primary').trim() || (isDark ? '#818cf8' : '#2d3fe0'),
        emerald:
          style.getPropertyValue('--signal-emerald').trim() || (isDark ? '#34d399' : '#0b6b53'),
        ink: style.getPropertyValue('--foreground').trim() || (isDark ? '#f3f4f6' : '#111318'),
      }
    }

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = Math.max(1, Math.floor(width * dpr))
      canvas.height = Math.max(1, Math.floor(height * dpr))
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    const drawOrb = (x: number, y: number, r: number, color: string, alpha: number) => {
      const grad = ctx.createRadialGradient(x, y, 0, x, y, r)
      grad.addColorStop(0, color)
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.save()
      ctx.globalAlpha = alpha
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }

    const draw = () => {
      const { primary, emerald, ink } = readColors()
      ctx.clearRect(0, 0, width, height)

      const maxScroll = Math.max(1, document.documentElement.scrollHeight - height)
      const targetProgress = Math.min(1, Math.max(0, window.scrollY / maxScroll))
      smoothScroll += (targetProgress - smoothScroll) * (reducedMotion ? 1 : 0.14)

      // Hero lattice dissolves cleanly to 0 past ~70% of first viewport height
      const heroFactor = Math.max(0, 1 - Math.min(1, window.scrollY / Math.max(380, height * 0.68)))
      const restFactor = 1 - heroFactor
      const isNarrow = width < 768
      const contrastScale = isNarrow ? 0.55 : 1

      const nx = pointer.active && width > 0 ? pointer.x / width - 0.5 : 0
      const ny = pointer.active && height > 0 ? pointer.y / height - 0.5 : 0

      // 1) Calm, grid-free 3D drifting orbs & parallax dust (cross-fades IN as you scroll past Hero)
      if (restFactor > 0.02) {
        const orbStrength = restFactor * (isDark ? 0.14 : 0.095)
        drawOrb(
          width * (0.14 + Math.sin(t * 0.18 + smoothScroll * 2.2) * 0.06) + nx * 28,
          height * (0.28 + Math.cos(t * 0.15 + smoothScroll * 1.8) * 0.08) + ny * 22,
          Math.max(300, width * 0.34),
          primary,
          orbStrength
        )
        drawOrb(
          width * (0.86 + Math.cos(t * 0.14 + smoothScroll * 2.5) * 0.06) - nx * 24,
          height * (0.64 + Math.sin(t * 0.17 - smoothScroll * 2.0) * 0.09) - ny * 20,
          Math.max(320, width * 0.36),
          emerald,
          orbStrength * 0.85
        )
        drawOrb(
          width * (0.52 + Math.sin(t * 0.12 - smoothScroll * 3.1) * 0.12),
          height * (0.88 - Math.cos(smoothScroll * Math.PI) * 0.16),
          Math.max(260, width * 0.28),
          primary,
          orbStrength * 0.65
        )

        // Subtle floating depth particles (no connecting lines => zero reading distraction)
        const pCount = isNarrow ? 16 : PARTICLES.length
        for (let i = 0; i < pCount; i += 1) {
          const pt = PARTICLES[i]
          if (!reducedMotion) {
            pt.x = (pt.x + pt.vx + 1) % 1
            pt.y = (pt.y + pt.vy + 1) % 1
          }
          // Subtle parallax scroll offset proportional to depth z
          const px = pt.x * width + nx * pt.z * 22
          const py = (((pt.y - smoothScroll * pt.z * 0.45) % 1) + 1) % 1 * height + ny * pt.z * 18

          let dx = 0
          let dy = 0
          let boost = 0
          if (pointer.active) {
            const diffX = px - pointer.x
            const diffY = py - pointer.y
            const distSq = diffX * diffX + diffY * diffY
            const radius = 150
            if (distSq < radius * radius && distSq > 1) {
              const force = Math.exp(-distSq / (radius * radius * 0.42))
              const dist = Math.sqrt(distSq)
              dx = (diffX / dist) * force * 16
              dy = (diffY / dist) * force * 16
              boost = force * 0.22
            }
          }

          ctx.globalAlpha = restFactor * (0.14 + pt.z * 0.18 + boost) * contrastScale
          ctx.fillStyle = pt.isSecondary ? emerald : primary
          ctx.beginPath()
          ctx.arc(px + dx, py + dy, pt.size * (0.65 + pt.z * 0.5), 0, Math.PI * 2)
          ctx.fill()
        }
      }

      // 2) Hero 3D wave lattice (vivid in Hero, smoothly fades completely away past Hero)
      if (heroFactor > 0.02) {
        const rotX = 0.58 + ny * 0.2
        const rotY = -0.18 + nx * 0.26 + Math.sin(t * 0.22) * 0.07
        const cosX = Math.cos(rotX)
        const sinX = Math.sin(rotX)
        const cosY = Math.cos(rotY)
        const sinY = Math.sin(rotY)
        const fov = Math.max(520, width * 0.52)

        const originX = isNarrow ? width * 0.52 : width * 0.62
        const originY = isNarrow ? height * 0.72 : height * 0.54
        const spanX = Math.max(760, width * 1.15)
        const spanZ = 680

        const grid: Array<Array<{ sx: number; sy: number; depth: number; hover: number }>> = []

        for (let r = 0; r < ROWS; r += 1) {
          const row: Array<{ sx: number; sy: number; depth: number; hover: number }> = []
          const rz = (r / (ROWS - 1) - 0.5) * spanZ
          for (let c = 0; c < COLS; c += 1) {
            const rx = (c / (COLS - 1) - 0.5) * spanX
            const wave =
              Math.sin(c * 0.42 + t * 0.9) * 26 +
              Math.cos(r * 0.52 - t * 0.72) * 22 +
              Math.sin((c + r) * 0.28 + t * 0.5) * 14

            const x1 = rx * cosY - rz * sinY
            const z1 = rx * sinY + rz * cosY
            const y2 = wave * cosX - z1 * sinX
            const z2 = wave * sinX + z1 * cosX + 680

            const scale = fov / Math.max(140, z2)
            const sx = originX + x1 * scale
            const sy = originY + y2 * scale

            let hover = 0
            let lift = 0
            if (pointer.active) {
              const ddx = sx - pointer.x
              const ddy = sy - pointer.y
              const distSq = ddx * ddx + ddy * ddy
              const radius = 190
              if (distSq < radius * radius) {
                hover = Math.exp(-distSq / (radius * radius * 0.38))
                lift = hover * 34
              }
            }

            row.push({ sx, sy: sy - lift, depth: z2, hover })
          }
          grid.push(row)
        }

        ctx.lineWidth = 1
        for (let r = 0; r < ROWS; r += 1) {
          for (let c = 0; c < COLS; c += 1) {
            const p = grid[r][c]
            const baseAlpha =
              Math.max(0.05, Math.min(0.24, 1 - (p.depth - 340) / 1100)) *
              heroFactor *
              contrastScale

            if (c < COLS - 1) {
              const q = grid[r][c + 1]
              const hot = Math.max(p.hover, q.hover)
              ctx.beginPath()
              ctx.strokeStyle = hot > 0.2 ? primary : ink
              ctx.globalAlpha =
                hot > 0.2
                  ? baseAlpha + hot * 0.42 * heroFactor * contrastScale
                  : baseAlpha * (isDark ? 0.9 : 0.72)
              ctx.moveTo(p.sx, p.sy)
              ctx.lineTo(q.sx, q.sy)
              ctx.stroke()
            }
            if (r < ROWS - 1) {
              const q = grid[r + 1][c]
              const hot = Math.max(p.hover, q.hover)
              ctx.beginPath()
              ctx.strokeStyle = hot > 0.2 ? primary : ink
              ctx.globalAlpha =
                hot > 0.2
                  ? baseAlpha + hot * 0.42 * heroFactor * contrastScale
                  : baseAlpha * (isDark ? 0.9 : 0.72)
              ctx.moveTo(p.sx, p.sy)
              ctx.lineTo(q.sx, q.sy)
              ctx.stroke()
            }
          }
        }

        for (let r = 0; r < ROWS; r += 1) {
          for (let c = 0; c < COLS; c += 1) {
            const p = grid[r][c]
            const isAccent = (r + c) % 7 === 0
            const rad = (isAccent ? 2.4 : 1.5) + p.hover * 3.2
            const alpha =
              (p.hover > 0.12
                ? 0.4 + p.hover * 0.55
                : Math.max(0.1, Math.min(0.42, (1 - (p.depth - 340) / 1000) * 0.5))) *
              heroFactor *
              contrastScale

            ctx.globalAlpha = alpha
            ctx.fillStyle = p.hover > 0.25 ? primary : isAccent ? emerald : primary
            ctx.beginPath()
            ctx.arc(p.sx, p.sy, rad, 0, Math.PI * 2)
            ctx.fill()
          }
        }
      }

      // Soft cursor-centered ambient tint (strictly 1:1 viewport pixel coords)
      if (pointer.active) {
        const haloAlpha = (isDark ? 0.11 : 0.075) * (0.45 + heroFactor * 0.55)
        drawOrb(pointer.x, pointer.y, 175, primary, haloAlpha)
      }

      ctx.globalAlpha = 1
    }

    const tick = () => {
      if (document.hidden) {
        rafId = 0
        return
      }
      if (pointer.active) {
        pointer.x += (pointer.tx - pointer.x) * 0.24
        pointer.y += (pointer.ty - pointer.y) * 0.24
      }
      t += 0.015
      draw()
      rafId = requestAnimationFrame(tick)
    }

    const start = () => {
      if (!reducedMotion && !document.hidden && !rafId) {
        rafId = requestAnimationFrame(tick)
      }
    }

    resize()
    draw()

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      if (!pointer.active) {
        pointer.x = event.clientX
        pointer.y = event.clientY
      }
      pointer.tx = event.clientX
      pointer.ty = event.clientY
      pointer.active = true
      start()
    }
    const onPointerLeave = () => {
      pointer.active = false
    }
    const onResize = () => {
      resize()
      draw()
    }
    const onScroll = () => {
      if (reducedMotion) draw()
    }
    const onVisibility = () => {
      if (!document.hidden) start()
    }

    window.addEventListener('resize', onResize, { passive: true })
    window.addEventListener('scroll', onScroll, { passive: true })
    document.addEventListener('visibilitychange', onVisibility)
    if (!reducedMotion) {
      window.addEventListener('pointermove', onPointerMove, { passive: true })
      document.addEventListener('pointerleave', onPointerLeave)
      start()
    }

    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('scroll', onScroll)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pointermove', onPointerMove)
      document.removeEventListener('pointerleave', onPointerLeave)
    }
  }, [enabled, isDark, reducedMotion])

  if (!enabled) {
    return null
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="print-hide pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  )
}
