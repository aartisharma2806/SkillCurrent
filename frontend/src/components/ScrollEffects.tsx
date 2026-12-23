import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

/**
 * Razor-thin glowing scroll progress beam along the sticky header's bottom edge.
 */
export function ScrollProgressRail() {
  const barRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const bar = barRef.current
    if (!bar) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      bar.style.transform = 'scaleX(0)'
      return
    }

    let rafId: number | null = null
    const update = () => {
      rafId = null
      const doc = document.documentElement
      const max = Math.max(1, doc.scrollHeight - window.innerHeight)
      const pct = Math.max(0, Math.min(1, window.scrollY / max))
      bar.style.transform = `scaleX(${pct.toFixed(4)})`
    }
    const schedule = () => {
      if (rafId !== null) return
      rafId = window.requestAnimationFrame(update)
    }

    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule, { passive: true })
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [])

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] overflow-hidden bg-white/[0.04]"
    >
      <div
        ref={barRef}
        className="h-full w-full origin-left bg-gradient-to-r from-[#087E83] via-[#16C7D5] to-[#A5F3FC] shadow-[0_0_12px_rgba(22,199,213,0.75)]"
        style={{ transform: 'scaleX(0)' }}
      />
    </div>
  )
}

/**
 * Resend-style 3D perspective scroll-unfold wrapper.
 * Starts gently tilted back in perspective and flattens cleanly to rotateX(0deg) scale(1)
 * as the user scrolls down toward it, with a subtle blooming teal backlight glow.
 * Wrap around ParallaxLayers safely (separate DOM nodes so transforms never collide).
 */
export function PerspectiveReveal({
  children,
  className = '',
  tiltDeg = 18,
  initialScale = 0.93,
}: {
  children: ReactNode
  className?: string
  tiltDeg?: number
  initialScale?: number
}) {
  const outerRef = useRef<HTMLDivElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)
  const glowRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const outer = outerRef.current
    const inner = innerRef.current
    if (!outer || !inner) return

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    let rafId: number | null = null

    const update = () => {
      rafId = null
      if (motionQuery.matches) {
        inner.style.transform = ''
        inner.style.opacity = '1'
        if (glowRef.current) glowRef.current.style.opacity = '0.5'
        return
      }

      const rect = outer.getBoundingClientRect()
      const vh = window.innerHeight || 1
      // Progress: 0 when top is near bottom of viewport -> 1 when comfortably in view
      const raw = (vh * 0.96 - rect.top) / (vh * 0.68)
      const p = Math.max(0, Math.min(1, raw))
      // Smooth ease-out curve
      const eased = 1 - Math.pow(1 - p, 2.4)

      const rotateX = tiltDeg * (1 - eased)
      const scale = initialScale + (1 - initialScale) * eased
      const translateY = 30 * (1 - eased)
      const opacity = 0.45 + 0.55 * eased

      inner.style.transform = `rotateX(${rotateX.toFixed(2)}deg) translate3d(0, ${translateY.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`
      inner.style.opacity = opacity.toFixed(3)
      if (glowRef.current) {
        glowRef.current.style.opacity = (0.18 + 0.68 * eased).toFixed(3)
        glowRef.current.style.transform = `scale(${(0.86 + 0.16 * eased).toFixed(3)})`
      }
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
      inner.style.transform = ''
      inner.style.opacity = ''
    }
  }, [tiltDeg, initialScale])

  return (
    <div
      ref={outerRef}
      className={`relative ${className}`}
      style={{ perspective: '1300px' }}
    >
      {/* Ambient scroll-blooming cyan/teal backlight */}
      <div
        ref={glowRef}
        aria-hidden="true"
        className="pointer-events-none absolute -inset-6 -z-10 rounded-[36px] bg-[radial-gradient(ellipse_70%_60%_at_50%_42%,rgba(22,199,213,0.22),rgba(8,126,131,0.1)_48%,transparent_76%)] blur-2xl"
        style={{ opacity: 0.35 }}
      />
      <div
        ref={innerRef}
        style={{ transformStyle: 'preserve-3d', willChange: 'transform, opacity' }}
      >
        {children}
      </div>
    </div>
  )
}

/**
 * Resend-style silky scroll-into-view reveal (upward glide + subtle fade + optional soft de-blur).
 * Triggers once per element when it enters the viewport.
 */
export function ScrollReveal({
  children,
  delayMs = 0,
  yOffset = 24,
  blur = false,
  className = '',
}: {
  children: ReactNode
  delayMs?: number
  yOffset?: number
  blur?: boolean
  className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setVisible(true)
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { threshold: 0.14, rootMargin: '0px 0px -6% 0px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <div
      ref={ref}
      className={`scroll-reveal ${className}`}
      data-visible={visible ? 'true' : 'false'}
      style={{
        transitionDelay: `${delayMs}ms`,
        ['--sr-y' as string]: `${yOffset}px`,
        ['--sr-blur' as string]: blur ? '6px' : '0px',
      }}
    >
      {children}
    </div>
  )
}

/**
 * Resend-style luminous horizon divider line between dark sections.
 */
export function HorizonDivider() {
  return (
    <div aria-hidden="true" className="relative h-px w-full bg-white/[0.06]">
      <div className="mx-auto h-px w-[min(78%,920px)] bg-gradient-to-r from-transparent via-[#16C7D5]/55 to-transparent" />
      <div className="pointer-events-none absolute left-1/2 top-0 h-16 w-[min(56%,620px)] -translate-x-1/2 bg-[radial-gradient(ellipse_55%_100%_at_50%_0%,rgba(22,199,213,0.14),transparent_78%)]" />
    </div>
  )
}
