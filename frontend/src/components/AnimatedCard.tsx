import { useRef } from 'react'
import type { ReactNode } from 'react'

type AnimatedCardProps = {
  children: ReactNode
  onClick?: () => void
  /** Position in list for subtle staggered mount reveal (capped cleanly). */
  index?: number
  className?: string
  ariaLabel?: string
  /** Render as "div" when the card itself contains links or nested controls. */
  as?: 'button' | 'div'
}

/**
 * Interactive card inspired by 21st.dev animated card patterns:
 * - Cursor-tracking hairline spotlight via CSS variables (--mx, --my)
 * - Subtle lift on hover, tactile press state, and staggered entrance
 * - Zero extra runtime dependencies; respects prefers-reduced-motion
 */
export function AnimatedCard({
  children,
  onClick,
  index = 0,
  className = '',
  ariaLabel,
  as = 'button',
}: AnimatedCardProps) {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const divRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<number | null>(null)

  const handlePointerMove = (event: React.PointerEvent<HTMLElement>) => {
    const el = as === 'div' ? divRef.current : buttonRef.current
    if (!el || event.pointerType !== 'mouse') return
    const clientX = event.clientX
    const clientY = event.clientY
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
    frameRef.current = requestAnimationFrame(() => {
      const rect = el.getBoundingClientRect()
      const x = clientX - rect.left
      const y = clientY - rect.top
      el.style.setProperty('--mx', `${x}px`)
      el.style.setProperty('--my', `${y}px`)
    })
  }

  const handlePointerLeave = () => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current)
      frameRef.current = null
    }
  }

  const delayMs = Math.min(index, 11) * 32
  const sharedClassName = `animated-card group relative flex w-full flex-col overflow-hidden rounded-xl border border-line bg-surface p-5 text-left shadow-sheet focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ${
    as === 'button' ? 'cursor-pointer' : ''
  } ${className}`

  const inner = (
    <>
      <span
        aria-hidden="true"
        className="animated-card-glow pointer-events-none absolute inset-0 rounded-[inherit]"
      />
      <span
        aria-hidden="true"
        className="animated-card-ring pointer-events-none absolute inset-0 rounded-[inherit]"
      />
      <div className="relative z-10 flex h-full w-full flex-col">{children}</div>
    </>
  )

  if (as === 'div') {
    return (
      <div
        ref={divRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        style={{ animationDelay: `${delayMs}ms` }}
        className={sharedClassName}
      >
        {inner}
      </div>
    )
  }

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onClick}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      aria-label={ariaLabel}
      style={{ animationDelay: `${delayMs}ms` }}
      className={sharedClassName}
    >
      {inner}
    </button>
  )
}
