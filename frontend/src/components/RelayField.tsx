import { useEffect, useRef } from 'react'

/**
 * Lightweight canvas character field inspired by Relay's interactive ASCII field.
 * Renders calm monochrome dots/glyphs that softly brighten in SkillCurrent cyan-teal
 * near the cursor. Stays static and low-power under prefers-reduced-motion.
 */
export function RelayField({ className = '' }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const glyphs = ['·', '.', '+', ':', '·', '·', '.', ' ']
    const spacing = 30
    let width = 0
    let height = 0
    let pointerX = -999
    let pointerY = -999
    let rafId: number | null = null

    const draw = () => {
      rafId = null
      ctx.clearRect(0, 0, width, height)
      ctx.font = '500 12px ui-monospace, SFMono-Regular, Menlo, monospace'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'

      const cols = Math.ceil(width / spacing)
      const rows = Math.ceil(height / spacing)
      const radius = 190

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = c * spacing + spacing / 2
          const y = r * spacing + spacing / 2
          const glyph = glyphs[(r * 7 + c * 13) % glyphs.length]
          if (glyph === ' ') continue

          const dx = x - pointerX
          const dy = y - pointerY
          const dist = Math.hypot(dx, dy)
          const glow = reduced || dist > radius ? 0 : Math.pow(1 - dist / radius, 1.8)

          if (glow > 0.04) {
            ctx.fillStyle = `rgba(22, 199, 213, ${(0.14 + glow * 0.48).toFixed(3)})`
            ctx.fillText(glow > 0.42 ? '+' : glyph, x, y)
          } else {
            ctx.fillStyle = 'rgba(148, 163, 184, 0.14)'
            ctx.fillText(glyph, x, y)
          }
        }
      }
    }

    const resize = () => {
      const parent = canvas.parentElement
      if (!parent) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = parent.clientWidth
      height = parent.clientHeight
      canvas.width = Math.max(1, Math.floor(width * dpr))
      canvas.height = Math.max(1, Math.floor(height * dpr))
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      draw()
    }

    const onPointerMove = (event: PointerEvent) => {
      if (reduced || event.pointerType !== 'mouse') return
      const rect = canvas.getBoundingClientRect()
      pointerX = event.clientX - rect.left
      pointerY = event.clientY - rect.top
      if (rafId === null) rafId = window.requestAnimationFrame(draw)
    }

    const onPointerLeave = () => {
      pointerX = -999
      pointerY = -999
      if (rafId === null) rafId = window.requestAnimationFrame(draw)
    }

    resize()
    window.addEventListener('resize', resize, { passive: true })
    const parent = canvas.parentElement
    parent?.addEventListener('pointermove', onPointerMove, { passive: true })
    parent?.addEventListener('pointerleave', onPointerLeave, { passive: true })

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId)
      window.removeEventListener('resize', resize)
      parent?.removeEventListener('pointermove', onPointerMove)
      parent?.removeEventListener('pointerleave', onPointerLeave)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
    />
  )
}
