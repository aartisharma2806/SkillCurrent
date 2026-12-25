import { useMemo, useState } from 'react'

export type RandomLetterSwapProps = {
  label: string
  className?: string
  staggerDuration?: number
  reverse?: boolean
  transition?: {
    duration?: number
    type?: 'spring' | 'tween'
  }
}

function shuffledIndices(length: number): number[] {
  const indices = Array.from({ length }, (_, idx) => idx)
  for (let i = indices.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = indices[i]
    indices[i] = indices[j]
    indices[j] = tmp
  }
  return indices
}

/**
 * Zero-dependency Random Letter Swap animation modeled on
 * @cnippet-dev's `m-random-letter-swap-1` (21st.dev).
 * Triggers on hover/focus of the element or any parent `<a>` / `<button>`.
 */
export function RandomLetterSwap({
  label,
  className = '',
  staggerDuration = 0.025,
  reverse = false,
  transition,
}: RandomLetterSwapProps) {
  const chars = useMemo(() => Array.from(label), [label])
  const [order, setOrder] = useState<number[]>(() => shuffledIndices(chars.length))

  const duration = transition?.duration ?? 0.55
  const easing =
    transition?.type === 'tween'
      ? 'cubic-bezier(0.22, 1, 0.36, 1)'
      : 'cubic-bezier(0.34, 1.35, 0.64, 1)'

  const reshuffle = () => {
    setOrder(shuffledIndices(chars.length))
  }

  return (
    <span
      className={`rls-root ${reverse ? 'rls-reverse' : ''} ${className}`}
      aria-label={label}
      onMouseEnter={reshuffle}
      onFocus={reshuffle}
    >
      {chars.map((char, index) => {
        const isSpace = char === ' '
        const delay = (order[index] ?? index) * staggerDuration
        return (
          <span
            key={`${index}-${char}`}
            aria-hidden="true"
            className="rls-slot"
            style={
              {
                '--rls-delay': `${delay.toFixed(3)}s`,
                '--rls-duration': `${duration}s`,
                '--rls-ease': easing,
              } as React.CSSProperties
            }
          >
            <span className="rls-char rls-primary">{isSpace ? '\u00A0' : char}</span>
            <span className="rls-char rls-secondary">{isSpace ? '\u00A0' : char}</span>
          </span>
        )
      })}
    </span>
  )
}

export default RandomLetterSwap
