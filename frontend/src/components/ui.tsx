import type { ReactNode } from 'react'
import { AlertTriangle, Inbox, Info, Loader2, TrendingDown, TrendingUp } from 'lucide-react'

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string
  description?: string
  actions?: ReactNode
  eyebrow?: string
  icon?: ReactNode
}) {
  return (
    <header className="mb-6 flex flex-col gap-3 border-b border-line pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="ts-title text-[24px] leading-[1.18] text-ink sm:text-[28px]">{title}</h1>
        {description && (
          <p className="mt-1.5 max-w-[68ch] text-sm leading-relaxed text-ink-muted">{description}</p>
        )}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`sheet ${className}`}>{children}</section>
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
    <div className="flex flex-col gap-2.5 border-b border-line-subtle px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
      <div className="min-w-0">
        <h2 className="text-[14px] font-semibold leading-snug text-ink">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">{subtitle}</p>}
      </div>
      {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
    </div>
  )
}

export function StatCard({
  label,
  value,
  hint,
  icon,
}: {
  label: string
  value: ReactNode
  hint?: string
  icon?: ReactNode
  tone?: 'navy' | 'brand' | 'teal' | 'green' | 'amber'
}) {
  return (
    <div className="sheet px-5 py-4 transition-colors hover:border-line-strong">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[12.5px] font-medium text-ink-muted">{label}</p>
        {icon && (
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas text-ink-secondary">
            {icon}
          </span>
        )}
      </div>
      <p className="mt-2.5 text-[28px] font-semibold leading-none tracking-[-0.025em] text-ink tabular-nums">
        {value}
      </p>
      {hint && <p className="mt-2 text-xs leading-snug text-ink-muted">{hint}</p>}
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
    slate: 'bg-subtle text-ink-secondary border-line',
    green: 'bg-status-pos-soft text-status-pos-ink border-status-pos-border',
    red: 'bg-status-neg-soft text-status-neg-ink border-status-neg-border',
    amber: 'bg-status-warn-soft text-status-warn-ink border-status-warn-border',
    blue: 'bg-accent-soft text-accent border-accent-border',
    teal: 'bg-accent-soft text-accent border-accent-border',
    violet: 'bg-subtle text-ink border-line-strong',
  }
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium leading-tight ${tones[tone]}`}
    >
      {children}
    </span>
  )
}

export function ChangeBadge({ value }: { value: number | null | undefined }) {
  if (value === null || value === undefined) return <span className="text-xs text-ink-faint tabular-nums">—</span>
  const positive = value >= 0
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-semibold tabular-nums ${
        positive ? 'text-status-pos-ink' : 'text-status-neg-ink'
      }`}
    >
      {positive ? <TrendingUp size={13} aria-hidden="true" /> : <TrendingDown size={13} aria-hidden="true" />}
      {positive ? '+' : ''}
      {value.toFixed(1)} pp
    </span>
  )
}

export function ProgressBar({
  value,
  tone = 'teal',
  height = 'h-1.5',
}: {
  value: number
  tone?: 'teal' | 'navy' | 'emerald' | 'amber' | 'brand'
  height?: string
}) {
  const tones: Record<string, string> = {
    teal: 'bg-accent',
    navy: 'bg-ink',
    emerald: 'bg-status-pos',
    amber: 'bg-status-warn',
    brand: 'bg-accent',
  }
  return (
    <div className={`w-full overflow-hidden rounded-full bg-subtle ${height}`}>
      <div
        className={`h-full rounded-full ${tones[tone]} transition-all duration-500`}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  )
}

export function Ring({
  value,
  size = 88,
  stroke = 7,
  tone = 'var(--accent)',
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
          <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--line)" strokeWidth={stroke} />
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
            className="transition-all duration-500"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-semibold leading-none text-ink tabular-nums" style={{ fontSize: size * 0.22 }}>
            {label ?? `${clamped.toFixed(0)}%`}
          </span>
        </div>
      </div>
      {caption && <span className="mt-1.5 text-xs text-ink-muted">{caption}</span>}
    </div>
  )
}

export function Note({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warn' }) {
  const isWarn = tone === 'warn'
  return (
    <div
      className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-[13px] leading-relaxed ${
        isWarn
          ? 'border-status-warn-border bg-status-warn-soft text-status-warn-ink'
          : 'border-line bg-subtle/70 text-ink-secondary'
      }`}
    >
      <span className={`mt-0.5 shrink-0 ${isWarn ? 'text-status-warn' : 'text-ink-muted'}`}>
        {isWarn ? <AlertTriangle size={14} aria-hidden="true" /> : <Info size={14} aria-hidden="true" />}
      </span>
      <div className="min-w-0">{children}</div>
    </div>
  )
}

export function EmptyState({
  title,
  description,
  icon,
  action,
}: {
  title: string
  description?: string
  icon?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-subtle text-ink-muted">
        {icon ?? <Inbox size={18} aria-hidden="true" />}
      </div>
      <p className="mt-3 text-sm font-semibold text-ink">{title}</p>
      {description && <p className="mt-1 max-w-md text-[13px] leading-relaxed text-ink-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-sm text-ink-muted" role="status">
      <Loader2 size={16} className="animate-spin text-accent" aria-hidden="true" />
      <span>{label}…</span>
    </div>
  )
}

export function Skeleton({ className = 'h-4 w-full' }: { className?: string }) {
  return <div className={`skeleton ${className}`} aria-hidden="true" />
}

export function ErrorNote({ error, onRetry }: { error: string | null; onRetry?: () => void }) {
  if (!error) return null
  return (
    <div
      role="alert"
      className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-status-neg-border bg-status-neg-soft px-3.5 py-2.5 text-sm text-status-neg-ink"
    >
      <span>{error}</span>
      {onRetry && (
        <button type="button" className="text-xs font-semibold underline underline-offset-2" onClick={onRetry}>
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
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line-subtle bg-canvas/60 px-4 py-2.5 text-xs text-ink-muted tabular-nums sm:px-5">
      <span>
        Sample: <strong className="font-semibold text-ink">{sampleSize.toLocaleString()}</strong> listings
      </span>
      {dateRange?.from && (
        <span>
          Dates: <strong className="font-semibold text-ink">{dateRange.from}</strong> to{' '}
          <strong className="font-semibold text-ink">{dateRange.to}</strong>
        </span>
      )}
      <span>{sources ?? 'Source: labelled synthetic sample and imported listings'}</span>
      {comparison && <span>Compared against: {comparison}</span>}
    </div>
  )
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-muted">{hint}</span>}
    </label>
  )
}
