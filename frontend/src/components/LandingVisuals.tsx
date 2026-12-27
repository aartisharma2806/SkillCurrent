import { useState } from 'react'
import type { PublicStats } from '../lib/types'
import { ParallaxLayers } from './ParallaxLayers'

/**
 * Minimal Hero multi-layer parallax showcase (Osmo `data-parallax-layers`).
 * One clean live demand sheet framed by a single offset glass silhouette and
 * one quiet rising-skill indicator — zero overlapping stickers or nested boxes.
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
  const topSkills = (stats?.top_skills ?? []).slice(0, 4)
  const maxPct = Math.max(1, ...topSkills.map((s) => s.demand_percentage))
  const topMover = stats?.emerging?.[0] ?? null
  const summary = stats?.summary ?? null

  return (
    <ParallaxLayers strength={68} className="mx-auto w-full max-w-[520px] py-6 sm:px-3 sm:py-8">
      {/* Layer 1: Single calm offset glass silhouette gliding behind the sheet */}
      <div
        data-parallax-layer="1"
        data-parallax-speed="-0.42"
        aria-hidden="true"
        className="pointer-events-none absolute -inset-x-1 bottom-4 top-10 rounded-2xl border border-[#16C7D5]/18 bg-gradient-to-br from-[#16C7D5]/[0.06] to-transparent sm:-left-4 sm:right-6"
      />

      {/* Layer 3: Single subtle rising-mover line strictly above the sheet */}
      {topMover && (
        <div className="relative z-20 mb-3 flex justify-end">
          <p
            data-parallax-layer="3"
            data-parallax-speed="-0.2"
            className="inline-flex items-center gap-2 rounded-full border border-white/[0.12] bg-[#0B1426]/90 px-3 py-1 text-xs font-medium text-[#E2E8F0] backdrop-blur-md tabular-nums"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#16C7D5]" aria-hidden="true" />
            <span>{topMover.skill_name}</span>
            <span className="text-[#67E8F9]">
              {topMover.change_pp >= 0 ? '+' : ''}
              {topMover.change_pp.toFixed(1)} pp
            </span>
          </p>
        </div>
      )}

      {/* Layer 2: Primary minimal live demand sheet */}
      <div
        data-parallax-layer="2"
        data-parallax-speed="0.1"
        className="relative z-10 overflow-hidden rounded-2xl border border-white/[0.14] bg-[#0B1426]/95 shadow-[0_32px_70px_-30px_rgba(0,0,0,0.85)] backdrop-blur-md"
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-6 py-4">
          <span className="text-[13px] font-medium text-white">Top demanded skills</span>
          <span className="text-xs text-[#94A3B8] tabular-nums">
            {summary ? `${summary.total_listings.toLocaleString()} listings` : error ? 'Offline' : 'Syncing…'}
          </span>
        </div>

        <div className="px-6 py-6">
          {topSkills.length > 0 ? (
            <ul className="space-y-4">
              {topSkills.map((row, idx) => (
                <li
                  key={row.skill_name}
                  className="grid grid-cols-[minmax(76px,110px)_minmax(0,1fr)_44px] items-center gap-3 sm:gap-4"
                >
                  <span className="truncate text-[13.5px] font-medium text-[#E2E8F0]">{row.skill_name}</span>
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
                    <div
                      className={`h-full rounded-full ${
                        idx === 0
                          ? 'bg-gradient-to-r from-[#087E83] to-[#16C7D5]'
                          : idx === 1
                            ? 'bg-[#16C7D5]/65'
                            : 'bg-white/35'
                      }`}
                      style={{ width: `${Math.max(8, (row.demand_percentage / maxPct) * 100)}%` }}
                    />
                  </div>
                  <span className="text-right text-[13px] font-medium text-white tabular-nums">
                    {row.demand_percentage.toFixed(1)}%
                  </span>
                </li>
              ))}
            </ul>
          ) : loading ? (
            <div className="space-y-4" aria-hidden="true">
              {[86, 72, 58, 44].map((w) => (
                <div key={w} className="flex items-center gap-4">
                  <div className="h-3 w-24 rounded bg-white/10" />
                  <div className="h-1.5 flex-1 rounded bg-white/10" style={{ maxWidth: `${w}%` }} />
                </div>
              ))}
            </div>
          ) : (
            <p className="py-4 text-sm text-[#94A3B8]">
              {error ? 'Live stats are unavailable right now.' : 'No skill rows loaded yet.'}
            </p>
          )}
        </div>
      </div>
    </ParallaxLayers>
  )
}

type RoleExample = {
  id: string
  role: string
  matchPct: number
  requirements: { name: string; share: number }[]
  coveredCount: number
  partialCount: number
  missing: { name: string; priority: 'High' | 'Medium' }[]
}

