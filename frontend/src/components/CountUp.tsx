import { useEffect, useRef, useState } from 'react'

type CountUpProps = {
  value: number | null | undefined
  decimals?: number
  durationMs?: number
  suffix?: string
}

/**
 * Subtle viewport-triggered count-up for real API figures.
 * Renders the exact target value immediately under reduced motion.
 */
export function CountUp({
  value,
  decimals = 0,
  durationMs = 850,
  suffix = '',
}: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null)
  const [display, setDisplay] = useState<number>(0)
  const startedRef = useRef(false)

  useEffect(() => {
    if (value === null || value === undefined || Number.isNaN(value)) return
    const el = ref.current
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (reduced || !el) {
      setDisplay(value)
      return
    }

    const animate = () => {
      if (startedRef.current) return
      startedRef.current = true
      const start = performance.now()
      const from = 0
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / durationMs)
        const eased = 1 - Math.pow(1 - t, 3)
        setDisplay(from + (value - from) * eased)
        if (t < 1) {
          requestAnimationFrame(step)
        } else {
          setDisplay(value)
        }
      }
      requestAnimationFrame(step)
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          animate()
          observer.disconnect()
        }
      },
      { threshold: 0.2 },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [value, durationMs])

  if (value === null || value === undefined) {
    return <span ref={ref}>—</span>
  }

  const formatted =
    decimals > 0
      ? display.toFixed(decimals)
      : Math.round(display).toLocaleString()

  return (
    <span ref={ref} className="tabular-nums">
      {formatted}
      {suffix}
    </span>
  )
}
