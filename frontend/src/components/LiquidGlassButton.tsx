import { useId } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

type LiquidGlassButtonProps = {
  children: ReactNode
  variant?: 'primary' | 'glass' | 'glass-light'
  size?: 'sm' | 'md' | 'lg'
  to?: string
  href?: string
  onClick?: () => void
  className?: string
  ariaLabel?: string
  type?: 'button' | 'submit' | 'reset'
}

/**
 * High-visibility Liquid Glass Button modeled on @designali-in's 21st.dev pattern:
 * - Translucent refractive glass pill with SVG feTurbulence + feDisplacementMap lens distortion
 * - Bright top meniscus catchlight, bottom cyan caustic reflection, and specular border bevel
 * - Diagonal liquid glint sweep on hover; text stays unblurred and high-contrast
 */
export function LiquidGlassButton({
  children,
  variant = 'primary',
  size = 'md',
  to,
  href,
  onClick,
  className = '',
  ariaLabel,
  type = 'button',
}: LiquidGlassButtonProps) {
  const filterId = `lgb-refract-${useId().replace(/:/g, '')}`

  const sizeClass =
    size === 'sm'
      ? 'h-9 px-4 text-[13.5px] rounded-full'
      : size === 'lg'
        ? 'h-[52px] px-7 text-[15.5px] rounded-full'
        : 'h-11 px-5 text-[14.5px] rounded-full'

  const variantClass =
    variant === 'primary'
      ? 'lgb-primary text-white'
      : variant === 'glass-light'
        ? 'lgb-glass-light text-[#0B1426]'
        : 'lgb-glass text-white'

  const content = (
    <>
      <svg aria-hidden="true" width="0" height="0" className="pointer-events-none absolute overflow-hidden">
        <defs>
          <filter id={filterId} x="-20%" y="-20%" width="140%" height="140%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.018 0.06"
              numOctaves="2"
              seed="9"
              result="noise"
            />
            <feGaussianBlur in="noise" stdDeviation="1.2" result="softNoise" />
            <feDisplacementMap
              in="SourceGraphic"
              in2="softNoise"
              scale="10"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>

      {/* Refracted translucent liquid glass core */}
      <span
        aria-hidden="true"
        className="lgb-lens pointer-events-none absolute inset-0 rounded-[inherit]"
        style={{ filter: `url(#${filterId})` }}
      />
      {/* Upper curved liquid meniscus highlight */}
      <span aria-hidden="true" className="lgb-meniscus pointer-events-none absolute inset-x-[6%] top-[2px] h-[46%] rounded-full" />
      {/* Bottom caustic teal/white inner glow pool */}
      <span aria-hidden="true" className="lgb-caustic pointer-events-none absolute inset-x-[10%] bottom-[1px] h-[40%] rounded-full" />
      {/* Specular beveled rim */}
      <span aria-hidden="true" className="lgb-rim pointer-events-none absolute inset-0 rounded-[inherit]" />
      {/* Sweeping glint reflection */}
      <span aria-hidden="true" className="lgb-sheen pointer-events-none absolute inset-0 rounded-[inherit]" />
      {/* Crisp unblurred label */}
      <span className="relative z-10 inline-flex items-center justify-center gap-2 whitespace-nowrap font-semibold tracking-[-0.005em] drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]">
        {children}
      </span>
    </>
  )

  const classes = `lgb group relative inline-flex cursor-pointer select-none items-center justify-center overflow-hidden isolate whitespace-nowrap transition-transform duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16C7D5] focus-visible:ring-offset-2 ${
    variant === 'glass-light' ? 'focus-visible:ring-offset-white' : 'focus-visible:ring-offset-[#07111F]'
  } ${sizeClass} ${variantClass} ${className}`

  if (to) {
    return (
      <Link to={to} aria-label={ariaLabel} className={classes}>
        {content}
      </Link>
    )
  }

  if (href) {
    return (
      <a href={href} aria-label={ariaLabel} className={classes}>
        {content}
      </a>
    )
  }

  return (
    <button type={type} onClick={onClick} aria-label={ariaLabel} className={classes}>
      {content}
    </button>
  )
}
