import { useEffect, useState } from 'react'

export type CipherRevealProps = {
  text: string
  /** Milliseconds between each scramble/decode tick. */
  stepMs?: number
  /** Pause in ms showing the decoded text before re-scrambling when loop is true. */
  holdMs?: number
  /** Continuously loop scramble -> decode until unmount (page change). */
  loop?: boolean
  /** CSS class for scrambled characters while decoding. */
  cipherClassName?: string
  /** Optional class for wrapper span. */
  className?: string
}

const UPPER_GLYPHS = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#$%&*'
const LOWER_GLYPHS = 'abcdefghijkmnopqrstuvwxyz0123456789*+-/'

function pickGlyph(source: string): string {
  const pool = source === source.toUpperCase() ? UPPER_GLYPHS : LOWER_GLYPHS
  return pool[Math.floor(Math.random() * pool.length)]
}

/**
 * Custom zero-dependency Cipher Reveal headline (original SkillCurrent
 * implementation tuned to the teal/cyan palette).
 * - Decodes left-to-right out of scrambled glyphs.
 * - Loops continuously while mounted when `loop` is true, pausing on hidden tabs.
 * - Respects `prefers-reduced-motion: reduce` and keeps clean `aria-label`.
 */
export function CipherReveal({
  text,
  stepMs = 42,
  holdMs = 2200,
  loop = true,
  cipherClassName = 'text-[#67E8F9]/65',
  className = '',
}: CipherRevealProps) {
  const [frame, setFrame] = useState<{ chars: string[]; revealed: number }>(() => ({
    chars: Array.from(text),
    revealed: text.length,
  }))

  useEffect(() => {
    const source = Array.from(text)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setFrame({ chars: source, revealed: source.length })
      return
    }

    let cancelled = false
    let intervalId: number | null = null
    let holdTimerId: number | null = null

    const clearTimers = () => {
      if (intervalId !== null) {
        window.clearInterval(intervalId)
        intervalId = null
      }
      if (holdTimerId !== null) {
        window.clearTimeout(holdTimerId)
        holdTimerId = null
      }
    }

    const startCycle = () => {
      if (cancelled || document.visibilityState === 'hidden') return
      clearTimers()
      let cursor = 0
      let subTick = 0

      intervalId = window.setInterval(() => {
        if (cancelled) return
        if (document.visibilityState === 'hidden') {
          clearTimers()
          return
        }

        const nextChars = source.map((ch, idx) => {
          if (ch === ' ' || ch === '.' || ch === ',' || ch === '·' || ch === '—') return ch
          if (idx < cursor) return ch
          return pickGlyph(ch)
        })

        setFrame({ chars: nextChars, revealed: cursor })

        subTick += 1
        // Advance decode front smoothly so each character scrambles briefly before locking.
        if (subTick % 2 === 0) {
          cursor += 1
        }

        if (cursor > source.length) {
          clearTimers()
          setFrame({ chars: source, revealed: source.length })
          if (loop && !cancelled) {
            holdTimerId = window.setTimeout(startCycle, holdMs)
          }
        }
      }, stepMs)
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && !cancelled && intervalId === null && holdTimerId === null) {
        startCycle()
      }
    }

    startCycle()
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      cancelled = true
      clearTimers()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [text, stepMs, holdMs, loop])

  return (
    <span className={`inline ${className}`} aria-label={text}>
      <span aria-hidden="true">
        {frame.chars.map((ch, idx) => {
          const isSolved = idx < frame.revealed || ch === ' ' || ch === '.' || ch === ','
          return (
            <span key={idx} className={isSolved ? undefined : cipherClassName}>
              {ch}
            </span>
          )
        })}
      </span>
    </span>
  )
}
