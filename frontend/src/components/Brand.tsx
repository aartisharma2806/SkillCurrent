import { Link } from 'react-router-dom'

/** Minimal monochrome + mineral-teal three-bar mark for SkillCurrent. */
export function BrandMark({ size = 'md', invert = false }: { size?: 'sm' | 'md' | 'lg'; invert?: boolean }) {
  const dim = size === 'sm' ? 'h-6 w-6' : size === 'lg' ? 'h-8 w-8' : 'h-7 w-7'
  const bar = invert ? '#FFFFFF' : '#14171D'
  const accent = invert ? '#66C2C2' : '#0B6B6B'
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`${dim} shrink-0`} aria-hidden="true">
      <rect x="2.5" y="13.5" width="4.5" height="7.5" rx="1.1" fill={bar} opacity="0.45" />
      <rect x="9.75" y="8.5" width="4.5" height="12.5" rx="1.1" fill={bar} opacity="0.78" />
      <rect x="17" y="3" width="4.5" height="18" rx="1.1" fill={accent} />
    </svg>
  )
}

export function Brand({
  to = '/',
  size = 'md',
  invert = false,
}: {
  to?: string
  size?: 'sm' | 'md' | 'lg'
  invert?: boolean
}) {
  return (
    <Link to={to} className="inline-flex items-center gap-2 focus-visible:outline-offset-4" aria-label="SkillCurrent home">
      <BrandMark size={size} invert={invert} />
      <span
        className={`font-semibold tracking-[-0.02em] ${
          size === 'lg' ? 'text-[17px]' : size === 'sm' ? 'text-[14px]' : 'text-[15.5px]'
        } ${invert ? 'text-white' : 'text-ink'}`}
      >
        SkillCurrent
      </span>
    </Link>
  )
}
