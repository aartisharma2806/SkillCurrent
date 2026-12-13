import { Link } from 'react-router-dom'

/** SkillCurrent mark: three rising bars inside a rounded tile. */
export function BrandMark({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const box = size === 'sm' ? 'h-8 w-8 rounded-[10px]' : size === 'lg' ? 'h-11 w-11 rounded-2xl' : 'h-9 w-9 rounded-xl'
  const icon = size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-6 w-6' : 'h-5 w-5'
  return (
    <span
      className={`relative flex shrink-0 items-center justify-center overflow-hidden bg-gradient-to-br from-[#1B2B42] to-[#0B1426] text-white shadow-glowBrand ring-1 ring-white/10 ${box}`}
      aria-hidden="true"
    >
      <span className="absolute -right-2 -top-2 h-6 w-6 rounded-full bg-brand-500/40 blur-[6px]" />
      <svg viewBox="0 0 24 24" fill="none" className={icon}>
        <rect x="3.5" y="14" width="4" height="6.5" rx="1.4" fill="currentColor" opacity="0.55" />
        <rect x="10" y="9.5" width="4" height="11" rx="1.4" fill="currentColor" opacity="0.8" />
        <rect x="16.5" y="4.5" width="4" height="16" rx="1.4" fill="#16C7D5" />
      </svg>
    </span>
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
    <Link to={to} className="group flex items-center gap-2.5" aria-label="SkillCurrent home">
      <BrandMark size={size} />
      <span>
        <span
          className={`block font-semibold leading-tight tracking-tight ${
            size === 'lg' ? 'text-base' : 'text-sm'
          } ${invert ? 'text-white' : 'text-white'}`}
        >
          SkillCurrent
        </span>
        <span
          className={`block text-[9.5px] font-semibold uppercase tracking-[0.16em] ${
            invert ? 'text-navy-300' : 'text-navy-400'
          }`}
        >
          Career intelligence
        </span>
      </span>
    </Link>
  )
}
