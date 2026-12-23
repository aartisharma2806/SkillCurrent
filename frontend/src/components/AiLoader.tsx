import { useMemo } from 'react'

type AiLoaderProps = {
  /** Short single-word status rendered letter-by-letter inside/under the orb (e.g. "Analysing", "Generating"). */
  label?: string
  /** Contextual sentence explaining what SkillCurrent is actually computing right now. */
  description?: string
  /** Optional concise plain-text stages shown beneath the description (never fake percentages). */
  stages?: string[]
  /** Visual scale. Default "lg" suits main result panes. */
  size?: 'sm' | 'md' | 'lg'
  /** Surface theme: "light" matches SkillCurrent workspace sheets, "dark" matches #14171D ink bands. */
  variant?: 'light' | 'dark'
  className?: string
}

const SIZE_MAP = {
  sm: { orb: 56, inset: 4, text: 'text-[11px]', ring: 2 },
  md: { orb: 92, inset: 5, text: 'text-[13px]', ring: 2.5 },
  lg: { orb: 120, inset: 6, text: 'text-[14px]', ring: 3 },
} as const

/**
 * Circular animated processing indicator inspired by the 21st.dev AI Loader pattern
 * (rotating dual aura rings + staggered letter pulse), tuned to SkillCurrent's
 * mineral-teal and charcoal palette with GPU-composited transforms and reduced-motion safety.
 */
export function AiLoader({
  label = 'Generating',
  description,
  stages,
  size = 'lg',
  variant = 'light',
  className = '',
}: AiLoaderProps) {
  const dims = SIZE_MAP[size]
  const isDark = variant === 'dark'

  const letters = useMemo(() => Array.from(label), [label])

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={`flex flex-col items-center justify-center px-6 text-center ${
        size === 'lg' ? 'py-14 sm:py-16' : size === 'md' ? 'py-9' : 'py-4'
      } ${className}`}
    >
      {/* Circular multi-ring aura orb */}
      <div
        className="relative flex items-center justify-center select-none"
        style={{ width: dims.orb, height: dims.orb }}
        aria-hidden="true"
      >
        {/* Subtle breathing ambient halo */}
        <span
          className="ai-loader-breath pointer-events-none absolute -inset-3 rounded-full"
          style={{
            background: isDark
              ? 'radial-gradient(circle, rgba(102,194,194,0.22) 0%, rgba(11,107,107,0.06) 52%, transparent 72%)'
              : 'radial-gradient(circle, rgba(11,107,107,0.16) 0%, rgba(20,128,128,0.05) 52%, transparent 72%)',
          }}
        />

        {/* Hairline base track */}
        <span
          className={`pointer-events-none absolute inset-0 rounded-full border ${
            isDark ? 'border-white/10' : 'border-line'
          }`}
        />

        {/* Primary rotating conic gradient ring */}
        <span
          className="ai-loader-orbit pointer-events-none absolute inset-0 rounded-full"
          style={{
            background: isDark
              ? 'conic-gradient(from 0deg, transparent 0deg, transparent 150deg, #148080 230deg, #74CECE 315deg, #FFFFFF 355deg, transparent 360deg)'
              : 'conic-gradient(from 0deg, transparent 0deg, transparent 140deg, #47505C 215deg, #148080 295deg, #0B6B6B 348deg, transparent 360deg)',
            WebkitMaskImage: `radial-gradient(farthest-side, transparent calc(100% - ${dims.ring}px), #000 calc(100% - ${dims.ring}px + 0.5px))`,
            maskImage: `radial-gradient(farthest-side, transparent calc(100% - ${dims.ring}px), #000 calc(100% - ${dims.ring}px + 0.5px))`,
          }}
        />

        {/* Secondary counter-rotating fine inner sweep */}
        <span
          className="ai-loader-orbit-reverse pointer-events-none absolute rounded-full opacity-70"
          style={{
            inset: dims.inset + 4,
            background: isDark
              ? 'conic-gradient(from 180deg, transparent 0deg, transparent 220deg, rgba(116,206,206,0.55) 320deg, transparent 360deg)'
              : 'conic-gradient(from 180deg, transparent 0deg, transparent 220deg, rgba(11,107,107,0.4) 320deg, transparent 360deg)',
            WebkitMaskImage: 'radial-gradient(farthest-side, transparent calc(100% - 1.5px), #000 calc(100% - 1px))',
            maskImage: 'radial-gradient(farthest-side, transparent calc(100% - 1.5px), #000 calc(100% - 1px))',
          }}
        />

        {/* Crisp inner disc surface */}
        <span
          className={`pointer-events-none absolute rounded-full border ${
            isDark
              ? 'border-white/10 bg-[#1A1E26]'
              : 'border-line-subtle bg-surface shadow-[0_1px_2px_rgba(20,23,29,0.04),inset_0_1px_0_rgba(255,255,255,0.9)]'
          }`}
          style={{ inset: dims.inset }}
        />

        {/* Center animated dot/label for compact vs full sizes */}
        {size === 'sm' ? (
          <span
            className={`ai-loader-dot relative h-2.5 w-2.5 rounded-full ${
              isDark ? 'bg-[#74CECE]' : 'bg-accent'
            }`}
          />
        ) : (
          <span
            className={`relative z-10 inline-flex items-center justify-center font-semibold tracking-[-0.01em] ${dims.text} ${
              isDark ? 'text-white' : 'text-ink'
            }`}
          >
            {letters.map((char, idx) => (
              <span
                key={`${char}-${idx}`}
                className="ai-loader-letter inline-block"
                style={{ animationDelay: `${idx * 65}ms` }}
              >
                {char === ' ' ? '\u00A0' : char}
              </span>
            ))}
          </span>
        )}
      </div>

      {/* Screen-reader accessible label + compact inline label */}
      <span className="sr-only">{label}</span>
      {size === 'sm' && (
        <p className={`mt-2.5 text-xs font-semibold ${isDark ? 'text-white' : 'text-ink'}`}>{label}</p>
      )}

      {description && (
        <p
          className={`mt-5 max-w-md text-sm leading-relaxed ${
            isDark ? 'text-[#B5BEC9]' : 'text-ink-muted'
          }`}
        >
          {description}
        </p>
      )}

      {stages && stages.length > 0 && (
        <div
          className={`mt-4 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs ${
            isDark ? 'text-[#A6B0BD]' : 'text-ink-muted'
          }`}
        >
          {stages.map((stage, idx) => (
            <span key={stage} className="inline-flex items-center gap-2">
              {idx > 0 && <span aria-hidden="true">·</span>}
              <span>{stage}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
