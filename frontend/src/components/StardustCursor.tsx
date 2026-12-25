import { useEffect, useRef, useState } from 'react'

type Dust = {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  life: number
  maxLife: number
  phase: number
  swirl: number
  color: string
  halo: boolean
}

const COLORS = ['#67E8F9', '#16C7D5', '#0B6B6B', '#087E83', '#BAE6FD', '#94A3B8']
const MAX_PARTICLES = 260

/**
 * Custom zero-dependency Stardust Cursor (original SkillCurrent implementation
 * tuned to the mineral-teal / cyan palette).
 * - Fine dust carried along a curled fluid wake behind the cursor.
 * - Radial vortex mushroom puff on click (`pointerdown`).
 * - Fine-pointer desktop only, DPR-capped canvas, sleeps RAF when idle.
 */
export function StardustCursor() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [enabled, setEnabled] = useState(false)

  useEffect(() => {
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)')
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setEnabled(finePointer.matches && !reduceMotion.matches)
    update()
    finePointer.addEventListener('change', update)
    reduceMotion.addEventListener('change', update)
    return () => {
      finePointer.removeEventListener('change', update)
      reduceMotion.removeEventListener('change', update)
    }
  }, [])

  useEffect(() => {
    if (!enabled) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let width = window.innerWidth
    let height = window.innerHeight
    let dpr = Math.min(window.devicePixelRatio || 1, 2)
    let rafId: number | null = null
    let lastTime = performance.now()
    let prevX: number | null = null
    let prevY: number | null = null
    const particles: Dust[] = []

    const resize = () => {
      width = Math.max(1, window.innerWidth)
      height = Math.max(1, window.innerHeight)
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    const pushDust = (d: Dust) => {
      if (particles.length >= MAX_PARTICLES) particles.shift()
      particles.push(d)
    }

    const spawnWake = (x: number, y: number, vx: number, vy: number, count: number) => {
      const speed = Math.hypot(vx, vy)
      for (let i = 0; i < count; i += 1) {
        const spread = (Math.random() - 0.5) * 14
        const perpX = speed > 0.1 ? -vy / speed : 0
        const perpY = speed > 0.1 ? vx / speed : 0
        const side = (Math.random() - 0.5) * 2
        pushDust({
          x: x + perpX * spread * 0.45 + (Math.random() - 0.5) * 5,
          y: y + perpY * spread * 0.45 + (Math.random() - 0.5) * 5,
          vx: vx * (0.12 + Math.random() * 0.18) + perpX * side * (12 + Math.random() * 24),
          vy: vy * (0.12 + Math.random() * 0.18) + perpY * side * (12 + Math.random() * 24) - 8 - Math.random() * 16,
          size: 0.9 + Math.random() * 1.7,
          life: 0,
          maxLife: 0.55 + Math.random() * 0.65,
          phase: Math.random() * Math.PI * 2,
          swirl: (Math.random() - 0.5) * 42,
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
          halo: Math.random() > 0.62,
        })
      }
    }

    const spawnMushroomPuff = (x: number, y: number) => {
      // Upper vortex crown puff curling outward & slightly upward
      const crownCount = 26
      for (let i = 0; i < crownCount; i += 1) {
        const frac = i / (crownCount - 1)
        const angle = -Math.PI + frac * Math.PI * 2
        const speed = 55 + Math.random() * 75
        const flattenY = 0.58 + Math.random() * 0.25
        pushDust({
          x: x + Math.cos(angle) * 4,
          y: y - 4 + Math.sin(angle) * 3,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed * flattenY - 38 - Math.random() * 26,
          size: 1.1 + Math.random() * 2.0,
          life: 0,
          maxLife: 0.72 + Math.random() * 0.58,
          phase: Math.random() * Math.PI * 2,
          swirl: Math.cos(angle) * 36,
          color: i % 3 === 0 ? '#BAE6FD' : i % 2 === 0 ? '#67E8F9' : '#16C7D5',
          halo: i % 2 === 0,
        })
      }

      // Soft inner rising stem of fine dust
      for (let i = 0; i < 10; i += 1) {
        pushDust({
          x: x + (Math.random() - 0.5) * 10,
          y: y + Math.random() * 6,
          vx: (Math.random() - 0.5) * 20,
          vy: -24 - Math.random() * 44,
          size: 1.0 + Math.random() * 1.4,
          life: 0,
          maxLife: 0.6 + Math.random() * 0.45,
          phase: Math.random() * Math.PI * 2,
          swirl: (Math.random() - 0.5) * 18,
          color: COLORS[i % COLORS.length],
          halo: true,
        })
      }
    }

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000)
      lastTime = now
      ctx.clearRect(0, 0, width, height)

      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i]
        p.life += dt
        if (p.life >= p.maxLife) {
          particles.splice(i, 1)
          continue
        }

        const progress = p.life / p.maxLife
        // Subtle fluid curl drift + viscous drag
        p.vx += Math.sin(p.phase + progress * 6.2) * p.swirl * dt
        p.vy += Math.cos(p.phase + progress * 5.0) * (p.swirl * 0.45) * dt
        const drag = Math.pow(0.24, dt)
        p.vx *= drag
        p.vy *= drag
        p.x += p.vx * dt
        p.y += p.vy * dt

        // Soft fade-in then smooth long tail fade-out
        const fade = progress < 0.12 ? progress / 0.12 : Math.pow(1 - (progress - 0.12) / 0.88, 1.55)
        const radius = p.size * (1 - progress * 0.25)

        if (p.halo) {
          ctx.globalAlpha = fade * 0.22
          ctx.fillStyle = p.color
          ctx.beginPath()
          ctx.arc(p.x, p.y, radius * 2.5, 0, Math.PI * 2)
          ctx.fill()
        }

        ctx.globalAlpha = fade * 0.82
        ctx.fillStyle = p.color
        ctx.beginPath()
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1

      if (particles.length > 0 && document.visibilityState === 'visible') {
        rafId = window.requestAnimationFrame(draw)
      } else {
        rafId = null
      }
    }

    const wake = () => {
      if (rafId === null && document.visibilityState === 'visible') {
        lastTime = performance.now()
        rafId = window.requestAnimationFrame(draw)
      }
    }

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      const x = event.clientX
      const y = event.clientY
      if (prevX === null || prevY === null) {
        prevX = x
        prevY = y
        spawnWake(x, y, 0, 0, 2)
        wake()
        return
      }
      const dx = x - prevX
      const dy = y - prevY
      const dist = Math.hypot(dx, dy)
      if (dist < 1.5) return

      const steps = Math.min(4, Math.max(1, Math.floor(dist / 10)))
      const vx = Math.max(-240, Math.min(240, dx * 6))
      const vy = Math.max(-240, Math.min(240, dy * 6))
      for (let s = 1; s <= steps; s += 1) {
        const t = s / steps
        spawnWake(prevX + dx * t, prevY + dy * t, vx, vy, dist > 16 ? 2 : 1)
      }
      prevX = x
      prevY = y
      wake()
    }

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      spawnMushroomPuff(event.clientX, event.clientY)
      wake()
    }

    const onLeaveWindow = (event: MouseEvent) => {
      if (!event.relatedTarget) {
        prevX = null
        prevY = null
      }
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && particles.length > 0) wake()
    }

    resize()
    window.addEventListener('resize', resize, { passive: true })
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('pointerdown', onPointerDown, { passive: true })
    document.addEventListener('mouseout', onLeaveWindow)
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId)
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('mouseout', onLeaveWindow)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [enabled])

  if (!enabled) return null

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[90] h-full w-full"
    />
  )
}