const ROLE_EXAMPLES: RoleExample[] = [
  {
    id: 'fullstack',
    role: 'Full Stack',
    matchPct: 58,
    requirements: [
      { name: 'Python', share: 82 },
      { name: 'SQL', share: 76 },
      { name: 'React', share: 72 },
      { name: 'TypeScript', share: 64 },
    ],
    coveredCount: 4,
    partialCount: 1,
    missing: [
      { name: 'React', priority: 'High' },
      { name: 'TypeScript', priority: 'High' },
      { name: 'Docker', priority: 'Medium' },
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
    ],
    coveredCount: 3,
    partialCount: 1,
    missing: [
      { name: 'Tableau', priority: 'High' },
      { name: 'Statistics', priority: 'High' },
      { name: 'dbt', priority: 'Medium' },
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
    ],
    coveredCount: 2,
    partialCount: 1,
    missing: [
      { name: 'Docker', priority: 'High' },
      { name: 'AWS', priority: 'High' },
      { name: 'Kubernetes', priority: 'Medium' },
    ],
  },
]

/**
 * Minimal Osmo Parallax pair for Career Analysis:
 * Clean 4-skill role demand sheet paired with a stripped-back gap summary card.
 */
export function CareerParallaxShowcase() {
  const [selectedId, setSelectedId] = useState(ROLE_EXAMPLES[0].id)
  const example = ROLE_EXAMPLES.find((r) => r.id === selectedId) ?? ROLE_EXAMPLES[0]
  const total = example.coveredCount + example.partialCount + example.missing.length
  const coveredW = (example.coveredCount / total) * 100
  const partialW = (example.partialCount / total) * 100
  const missingW = Math.max(0, 100 - coveredW - partialW)

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
        <div role="tablist" aria-label="Example target roles" className="flex flex-wrap gap-6">
          {ROLE_EXAMPLES.map((item) => {
            const active = item.id === selectedId
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedId(item.id)}
                className={`relative pb-4 -mb-[17px] text-[13.5px] font-medium transition-colors ${
                  active ? 'text-white' : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                {item.role}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#16C7D5]"
                  />
                )}
              </button>
            )
          })}
        </div>
        <span className="text-xs text-[#7C8DA6]">Illustrative example</span>
      </div>

      <ParallaxLayers strength={70} className="grid gap-6 py-2 lg:grid-cols-[0.88fr_1.12fr] lg:items-start lg:gap-8 lg:py-6">
        {/* Layer 1: Quiet role requirement bars drifting upward */}
        <div
          data-parallax-layer="1"
          data-parallax-speed="-0.38"
          className="rounded-2xl border border-white/[0.09] bg-white/[0.025] p-6 backdrop-blur-sm"
        >
          <p className="text-xs font-medium text-[#94A3B8]">Role demand</p>
          <ul className="mt-5 space-y-4">
            {example.requirements.map((req) => (
              <li key={req.name} className="grid grid-cols-[minmax(72px,96px)_minmax(0,1fr)_36px] items-center gap-3">
                <span className="truncate text-[13.5px] text-[#E2E8F0]">{req.name}</span>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.09]">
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

        {/* Layer 2: Focused match score + top 3 single-line gaps drifting opposite */}
        <div
          data-parallax-layer="2"
          data-parallax-speed="0.34"
          className="rounded-2xl border border-white/[0.14] bg-[#0E1A2E]/95 p-6 shadow-[0_28px_64px_-30px_rgba(0,0,0,0.88)] sm:p-7"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div className="flex items-baseline gap-3">
              <span className="text-[44px] font-semibold leading-none tracking-[-0.03em] text-white tabular-nums">
                {example.matchPct}%
              </span>
              <span className="text-xs text-[#94A3B8]">weighted match</span>
            </div>
            <p className="text-xs text-[#94A3B8] tabular-nums">
              {example.coveredCount} covered · {example.partialCount} partial · {example.missing.length} missing
            </p>
          </div>

          <div className="mt-5 flex h-1.5 overflow-hidden rounded-full bg-white/[0.08]" aria-hidden="true">
            <div className="h-full bg-[#10B981] transition-all duration-300" style={{ width: `${coveredW}%` }} />
            <div className="h-full bg-[#F59E0B] transition-all duration-300" style={{ width: `${partialW}%` }} />
            <div className="h-full bg-[#F43F5E] transition-all duration-300" style={{ width: `${missingW}%` }} />
          </div>

          <ul className="mt-6 divide-y divide-white/[0.07]">
            {example.missing.map((gap) => (
              <li key={gap.name} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
                <span className="text-[14px] font-medium text-white">{gap.name}</span>
                <span
                  className={`text-xs font-medium ${
                    gap.priority === 'High' ? 'text-rose-300' : 'text-amber-300'
                  }`}
                >
                  {gap.priority} priority
                </span>
              </li>
            ))}
          </ul>
        </div>
      </ParallaxLayers>
    </div>
  )
}
