import type { ReactNode } from 'react'
import { AlertTriangle, Info, Inbox, Loader2, TrendingDown, TrendingUp } from 'lucide-react'

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
  icon,
}: {
  title: string
  description?: string
  actions?: ReactNode
  eyebrow?: string
  icon?: ReactNode
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex items-start gap-3.5">
        {icon && (
          <span className="mt-0.5 hidden h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-brand-500/30 bg-brand-500/10 text-brand-400 sm:flex">
            {icon}
          </span>
        )}
        <div>
          {eyebrow && <p className="eyebrow mb-1.5">{eyebrow}</p>}
          <h1 className="text-2xl font-semibold leading-tight text-white sm:text-[28px]">{title}</h1>
          {description && <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-navy-300">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`card ${className}`}>{children}</section>
}

export function CardHeader({
  title,
  subtitle,
  action,
}: {
  title: string
  subtitle?: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-3 border-b border-white/10 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
      <div className="min-w-0">
        <h2 className="text-sm font-semibold text-white">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs leading-relaxed text-navy-400">{subtitle}</p>}
      </div>
      {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
    </div>
  )
}

const STAT_TONES: Record<string, string> = {
  brand: 'bg-brand-500/15 text-brand-300 border-brand-500/30',
  navy: 'bg-white/5 text-navy-200 border-white/10',
  teal: 'bg-teal-500/15 text-teal-300 border-teal-500/30',
  green: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  amber: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = 'navy',
}: {
  label: string
  value: ReactNode
  hint?: string
  icon?: ReactNode
  tone?: 'navy' | 'brand' | 'teal' | 'green' | 'amber'
}) {
  return (
    <div className="card p-4 transition duration-300 hover:-translate-y-0.5 hover:shadow-raised">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-navy-400">{label}</p>
        {icon && <span className={`rounded-xl border p-2 ${STAT_TONES[tone]}`}>{icon}</span>}
      </div>
      <p className="mt-2.5 text-[26px] font-semibold leading-none tracking-tight text-white">{value}</p>
      {hint && <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-navy-400">{hint}</p>}
    </div>
  )
}

export function Badge({
  children,
  tone = 'slate',
}: {
  children: ReactNode
  tone?: 'slate' | 'green' | 'red' | 'amber' | 'blue' | 'teal' | 'violet'
}) {
  const tones: Record<string, string> = {
    slate: 'bg-white/5 text-navy-200 border-white/10',
    green: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
    red: 'bg-rose-500/10 text-rose-300 border-rose-500/30',
    amber: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
    blue: 'bg-brand-500/15 text-brand-300 border-brand-500/30',
    teal: 'bg-teal-500/15 text-teal-300 border-teal-500/30',
    violet: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  }
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10.5px] font-semibold capitalize ${tones[tone]}`}
    >
      {children}
    </span>
  )
}

export function ChangeBadge({ value }: { value: number | null | undefined }) {
  if (value === null || value === undefined) return <span className="text-xs text-navy-300">—</span>
  const positive = value >= 0
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-semibold ${
        positive ? 'text-emerald-400' : 'text-rose-400'
      }`}
    >
      {positive ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
      {positive ? '+' : ''}
      {value.toFixed(1)} pp
    </span>
  )
}

export function ProgressBar({
  value,
  tone = 'teal',
  height = 'h-2',
}: {
  value: number
  tone?: 'teal' | 'navy' | 'emerald' | 'amber' | 'brand'
  height?: string
}) {
  const tones: Record<string, string> = {
    teal: 'bg-teal-500',
    navy: 'bg-[#1B2B42]',
    emerald: 'bg-emerald-500',
    amber: 'bg-amber-500',
    brand: 'bg-brand-500',
  }
  return (
    <div className={`w-full overflow-hidden rounded-full bg-white/10 ${height}`}>
      <div
        className={`h-full rounded-full ${tones[tone]} transition-all duration-700`}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  )
}

export function Ring({
  value,
  size = 92,
  stroke = 8,
  tone = '#16C7D5',
  label,
  caption,
}: {
  value: number
  size?: number
  stroke?: number
  tone?: string
  label?: ReactNode
  caption?: string
}) {
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const clamped = Math.max(0, Math.min(100, value))
  return (
    <div className="inline-flex flex-col items-center">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
          <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#22354D" strokeWidth={stroke} />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={tone}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference - (clamped / 100) * circumference}
            className="transition-all duration-700"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-semibold leading-none text-white" style={{ fontSize: size * 0.22 }}>
            {label ?? `${clamped.toFixed(0)}%`}
          </span>
        </div>
      </div>
      {caption && <span className="mt-1.5 text-[11px] font-medium text-navy-400">{caption}</span>}
    </div>
  )
}

export function Note({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warn' }) {
  const isWarn = tone === 'warn'
  return (
    <div
      className={`flex gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
        isWarn
          ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
          : 'border-white/10 bg-white/5 text-navy-200'
      }`}
    >
      <span className={`mt-0.5 shrink-0 ${isWarn ? 'text-amber-400' : 'text-brand-400'}`}>
        {isWarn ? <AlertTriangle size={14} /> : <Info size={14} />}
      </span>
      <div>{children}</div>
    </div>
  )
}

export function EmptyState({
  title,
  description,
  icon,
}: {
  title: string
  description?: string
  icon?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-navy-400">
        {icon ?? <Inbox size={20} />}
      </div>
      <p className="mt-3.5 text-sm font-semibold text-white">{title}</p>
      {description && <p className="mt-1.5 max-w-md text-xs leading-relaxed text-navy-400">{description}</p>}
    </div>
  )
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-sm text-navy-400">
      <Loader2 size={16} className="animate-spin text-brand-500" />
      {label}…
    </div>
  )
}

export function Skeleton({ className = 'h-4 w-full' }: { className?: string }) {
  return <div className={`skeleton ${className}`} aria-hidden="true" />
}

export function ErrorNote({ error, onRetry }: { error: string | null; onRetry?: () => void }) {
  if (!error) return null
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-200">
      <span>{error}</span>
      {onRetry && (
        <button className="text-xs font-semibold underline" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  )
}

export function Provenance({
  sampleSize,
  dateRange,
  sources,
  comparison,
}: {
  sampleSize: number
  dateRange?: { from: string | null; to: string | null }
  sources?: string
  comparison?: string
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-white/10 px-4 py-2.5 text-[11px] text-navy-400">
      <span>
        Sample size: <strong className="font-semibold text-navy-200">{sampleSize.toLocaleString()}</strong> listings
      </span>
      {dateRange?.from && (
        <span>
          Dates: <strong className="font-semibold text-navy-200">{dateRange.from}</strong> to{' '}
          <strong className="font-semibold text-navy-200">{dateRange.to}</strong>
        </span>
      )}
      <span>{sources ?? 'Source: SkillCurrent sample dataset (synthetic)'}</span>
      {comparison && <span>Comparison: {comparison}</span>}
    </div>
  )
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-navy-400">{hint}</span>}
    </label>
  )
}
