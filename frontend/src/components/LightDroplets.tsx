import { useEffect, useRef } from 'react'

type Droplet = {
  x: number
  y: number
  length: number
  speed: number
  width: number
  alpha: number
  cyan: boolean
}

/**
 * Custom zero-dependency Light Droplets ambient canvas (original SkillCurrent implementation).
 * Renders crisp falling streaks of cyan/teal/ice light across the entire dark landing canvas.
 */
export function LightDroplets({
  count = 54,
  className = '',
}: {
  count?: number
  className?: string
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let width = 0
    let height = 0
    let dpr = 1
    let rafId: number | null = null
    let lastTime = performance.now()
    let paused = document.visibilityState === 'hidden'

    const makeDroplet = (randomY: boolean): Droplet => {
      const length = 85 + Math.random() * 145
      return {
        x: Math.random() * Math.max(1, width),
        y: randomY ? Math.random() * Math.max(1, height) : -length - Math.random() * height * 0.25,
        length,
        speed: 170 + Math.random() * 230,
        width: 1.0 + Math.random() * 1.15,
        alpha: 0.42 + Math.random() * 0.36,
        cyan: Math.random() > 0.22,
      }
    }

    let drops: Droplet[] = []

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      width = Math.max(1, rect.width)
      height = Math.max(1, rect.height)
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      if (drops.length === 0) {
        drops = Array.from({ length: count }, () => makeDroplet(true))
      }
    }

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000)
      lastTime = now
      ctx.clearRect(0, 0, width, height)

      for (let i = 0; i < drops.length; i += 1) {
        const d = drops[i]
        d.y += d.speed * dt
        if (d.y - d.length > height) {
          drops[i] = makeDroplet(false)
          continue
        }

        const grad = ctx.createLinearGradient(d.x, d.y - d.length, d.x, d.y)
        if (d.cyan) {
          grad.addColorStop(0, 'rgba(22, 199, 213, 0)')
          grad.addColorStop(0.68, `rgba(22, 199, 213, ${(d.alpha * 0.55).toFixed(3)})`)
          grad.addColorStop(1, `rgba(165, 243, 252, ${d.alpha.toFixed(3)})`)
        } else {
          grad.addColorStop(0, 'rgba(255, 255, 255, 0)')
          grad.addColorStop(0.7, `rgba(226, 232, 240, ${(d.alpha * 0.48).toFixed(3)})`)
          grad.addColorStop(1, `rgba(255, 255, 255, ${Math.min(0.92, d.alpha * 1.1).toFixed(3)})`)
        }

        ctx.beginPath()
        ctx.strokeStyle = grad
        ctx.lineWidth = d.width
        ctx.lineCap = 'round'
        ctx.moveTo(d.x, d.y - d.length)
        ctx.lineTo(d.x, d.y)
        ctx.stroke()

        // Luminous droplet head
        ctx.beginPath()
        ctx.fillStyle = d.cyan
          ? `rgba(165, 243, 252, ${(d.alpha * 0.9).toFixed(3)})`
          : `rgba(255, 255, 255, ${(d.alpha * 0.85).toFixed(3)})`
        ctx.arc(d.x, d.y, d.width * 0.85, 0, Math.PI * 2)
        ctx.fill()
      }

      if (!paused) {
        rafId = window.requestAnimationFrame(draw)
      } else {
        rafId = null
      }
    }

    const onVisibility = () => {
      paused = document.visibilityState === 'hidden'
      if (!paused && rafId === null) {
        lastTime = performance.now()
        rafId = window.requestAnimationFrame(draw)
      }
    }

    resize()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null
    observer?.observe(canvas)
    document.addEventListener('visibilitychange', onVisibility)
    if (!paused) rafId = window.requestAnimationFrame(draw)

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId)
      observer?.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [count])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
    />
  )
}
