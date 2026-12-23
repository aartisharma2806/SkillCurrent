import { useState } from 'react'
import { Check, Circle, Layers, Play, Sparkles, Target, TrendingUp } from 'lucide-react'
import type { PublicStats } from '../lib/types'
import { ParallaxLayers } from './ParallaxLayers'

/**
 * Hero multi-layer parallax showcase (Osmo `data-parallax-layers` pattern).
 * Floating glass callout chips sit cleanly in the outer top/bottom margins
 * so they NEVER overlap any text inside the main live dashboard sheet.
 */
export function HeroParallaxShowcase({
  stats,
  loading,
  error,
}: {
  stats?: PublicStats | null
  loading?: boolean
  error?: string | null
}) {
  const topSkills = (stats?.top_skills ?? []).slice(0, 5)
  const maxPct = Math.max(1, ...topSkills.map((s) => s.demand_percentage))
  const topMover = stats?.emerging?.[0] ?? null
  const summary = stats?.summary ?? null

  return (
    <ParallaxLayers strength={72} className="mx-auto w-full max-w-[590px] px-0 py-4 sm:px-4 sm:py-6">
      {/* Layer 1: Tightly framed square glass panes gliding behind the dashboard sheet */}
      <div
        data-parallax-layer="1"
        data-parallax-speed="-0.45"
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-6 top-6 grid grid-cols-3 grid-rows-2 gap-3 opacity-85 sm:-inset-x-3"
      >
        <div className="relay-pane rounded-2xl border-[#16C7D5]/22" />
        <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02]" />
        <div className="relay-pane rounded-2xl" />
        <div className="rounded-2xl border border-[#16C7D5]/18 bg-[#16C7D5]/[0.05]" />
        <div className="col-span-2 rounded-2xl border border-white/[0.09] bg-white/[0.02]" />
      </div>

      {/* Top callout strip strictly above the main card with guaranteed clearance */}
      {topMover && (
        <div className="relative z-20 mb-4 flex justify-end">
          <div
            data-parallax-layer="3"
            data-parallax-speed="-0.14"
            className="inline-flex items-center gap-3 rounded-xl border border-[#16C7D5]/35 bg-[#0A172B]/95 px-3.5 py-2 shadow-[0_18px_36px_-14px_rgba(0,0,0,0.8)] backdrop-blur-md"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#16C7D5]/15 text-[#67E8F9]">
              <TrendingUp size={14} aria-hidden="true" />
            </span>
            <div>
              <p className="text-[10.5px] font-medium text-[#94A3B8]">Rising in sample</p>
              <p className="text-[13px] font-semibold text-white tabular-nums">
                {topMover.skill_name}{' '}
                <span className="text-[#67E8F9]">
                  {topMover.change_pp >= 0 ? '+' : ''}
                  {topMover.change_pp.toFixed(1)} pp
                </span>
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Layer 2: Main SkillCurrent live dashboard sheet */}
      <div
        data-parallax-layer="2"
        data-parallax-speed="0.08"
        className="relative z-10 overflow-hidden rounded-2xl border border-white/[0.16] bg-[#0B1426]/95 shadow-[0_34px_80px_-28px_rgba(0,0,0,0.88)] backdrop-blur-md"
      >
        {/* Window top bar */}
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.09] bg-white/[0.03] px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#16C7D5]" aria-hidden="true" />
            <p className="truncate text-[13px] font-semibold text-white">SkillCurrent · Live demand</p>
          </div>
          <span className="shrink-0 rounded-md border border-[#16C7D5]/35 bg-[#16C7D5]/12 px-2 py-0.5 text-[11px] font-medium text-[#67E8F9] tabular-nums">
            {summary ? `${summary.total_listings.toLocaleString()} listings` : error ? 'Offline' : 'Syncing…'}
          </span>
        </div>

        {/* Demand bars */}
        <div className="px-5 py-5">
          <div className="flex items-baseline justify-between gap-3 text-xs text-[#94A3B8]">
            <span>Top skills extracted from stored listings</span>
            <span>Demand share</span>
          </div>

          {topSkills.length > 0 ? (
            <ul className="mt-4 space-y-3.5">
              {topSkills.map((row, idx) => (
                <li
                  key={row.skill_name}
                  className="grid grid-cols-[120px_minmax(0,1fr)_52px] items-center gap-3 sm:grid-cols-[136px_minmax(0,1fr)_56px]"
                >
                  <span className="truncate text-[13.5px] font-medium text-white">{row.skill_name}</span>
                  <div className="h-2 overflow-hidden rounded-full bg-white/[0.09]">
                    <div
                      className={`h-full rounded-full ${
                        idx === 0
                          ? 'bg-gradient-to-r from-[#087E83] to-[#16C7D5]'
                          : idx === 1
                            ? 'bg-[#16C7D5]/70'
                            : 'bg-white/45'
                      }`}
                      style={{ width: `${Math.max(6, (row.demand_percentage / maxPct) * 100)}%` }}
                    />
                  </div>
                  <span className="text-right text-[13.5px] font-semibold text-white tabular-nums">
                    {row.demand_percentage.toFixed(1)}%
                  </span>
                </li>
              ))}
            </ul>
          ) : loading ? (
            <div className="mt-4 space-y-3.5" aria-hidden="true">
              {[86, 74, 62, 50, 40].map((w) => (
                <div key={w} className="flex items-center gap-3">
                  <div className="h-3.5 w-24 rounded bg-white/10" />
                  <div className="h-2 flex-1 rounded bg-white/10" style={{ maxWidth: `${w}%` }} />
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-4 py-4 text-sm text-[#94A3B8]">
              {error ? 'Live stats could not be loaded right now.' : 'No skill rows loaded yet.'}
            </p>
          )}
        </div>

        {/* Footer hairline metadata */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] bg-white/[0.02] px-5 py-3 text-[11.5px] text-[#94A3B8] tabular-nums">
          <span>
            {summary
              ? `${summary.sample_listings.toLocaleString()} sample · ${summary.real_listings.toLocaleString()} imported`
              : 'Sample & imported listings labelled'}
          </span>
          <span>{summary?.latest_listing ? `Latest ${summary.latest_listing}` : ''}</span>
        </div>
      </div>

      {/* Bottom callout strip strictly below the main card with guaranteed clearance */}
      {summary && (
        <div className="relative z-20 mt-5 flex justify-start">
          <div
            data-parallax-layer="3"
            data-parallax-speed="0.24"
            className="inline-flex items-center gap-3 rounded-xl border border-white/[0.18] bg-[#0A172B]/95 px-3.5 py-2 shadow-[0_18px_36px_-14px_rgba(0,0,0,0.8)] backdrop-blur-md"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#16C7D5]/15 text-[#67E8F9]">
              <Layers size={14} aria-hidden="true" />
            </span>
            <div>
              <p className="text-[10.5px] font-medium text-[#94A3B8]">Extracted taxonomy</p>
              <p className="text-[13px] font-semibold text-white tabular-nums">
                {summary.unique_skills} skills · {summary.roles_analysed} roles
              </p>
            </div>
          </div>
        </div>
      )}
    </ParallaxLayers>
  )
}

type RoleExample = {
  id: string
  role: string
  matchPct: number
  requirements: { name: string; share: number }[]
  covered: string[]
  partial: string
  missing: { name: string; priority: 'High' | 'Medium'; reason: string }[]
}

const ROLE_EXAMPLES: RoleExample[] = [
  {
    id: 'fullstack',
    role: 'Full Stack Developer',
    matchPct: 58,
    requirements: [
      { name: 'Python', share: 82 },
      { name: 'SQL', share: 76 },
      { name: 'React', share: 72 },
      { name: 'TypeScript', share: 64 },
      { name: 'REST APIs', share: 59 },
      { name: 'Docker', share: 48 },
    ],
    covered: ['HTML', 'Git', 'Python', 'SQL'],
    partial: 'REST APIs (intermediate listed)',
    missing: [
      { name: 'React', priority: 'High', reason: 'Frequent frontend requirement alongside state and routing' },
      { name: 'TypeScript', priority: 'High', reason: 'Pairs consistently with React listings' },
      { name: 'Docker', priority: 'Medium', reason: 'Common in deployment and CI sections' },
    ],
  },
  {
    id: 'data',
    role: 'Data Analyst',
    matchPct: 67,
    requirements: [
      { name: 'SQL', share: 88 },
      { name: 'Python', share: 74 },
      { name: 'Tableau', share: 61 },
      { name: 'Statistics', share: 58 },
      { name: 'Pandas', share: 52 },
      { name: 'dbt', share: 39 },
    ],
    covered: ['SQL', 'Python', 'Git'],
    partial: 'Pandas (beginner listed)',
    missing: [
      { name: 'Tableau', priority: 'High', reason: 'Core BI reporting requirement in analyst roles' },
      { name: 'Statistics', priority: 'High', reason: 'Needed for experimentation and KPI rigor' },
      { name: 'dbt', priority: 'Medium', reason: 'Paired with SQL warehouse pipelines' },
    ],
  },
  {
    id: 'cloud',
    role: 'Cloud Engineer',
    matchPct: 38,
    requirements: [
      { name: 'Docker', share: 84 },
      { name: 'AWS', share: 79 },
      { name: 'Linux', share: 71 },
      { name: 'Kubernetes', share: 62 },
      { name: 'Python', share: 55 },
      { name: 'Git', share: 51 },
    ],
    covered: ['Git', 'Python'],
    partial: 'Linux (beginner listed)',
    missing: [
      { name: 'Docker', priority: 'High', reason: 'Primary container skill across cloud listings' },
      { name: 'AWS', priority: 'High', reason: 'Most referenced cloud platform in example set' },
      { name: 'Kubernetes', priority: 'Medium', reason: 'Next orchestration step after Docker' },
    ],
  },
]

/**
 * Second Osmo Parallax showcase: clearly separated opposing depth layers
 * so scroll movement between the requirements sheet and gap analysis pane is unmistakable.
 */
export function CareerParallaxShowcase() {
  const [selectedId, setSelectedId] = useState(ROLE_EXAMPLES[0].id)
  const example = ROLE_EXAMPLES.find((r) => r.id === selectedId) ?? ROLE_EXAMPLES[0]
  const total = example.covered.length + 1 + example.missing.length
  const coveredW = (example.covered.length / total) * 100
  const partialW = (1 / total) * 100
  const missingW = Math.max(0, 100 - coveredW - partialW)

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div role="tablist" aria-label="Example target roles" className="flex flex-wrap gap-2">
          {ROLE_EXAMPLES.map((item) => {
            const active = item.id === selectedId
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedId(item.id)}
                className={`rounded-full border px-4 py-2 text-[13px] font-medium transition-colors ${
                  active
                    ? 'border-[#16C7D5]/65 bg-[#087E83]/30 text-white shadow-[0_0_20px_-6px_rgba(22,199,213,0.5)]'
                    : 'border-white/[0.12] bg-white/[0.03] text-[#94A3B8] hover:border-white/25 hover:text-white'
                }`}
              >
                {item.role}
              </button>
            )
          })}
        </div>
        <span className="text-xs text-[#94A3B8]">Illustrative example · not your account data</span>
      </div>

      <ParallaxLayers strength={78} className="grid gap-6 py-4 lg:grid-cols-[0.82fr_1.18fr] lg:items-start lg:py-8">
        {/* Layer 1: Background role requirements sheet drifting subtly upward */}
        <div
          data-parallax-layer="1"
          data-parallax-speed="-0.45"
          className="relay-pane rounded-2xl p-5 backdrop-blur-md"
        >
          <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
            <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-white">
              <Target size={14} className="text-[#16C7D5]" aria-hidden="true" />
              {example.role}
            </span>
            <span className="text-[11px] text-[#94A3B8]">Requirement share</span>
          </div>
          <ul className="mt-4 space-y-3">
            {example.requirements.map((req) => (
              <li key={req.name} className="grid grid-cols-[100px_minmax(0,1fr)_38px] items-center gap-3">
                <span className="truncate text-[13px] text-[#E2E8F0]">{req.name}</span>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#087E83] to-[#16C7D5]"
                    style={{ width: `${req.share}%` }}
                  />
                </div>
                <span className="text-right text-xs text-[#94A3B8] tabular-nums">{req.share}%</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Layer 2: Foreground gap analysis pane drifting opposite */}
        <div
          data-parallax-layer="2"
          data-parallax-speed="0.42"
          className="overflow-hidden rounded-2xl border border-white/[0.16] bg-[#111D32]/95 p-5 shadow-[0_28px_64px_-28px_rgba(0,0,0,0.88)] sm:p-6"
        >
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-4">
            <div>
              <p className="text-xs font-medium text-[#94A3B8]">Example weighted match</p>
              <p className="mt-1 text-[42px] font-semibold leading-none tracking-[-0.03em] text-white tabular-nums">
                {example.matchPct}%
              </p>
            </div>
            <div className="text-right text-xs text-[#94A3B8] tabular-nums">
              <p>Covered: <strong className="text-[#6EE7B7]">{example.covered.length}</strong></p>
              <p className="mt-0.5">Partial: <strong className="text-[#FCD34D]">1</strong></p>
              <p className="mt-0.5">Missing: <strong className="text-[#FDA4AF]">{example.missing.length}</strong></p>
            </div>
          </div>

          <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
            <div className="h-full bg-[#10B981] transition-all duration-300" style={{ width: `${coveredW}%` }} />
            <div className="h-full bg-[#F59E0B] transition-all duration-300" style={{ width: `${partialW}%` }} />
            <div className="h-full bg-[#F43F5E] transition-all duration-300" style={{ width: `${missingW}%` }} />
          </div>

          <p className="mt-3 text-xs text-[#CBD5E1]">
            <span className="text-[#94A3B8]">Covered:</span> {example.covered.join(', ')}
            <span className="mx-2 text-white/20">·</span>
            <span className="text-[#94A3B8]">Partial:</span> {example.partial}
          </p>

          <ul className="mt-5 divide-y divide-white/[0.08] border-t border-white/[0.08]">
            {example.missing.map((gap) => (
              <li key={gap.name} className="flex items-start justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-white">{gap.name}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#94A3B8]">{gap.reason}</p>
                </div>
                <span
                  className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                    gap.priority === 'High'
                      ? 'border-rose-400/30 bg-rose-400/10 text-rose-200'
                      : 'border-amber-400/30 bg-amber-400/10 text-amber-200'
                  }`}
                >
                  {gap.priority}
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-3 flex items-center gap-2 border-t border-white/[0.08] pt-3 text-xs text-[#94A3B8]">
            <Sparkles size={13} className="shrink-0 text-[#16C7D5]" aria-hidden="true" />
            Priorities combine requirement frequency, demand share, relatedness, and difficulty.
          </div>
        </div>
      </ParallaxLayers>
    </div>
  )
}

/**
 * Dark-glass interactive 3-stage roadmap preview inside the Develop cell.
 */
export function RoadmapStagePreview() {
  const [stage, setStage] = useState<'todo' | 'in_progress' | 'done'>('in_progress')

  const columns = [
    {
      key: 'todo' as const,
      title: 'To do',
      items: ['Docker (~14h)', 'TypeScript (~18h)'],
    },
    {
      key: 'in_progress' as const,
      title: 'In progress',
      items: ['React (~24h)', 'REST APIs (strengthen)'],
    },
    {
      key: 'done' as const,
      title: 'Completed',
      items: ['SQL basics'],
    },
  ]

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Example roadmap stages">
        {columns.map((col) => (
          <button
            key={col.key}
            type="button"
            role="tab"
            aria-selected={stage === col.key}
            onClick={() => setStage(col.key)}
            className={`rounded-md border px-2.5 py-1 text-xs font-medium tabular-nums transition-colors ${
              stage === col.key
                ? 'border-[#16C7D5]/60 bg-[#087E83]/30 text-white'
                : 'border-white/[0.1] bg-white/[0.03] text-[#94A3B8] hover:border-white/25 hover:text-white'
            }`}
          >
            {col.title} ({col.items.length})
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-white/[0.09] bg-[#07111F]/80 p-3.5">
        {columns
          .filter((col) => col.key === stage)
          .map((col) => {
            const Icon = col.key === 'done' ? Check : col.key === 'in_progress' ? Play : Circle
            return (
              <ul key={col.key} className="divide-y divide-white/[0.07]">
                {col.items.map((label) => (
                  <li key={label} className="flex items-center gap-2.5 py-2.5 first:pt-1 last:pb-1">
                    <Icon
                      size={14}
                      className={
                        col.key === 'done'
                          ? 'text-emerald-400'
                          : col.key === 'in_progress'
                            ? 'text-[#16C7D5]'
                            : 'text-[#64748B]'
                      }
                      aria-hidden="true"
                    />
                    <span
                      className={`text-[13.5px] font-medium ${
                        col.key === 'done' ? 'text-[#94A3B8] line-through' : 'text-white'
                      }`}
                    >
                      {label}
                    </span>
                  </li>
                ))}
              </ul>
            )
          })}
      </div>
      <p className="mt-2 text-xs text-[#7C8DA6]">Illustrative roadmap example.</p>
    </div>
  )
}
