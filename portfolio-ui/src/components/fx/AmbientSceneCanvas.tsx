import { useEffect, useRef } from 'react'
import { useReducedMotion } from '@/hooks/useReducedMotion'

interface AmbientSceneCanvasProps {
  enabled: boolean
  isDark: boolean
}

interface ConstellationNode {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  size: number
  isAccent: boolean
}

function makeConstellationNodes(count: number): ConstellationNode[] {
  const list: ConstellationNode[] = []
  let seed = 8831
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let i = 0; i < count; i += 1) {
    // Bias slightly toward outer margins so center prose stays ultra-quiet
    const rawX = rand()
    const x = i % 3 === 0 ? rawX : rawX < 0.5 ? rawX * 0.62 : 0.69 + (rawX - 0.5) * 0.62
    list.push({
      x,
      y: rand(),
      z: 0.3 + rand() * 0.7,
      vx: (rand() - 0.5) * 0.00014,
      vy: (rand() - 0.5) * 0.0001,
      size: 1.4 + rand() * 1.6,
      isAccent: rand() > 0.65,
    })
  }
  return list
}

const CONSTELLATION_NODES = makeConstellationNodes(28)

/**
 * Single fixed full-viewport ambient canvas:
 * - Hero viewport: cursor-reactive 3D wave lattice.
 * - Rest of page: zero horizontal lines, zero grid, zero bright color blobs.
 *   Instead, calm off-screen concentric hairline arcs sweep softly along the side
 *   margins while sparse parallax nodes form delicate hairlines only near the cursor.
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
        primary: style.getPropertyValue('--primary').trim() || (isDark ? '#60a5fa' : '#2d3fe0'),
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

      // Hero lattice dissolves cleanly into flowing hairline ribbons past ~68% viewport height
      const heroFactor = Math.max(0, 1 - Math.min(1, window.scrollY / Math.max(380, height * 0.68)))
      const restFactor = 1 - heroFactor
      const isNarrow = width < 768
      const contrastScale = isNarrow ? 0.65 : 1

      const nx = pointer.active && width > 0 ? pointer.x / width - 0.5 : 0
      const ny = pointer.active && height > 0 ? pointer.y / height - 0.5 : 0

      // 1) Calm off-screen concentric hairline arcs (curved diagonal geometry — never horizontal!)
      const arcFade = restFactor * contrastScale
      if (arcFade > 0.03) {
        const ringGap = isNarrow ? 54 : 68
        const baseShift = smoothScroll * 95
        const drawArcCluster = (
          cx: number,
          cy: number,
          startAngle: number,
          endAngle: number,
          rings: number,
          accentIdx: number
        ) => {
          for (let k = 0; k < rings; k += 1) {
            const radius = (isNarrow ? 190 : 300) + k * ringGap + (Math.sin(t * 0.18 + k * 0.6) * 4)
            const isAccent = k === accentIdx
            ctx.beginPath()
            ctx.strokeStyle = isAccent ? primary : ink
            ctx.lineWidth = isAccent ? 1.05 : 0.75
            ctx.globalAlpha =
              (isDark
                ? isAccent
                  ? 0.2
                  : 0.095 - k * 0.008
                : isAccent
                  ? 0.16
                  : 0.075 - k * 0.007) * arcFade
            ctx.arc(cx + nx * (10 + k * 2), cy + ny * (8 + k * 2), radius, startAngle, endAngle)
            ctx.stroke()
          }
        }

        // Upper-right curved drafting arcs (sweep downward-left without crossing card headers horizontally)
        drawArcCluster(
          width + (isNarrow ? 130 : 210),
          height * 0.24 - baseShift * 0.45,
          Math.PI * 0.56,
          Math.PI * 1.18,
          isNarrow ? 4 : 6,
          2
        )
        // Lower-left curved drafting arcs (mirror balance — quiet, architectural)
        drawArcCluster(
          -(isNarrow ? 130 : 210),
          height * 0.8 + baseShift * 0.35,
          -Math.PI * 0.46,
          Math.PI * 0.18,
          isNarrow ? 4 : 6,
          1
        )

        // Sparse floating parallax nodes (form delicate connecting hairlines ONLY near the cursor)
        const nCount = isNarrow ? 14 : CONSTELLATION_NODES.length
        const activePts: Array<{ x: number; y: number; distSq: number; color: string; r: number }> = []
        const linkRadius = 175
        const linkRadiusSq = linkRadius * linkRadius

        for (let i = 0; i < nCount; i += 1) {
          const node = CONSTELLATION_NODES[i]
          if (!reducedMotion) {
            node.x = (node.x + node.vx + 1) % 1
            node.y = (node.y + node.vy + 1) % 1
          }
          const px = node.x * width + nx * node.z * 20
          const py = ((((node.y - smoothScroll * node.z * 0.32) % 1) + 1) % 1) * height + ny * node.z * 16
          const color = node.isAccent ? emerald : primary

          let dSq = Infinity
          let near = 0
          if (pointer.active) {
            const dx = px - pointer.x
            const dy = py - pointer.y
            dSq = dx * dx + dy * dy
            if (dSq < linkRadiusSq) {
              near = Math.exp(-dSq / (linkRadiusSq * 0.42))
              activePts.push({ x: px, y: py, distSq: dSq, color, r: node.size })
            }
          }

          ctx.globalAlpha = (isDark ? 0.2 : 0.16) * arcFade * (0.55 + node.z * 0.45) + near * 0.45
          ctx.fillStyle = color
          ctx.beginPath()
          ctx.arc(px, py, node.size + near * 1.4, 0, Math.PI * 2)
          ctx.fill()
        }

        // Whisper-soft interactive hairlines connecting nearby nodes solely around the pointer
        if (pointer.active && activePts.length > 0) {
          ctx.lineWidth = 0.8
          for (let i = 0; i < activePts.length; i += 1) {
            const a = activePts[i]
            const cursorRatio = 1 - Math.sqrt(a.distSq) / linkRadius
            ctx.beginPath()
            ctx.strokeStyle = primary
            ctx.globalAlpha = (isDark ? 0.22 : 0.18) * cursorRatio * arcFade
            ctx.moveTo(pointer.x, pointer.y)
            ctx.lineTo(a.x, a.y)
            ctx.stroke()

            for (let j = i + 1; j < activePts.length; j += 1) {
              const b = activePts[j]
              const dx = a.x - b.x
              const dy = a.y - b.y
              const pairSq = dx * dx + dy * dy
              if (pairSq < 150 * 150) {
                const pairRatio = 1 - Math.sqrt(pairSq) / 150
                ctx.beginPath()
                ctx.strokeStyle = ink
                ctx.globalAlpha = (isDark ? 0.14 : 0.11) * pairRatio * arcFade
                ctx.moveTo(a.x, a.y)
                ctx.lineTo(b.x, b.y)
                ctx.stroke()
              }
            }
          }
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

      // Ultra-soft cursor backlight only in Hero lattice (zero distracting glow over body copy)
      if (pointer.active && heroFactor > 0.05) {
        drawOrb(pointer.x, pointer.y, 190, primary, (isDark ? 0.1 : 0.065) * heroFactor)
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
