import { useEffect, useMemo, useRef } from 'react'

export type ElasticLetteringProps = {
  text: string
  className?: string
  /** Subtle continuous ambient elastic wave until unmount (page change). */
  continuous?: boolean
  /** Accent color letters briefly blend toward when stretched. */
  stretchColor?: string
}

type NodeState = {
  x: number
  y: number
  vx: number
  vy: number
}

/**
 * Custom zero-dependency Elastic Lettering headline (original SkillCurrent
 * implementation tuned to the mineral-teal / cyan palette).
 * - Grab, stretch, and fling any part of the headline like an elastic band.
 * - Neighboring letters follow with Gaussian falloff and spring recoil.
 * - Runs a gentle continuous elastic ripple while mounted (`continuous`).
 * - Respects `prefers-reduced-motion: reduce` and pauses on hidden tabs.
 */
export function ElasticLettering({
  text,
  className = '',
  continuous = true,
  stretchColor = '#67E8F9',
}: ElasticLetteringProps) {
  const containerRef = useRef<HTMLSpanElement>(null)
  const letterRefs = useRef<Array<HTMLSpanElement | null>>([])

  const words = useMemo(() => {
    const tokens = text.split(/(\s+)/)
    let runningIndex = 0
    return tokens.map((token, tokenIndex) => {
      if (token.trim() === '') {
        return { isSpace: true as const, value: token, key: `s-${tokenIndex}`, chars: [] }
      }
      const chars = Array.from(token).map((ch) => {
        const idx = runningIndex
        runningIndex += 1
        return { ch, idx }
      })
      return { isSpace: false as const, value: token, key: `w-${tokenIndex}`, chars }
    })
  }, [text])

  const charCount = useMemo(() => Array.from(text.replace(/\s+/g, '')).length, [text])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const states: NodeState[] = Array.from({ length: charCount }, () => ({
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
    }))

    let dragIndex = -1
    let dragStartX = 0
    let dragStartY = 0
    let dragDx = 0
    let dragDy = 0
    let lastPointerX = 0
    let lastPointerY = 0
    let releaseVx = 0
    let releaseVy = 0
    let activePointerId: number | null = null
    let rafId: number | null = null
    let lastTime = performance.now()
    let elapsed = 0
    let nextPluck = 2.6

    const findNearestIndex = (clientX: number, clientY: number): number => {
      let best = 0
      let bestDist = Infinity
      for (let i = 0; i < charCount; i += 1) {
        const el = letterRefs.current[i]
        if (!el) continue
        const rect = el.getBoundingClientRect()
        const cx = rect.left + rect.width / 2
        const cy = rect.top + rect.height / 2
        const d = Math.hypot(clientX - cx, clientY - cy)
        if (d < bestDist) {
          bestDist = d
          best = i
        }
      }
      return best
    }

    const step = (now: number) => {
      const dt = Math.min(0.032, (now - lastTime) / 1000)
      lastTime = now
      elapsed += dt

      // Periodic subtle elastic pluck keeps the headline continuously alive when idle.
      if (continuous && dragIndex === -1 && elapsed >= nextPluck) {
        nextPluck = elapsed + 3.2
        const center = Math.floor(Math.random() * Math.max(1, charCount))
        for (let i = 0; i < charCount; i += 1) {
          const dist = Math.abs(i - center)
          const falloff = Math.exp(-(dist * dist) / 10)
          states[i].vy -= 210 * falloff
        }
      }

      const stiffness = 170
      const damping = 9.5

      for (let i = 0; i < charCount; i += 1) {
        const s = states[i]
        let targetX = 0
        let targetY = 0

        if (dragIndex !== -1) {
          const dist = Math.abs(i - dragIndex)
          const falloff = Math.exp(-(dist * dist) / 9.5)
          targetX = dragDx * falloff
          targetY = dragDy * falloff
        } else if (continuous) {
          targetY = Math.sin(elapsed * 2.4 - i * 0.34) * 4.5
          targetX = Math.cos(elapsed * 1.4 - i * 0.22) * 1.1
        }

        const ax = (targetX - s.x) * stiffness - s.vx * damping
        const ay = (targetY - s.y) * stiffness - s.vy * damping
        s.vx += ax * dt
        s.vy += ay * dt
        s.x += s.vx * dt
        s.y += s.vy * dt

        // Neighbor coupling for rubber-band continuity.
        if (dragIndex === -1 && i > 0) {
          const pull = (states[i - 1].y - s.y) * 14 * dt
          s.vy += pull
        }

        const el = letterRefs.current[i]
        if (!el) continue
        const displacement = Math.hypot(s.x, s.y)
        const stretchY = 1 + Math.min(0.45, Math.abs(s.y) * 0.0085 + Math.abs(s.vy) * 0.00055)
        const squashX = 1 / Math.sqrt(stretchY)
        const tilt = Math.max(-22, Math.min(22, s.x * 0.16 + s.vx * 0.015))
        el.style.transform = `translate3d(${s.x.toFixed(2)}px, ${s.y.toFixed(2)}px, 0) rotate(${tilt.toFixed(2)}deg) scale(${squashX.toFixed(3)}, ${stretchY.toFixed(3)})`

        const blend = Math.min(1, displacement / 26)
        if (blend > 0.22) {
          el.style.color = `color-mix(in srgb, ${stretchColor} ${(blend * 85).toFixed(0)}%, currentColor)`
        } else {
          el.style.color = ''
        }
      }

      if (document.visibilityState === 'visible') {
        rafId = window.requestAnimationFrame(step)
      } else {
        rafId = null
      }
    }

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0 && event.pointerType === 'mouse') return
      activePointerId = event.pointerId
      container.setPointerCapture(event.pointerId)
      dragIndex = findNearestIndex(event.clientX, event.clientY)
      dragStartX = event.clientX
      dragStartY = event.clientY
      lastPointerX = event.clientX
      lastPointerY = event.clientY
      dragDx = 0
      dragDy = 0
      releaseVx = 0
      releaseVy = 0
    }

    const onPointerMove = (event: PointerEvent) => {
      if (activePointerId !== event.pointerId || dragIndex === -1) return
      const clampRange = 95
      const rawDx = event.clientX - dragStartX
      const rawDy = event.clientY - dragStartY
      // Soft rubber-band resistance beyond comfortable pull radius
      dragDx = clampRange * Math.tanh(rawDx / clampRange)
      dragDy = clampRange * Math.tanh(rawDy / clampRange)
      releaseVx = Math.max(-900, Math.min(900, (event.clientX - lastPointerX) * 28))
      releaseVy = Math.max(-900, Math.min(900, (event.clientY - lastPointerY) * 28))
      lastPointerX = event.clientX
      lastPointerY = event.clientY
    }

    const releaseDrag = (event: PointerEvent) => {
      if (activePointerId !== event.pointerId) return
      if (dragIndex !== -1) {
        for (let i = 0; i < charCount; i += 1) {
          const dist = Math.abs(i - dragIndex)
          const falloff = Math.exp(-(dist * dist) / 9.5)
          states[i].vx += releaseVx * falloff
          states[i].vy += releaseVy * falloff
        }
      }
      dragIndex = -1
      dragDx = 0
      dragDy = 0
      activePointerId = null
      try {
        container.releasePointerCapture(event.pointerId)
      } catch {
        // Ignore if capture was already lost.
      }
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && rafId === null) {
        lastTime = performance.now()
        rafId = window.requestAnimationFrame(step)
      }
    }

    container.addEventListener('pointerdown', onPointerDown)
    container.addEventListener('pointermove', onPointerMove)
    container.addEventListener('pointerup', releaseDrag)
    container.addEventListener('pointercancel', releaseDrag)
    document.addEventListener('visibilitychange', onVisibility)

    lastTime = performance.now()
    rafId = window.requestAnimationFrame(step)

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId)
      container.removeEventListener('pointerdown', onPointerDown)
      container.removeEventListener('pointermove', onPointerMove)
      container.removeEventListener('pointerup', releaseDrag)
      container.removeEventListener('pointercancel', releaseDrag)
      document.removeEventListener('visibilitychange', onVisibility)
      for (let i = 0; i < charCount; i += 1) {
        const el = letterRefs.current[i]
        if (el) {
          el.style.transform = ''
          el.style.color = ''
        }
      }
    }
  }, [charCount, continuous, stretchColor])

  return (
    <span
      ref={containerRef}
      aria-label={text}
      className={`inline-block cursor-grab select-none touch-none active:cursor-grabbing ${className}`}
    >
      <span aria-hidden="true">
        {words.map((word) =>
          word.isSpace ? (
            <span key={word.key}>{word.value}</span>
          ) : (
            <span key={word.key} className="inline-block whitespace-nowrap">
              {word.chars.map(({ ch, idx }) => (
                <span
                  key={idx}
                  ref={(el) => {
                    letterRefs.current[idx] = el
                  }}
                  className="inline-block will-change-transform"
                  style={{ transformOrigin: '50% 60%' }}
                >
                  {ch}
                </span>
              ))}
            </span>
          ),
        )}
      </span>
    </span>
  )
}
