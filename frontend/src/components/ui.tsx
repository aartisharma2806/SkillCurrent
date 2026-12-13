import type { ReactNode } from 'react'
import { AlertTriangle, Info, Loader2, TrendingDown, TrendingUp } from 'lucide-react'

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string
  description?: string
  actions?: ReactNode
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-navy-900 sm:text-2xl">{title}</h1>
        {description && <p className="mt-1 max-w-3xl text-sm text-navy-500">{description}</p>}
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
    <div className="flex items-start justify-between gap-3 border-b border-navy-100 px-4 py-3">
      <div>
        <h2 className="text-sm font-semibold text-navy-800">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-navy-400">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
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
  tone?: 'navy' | 'teal' | 'green' | 'amber'
}) {
  const tones: Record<string, string> = {
    navy: 'bg-navy-50 text-navy-600',
    teal: 'bg-teal-50 text-teal-600',
    green: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
  }
  return (
    <div className="card p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium uppercase tracking-wide text-navy-400">{label}</p>
        {icon && <span className={`rounded-lg p-1.5 ${tones[tone]}`}>{icon}</span>}
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-tight text-navy-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-navy-400">{hint}</p>}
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
    slate: 'bg-navy-50 text-navy-600 border-navy-100',
    green: 'bg-emerald-50 text-emerald-700 border-emerald-100',
    red: 'bg-rose-50 text-rose-700 border-rose-100',
    amber: 'bg-amber-50 text-amber-700 border-amber-100',
    blue: 'bg-sky-50 text-sky-700 border-sky-100',
    teal: 'bg-teal-50 text-teal-700 border-teal-100',
    violet: 'bg-violet-50 text-violet-700 border-violet-100',
  }
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium capitalize ${tones[tone]}`}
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
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-medium ${
        positive ? 'text-emerald-600' : 'text-rose-600'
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
  tone?: 'teal' | 'navy' | 'emerald' | 'amber'
  height?: string
}) {
  const tones: Record<string, string> = {
    teal: 'bg-teal-500',
    navy: 'bg-navy-700',
    emerald: 'bg-emerald-500',
    amber: 'bg-amber-500',
  }
  return (
    <div className={`w-full overflow-hidden rounded-full bg-navy-100 ${height}`}>
      <div
        className={`h-full rounded-full ${tones[tone]} transition-all duration-500`}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  )
}

export function Note({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warn' }) {
  const isWarn = tone === 'warn'
  return (
    <div
      className={`flex gap-2 rounded-lg border px-3 py-2 text-xs leading-relaxed ${
        isWarn
          ? 'border-amber-200 bg-amber-50 text-amber-800'
          : 'border-navy-100 bg-navy-50 text-navy-600'
      }`}
    >
      <span className="mt-0.5 shrink-0">
        {isWarn ? <AlertTriangle size={14} /> : <Info size={14} />}
      </span>
      <div>{children}</div>
    </div>
  )
}

export function EmptyState({ title, description }: { title: string; description?: string }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="rounded-full bg-navy-50 p-3 text-navy-300">
        <AlertTriangle size={20} />
      </div>
      <p className="mt-3 text-sm font-medium text-navy-700">{title}</p>
      {description && <p className="mt-1 max-w-md text-xs text-navy-400">{description}</p>}
    </div>
  )
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-navy-400">
      <Loader2 size={16} className="animate-spin" />
      {label}…
    </div>
  )
}

export function ErrorNote({ error, onRetry }: { error: string | null; onRetry?: () => void }) {
  if (!error) return null
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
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
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-navy-100 px-4 py-2.5 text-[11px] text-navy-400">
      <span>
        Sample size: <strong className="font-semibold text-navy-600">{sampleSize.toLocaleString()}</strong> listings
      </span>
      {dateRange?.from && (
        <span>
          Dates: <strong className="font-semibold text-navy-600">{dateRange.from}</strong> to{' '}
          <strong className="font-semibold text-navy-600">{dateRange.to}</strong>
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
