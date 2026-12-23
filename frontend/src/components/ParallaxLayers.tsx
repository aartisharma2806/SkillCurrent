import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'

type ParallaxLayersProps = {
  children: ReactNode
  className?: string
  /** Base pixel travel for layer speeds (higher = clearer depth while scrolling). */
  strength?: number
}

/**
 * Multi-layer scroll parallax container modeled on Osmo Supply's
 * `data-parallax-layers` / `data-parallax-layer` pattern.
 *
 * Uses compositor-thread `translate3d` updates via rAF on scroll + resize.
 * Scales amplitude down on mobile and respects prefers-reduced-motion.
 */
export function ParallaxLayers({
  children,
  className = '',
  strength = 88,
}: ParallaxLayersProps) {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const layerNodes = Array.from(
      container.querySelectorAll<HTMLElement>('[data-parallax-layer]'),
    )
    if (layerNodes.length === 0) return

    let rafId: number | null = null

    const update = () => {
      rafId = null
      if (motionQuery.matches) {
        layerNodes.forEach((node) => {
          node.style.transform = ''
        })
        return
      }

      const rect = container.getBoundingClientRect()
      const viewH = window.innerHeight || 1
      // Map container center from entering bottom (+1) to leaving top (-1)
      const center = rect.top + rect.height / 2
      const progress = Math.max(-1, Math.min(1, (viewH / 2 - center) / (viewH * 0.58)))
      const isMobile = window.innerWidth < 768
      const amp = isMobile ? strength * 0.24 : strength

      layerNodes.forEach((node) => {
        const depth = Number(node.getAttribute('data-parallax-layer') || '1')
        const speedAttr = node.getAttribute('data-parallax-speed')
        const speed = speedAttr ? Number(speedAttr) : depth === 1 ? -0.5 : depth === 2 ? 0.22 : 0.85
        const y = progress * amp * speed
        node.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`
      })
    }

    const schedule = () => {
      if (rafId !== null) return
      rafId = window.requestAnimationFrame(update)
    }

    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule, { passive: true })
    motionQuery.addEventListener?.('change', schedule)

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      motionQuery.removeEventListener?.('change', schedule)
      layerNodes.forEach((node) => {
        node.style.transform = ''
      })
    }
  }, [strength])

  return (
    <div ref={containerRef} data-parallax-layers="" className={`relative ${className}`}>
      {children}
    </div>
  )
}
