import type { ReactNode } from 'react'
import { CheckCircle2, Target } from 'lucide-react'
import type { PublicStats } from '../lib/types'

/**
 * Landing-page visuals. Everything is CSS and SVG: no WebGL and no new
 * dependencies. Figures come from /api/public/stats; the analyse and develop
 * previews are labelled examples, because those views depend on the user.
 */

// ---------------------------------------------------------------------------
// Hero skill map: a small connected network built from current demand rows.
// No dashboard chrome, no floating cards, no percentages.
// ---------------------------------------------------------------------------

const MAP_NODES = [
  { x: 210, y: 92, side: 'top' as const, r: 23 },
  { x: 304, y: 160, side: 'right' as const, r: 19 },
  { x: 278, y: 272, side: 'right' as const, r: 16 },
  { x: 142, y: 272, side: 'left' as const, r: 15 },
  { x: 116, y: 160, side: 'left' as const, r: 13 },
]

const MAP_EDGES: [number, number][] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [4, 0],
  [0, 2],
  [0, 3],
]

function labelLines(name: string) {
  if (name.length <= 12) return [name]
  const cut = name.lastIndexOf(' ')
  if (cut > 0) return [name.slice(0, cut), name.slice(cut + 1)]
  return [`${name.slice(0, 11)}…`]
}

export function HeroSkillMap({
  stats,
  loading,
  error,
}: {
  stats?: PublicStats | null
  loading?: boolean
  error?: string | null
}) {
  const skills = (stats?.top_skills ?? []).slice(0, MAP_NODES.length)

  return (
    <div className="relative mx-auto w-full max-w-[440px]">
      <div
        className="pointer-events-none absolute inset-0 animate-pulse-soft bg-[radial-gradient(closest-side,rgba(59,130,246,0.16),transparent_78%)]"
        aria-hidden="true"
      />

      <svg
        viewBox="0 0 420 380"
        className="relative block h-auto w-full"
        role="img"
        aria-label={
          skills.length
            ? `Skill network linking the most requested skills to an example target role, Full Stack Developer: ${skills.map((row) => row.skill_name).join(', ')}`
            : error
              ? 'Skill network is unavailable right now'
              : 'Skill network is loading'
        }
      >
        <defs>
          <linearGradient id="map-edge" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#16C7D5" stopOpacity="0.35" />
          </linearGradient>
          <radialGradient id="map-role-glow">
            <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.32" />
            <stop offset="70%" stopColor="#16C7D5" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#0B1426" stopOpacity="0" />
          </radialGradient>
        </defs>

        {[124, 158].map((r) => (
          <circle
            key={r}
            cx={210}
            cy={190}
            r={r}
            fill="none"
            stroke="#94A3B8"
            strokeOpacity={0.1}
            strokeDasharray="2 8"
          />
        ))}

        {MAP_EDGES.map(([a, b]) => (
          <line
            key={`${a}-${b}`}
            x1={MAP_NODES[a].x}
            y1={MAP_NODES[a].y}
            x2={MAP_NODES[b].x}
            y2={MAP_NODES[b].y}
            stroke="url(#map-edge)"
            strokeWidth={1.25}
            strokeOpacity={skills.length ? 0.8 : 0.2}
          />
        ))}

        {/* Each skill connects to the example target role in the centre. */}
        {MAP_NODES.map((node, index) => (
          <line
            key={`role-${index}`}
            x1={210}
            y1={190}
            x2={node.x}
            y2={node.y}
            stroke={index % 2 === 0 ? '#60A5FA' : '#16C7D5'}
            strokeWidth={1.1}
            strokeDasharray="3 5"
            strokeOpacity={skills.length ? 0.4 : 0.15}
          />
        ))}

        {MAP_NODES.map((node, index) => (
          <g key={index}>
            <circle
              cx={node.x}
              cy={node.y}
              r={node.r}
              fill={index % 2 === 0 ? '#3B82F6' : '#16C7D5'}
              fillOpacity={skills.length ? 0.16 : 0.08}
              stroke={index % 2 === 0 ? '#60A5FA' : '#16C7D5'}
              strokeOpacity={skills.length ? 0.85 : 0.35}
              strokeWidth={1.3}
            />
            <circle
              cx={node.x}
              cy={node.y}
              r={4}
              fill={index % 2 === 0 ? '#93C5FD' : '#67E8F9'}
              fillOpacity={skills.length ? 0.95 : 0.4}
            />
          </g>
        ))}

        {/* Example target role at the centre of the network. */}
        <g>
          <circle cx={210} cy={190} r={50} fill="#0B1426" fillOpacity={0.96} />
          <circle cx={210} cy={190} r={50} fill="url(#map-role-glow)" stroke="#60A5FA" strokeOpacity={0.6} strokeWidth={1.2} />
          <text textAnchor="middle" fontSize={13} fontWeight={600} fill="#F8FAFC">
            <tspan x={210} y={186}>
              Full Stack
            </tspan>
            <tspan x={210} y={202}>
              Developer
            </tspan>
          </text>
        </g>

        {skills.map((skill, index) => {
          const node = MAP_NODES[index]
          const lines = labelLines(skill.skill_name)
          const gap = node.r + 12
          const x = node.side === 'right' ? node.x + gap : node.side === 'left' ? node.x - gap : node.x
          const y = node.side === 'top' ? node.y - node.r - 20 : node.y
          const anchor = node.side === 'right' ? 'start' : node.side === 'left' ? 'end' : 'middle'
          return (
            <text
              key={skill.skill_name}
              x={x}
              y={lines.length > 1 ? y - 3 : y + 4}
              textAnchor={anchor}
              fontSize={14}
              fontWeight={500}
              fill="#E2E8F0"
            >
              {lines.map((line, i) => (
                <tspan key={line} x={x} dy={i === 0 ? 0 : 16}>
                  {line}
                </tspan>
              ))}
            </text>
          )
        })}
      </svg>

      <p className="mt-1 text-center text-[12.5px] text-navy-400">
        {error
          ? 'Live skill data is unavailable right now.'
          : loading
            ? 'Loading live skill data…'
            : 'Example target role: Full Stack Developer. Skills from the live dataset.'}
      </p>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Shared preview frame for the three product-tour stages. Every stage uses the
// same frame, padding and minimum height, so the three rows align.
// ---------------------------------------------------------------------------

const TAG_CLASS =
  'shrink-0 rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-navy-400'

function PreviewShell({ title, tag, children }: { title: string; tag: string; children: ReactNode }) {
  return (
    <div className="flex h-[312px] flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111D32] p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] pb-2.5">
        <p className="min-w-0 truncate text-[13px] font-semibold text-white">{title}</p>
        <span className={TAG_CLASS}>{tag}</span>
      </div>
      <div className="mt-3 flex flex-1 flex-col overflow-hidden">{children}</div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Discover: the most requested skills in the live dataset.
// ---------------------------------------------------------------------------

export function DiscoverPreview({
  stats,
  loading,
  error,
}: {
  stats?: PublicStats | null
  loading?: boolean
  error?: string | null
}) {
  const rows = (stats?.top_skills ?? []).slice(0, 5)

  return (
    <PreviewShell title="Top skills in current listings" tag="Live data">
      {rows.length > 0 ? (
        <ul className="flex flex-1 flex-col justify-center gap-3">
          {rows.map((row) => (
            <li key={row.skill_name} className="flex items-center gap-3">
              <span className="w-[112px] shrink-0 truncate text-[12.5px] font-medium text-navy-200 sm:w-[128px]">
                {row.skill_name}
              </span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-brand-500 to-cyanx"
                  style={{ width: `${Math.min(100, row.demand_percentage)}%` }}
                />
              </div>
              <span className="w-10 shrink-0 text-right text-[12px] tabular-nums text-navy-300">
                {row.demand_percentage.toFixed(0)}%
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[13px] text-navy-300">
          {error ? 'Market data is unavailable right now.' : loading ? 'Loading market data…' : 'No market data yet.'}
        </p>
      )}

      <p className="mt-auto border-t border-white/[0.08] pt-2.5 text-[12px] leading-relaxed text-navy-400">
        Share of current listings that ask for each skill.
      </p>
    </PreviewShell>
  )
}

// ---------------------------------------------------------------------------
// Analyze: labelled example of a role gap.
// ---------------------------------------------------------------------------

export function AnalyzePreview() {
  return (
    <PreviewShell title="Gap for Full Stack Developer" tag="Example">
      <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.08] bg-[#0B1426]/60 px-3 py-1.5">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-500/15 text-brand-300">
          <Target size={14} />
        </span>
        <p className="min-w-0 truncate text-[13px] font-semibold text-white">
          Full Stack Developer <span className="font-normal text-navy-400">· target role</span>
        </p>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <span className="mr-0.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-navy-400">You have</span>
        {['Python', 'SQL', 'Git'].map((skill) => (
          <span
            key={skill}
            className="inline-flex items-center gap-1 rounded-full border border-cyanx/25 bg-cyanx/10 px-2 py-0.5 text-[11.5px] font-medium text-cyanx"
          >
            <CheckCircle2 size={11} /> {skill}
          </span>
        ))}
      </div>

      <p className="mt-2.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-navy-400">Skills to add</p>
      <ul className="mt-1 shrink-0 overflow-hidden rounded-xl border border-white/[0.08] bg-[#0B1426]/50">
        {[
          { skill: 'React', state: 'Missing', tone: 'rose' },
          { skill: 'Docker', state: 'Missing', tone: 'rose' },
          { skill: 'REST APIs', state: 'Strengthen', tone: 'amber' },
        ].map((row, index) => (
          <li
            key={row.skill}
            className={`flex items-center justify-between gap-3 px-3 py-1.5 ${index > 0 ? 'border-t border-white/5' : ''}`}
          >
            <span className="flex min-w-0 items-center gap-2">
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${row.tone === 'rose' ? 'bg-rose-400' : 'bg-amber-400'}`}
                aria-hidden="true"
              />
              <span className="truncate text-[13px] font-medium text-white">{row.skill}</span>
            </span>
            <span
              className={`shrink-0 text-[11.5px] font-medium ${row.tone === 'rose' ? 'text-rose-300' : 'text-amber-300'}`}
            >
              {row.state}
            </span>
          </li>
        ))}
      </ul>

      <p className="mt-auto border-t border-white/[0.08] pt-2 text-[11.5px] leading-relaxed text-navy-400">
        Illustrative example, not your data.
      </p>
    </PreviewShell>
  )
}

// ---------------------------------------------------------------------------
// Develop: labelled example of an ordered plan.
// ---------------------------------------------------------------------------

export function DevelopPreview() {
  const steps = [
    { skill: 'Python basics', state: 'Done', tone: 'done' },
    { skill: 'REST APIs', state: 'In progress', tone: 'active' },
    { skill: 'React', state: 'Next', tone: 'next' },
    { skill: 'Docker', state: 'Next', tone: 'next' },
    { skill: 'Build a project', state: 'Next', tone: 'next' },
  ]

  return (
    <PreviewShell title="Your learning roadmap" tag="Example">
      <ol className="relative space-y-1.5">
        {steps.map((step, index) => (
          <li key={step.skill} className="flex items-center gap-3">
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[10.5px] font-bold ${
                step.tone === 'done'
                  ? 'border-cyanx bg-cyanx text-[#0B1426]'
                  : step.tone === 'active'
                    ? 'border-brand-400 bg-[#0B1426] text-brand-300'
                    : 'border-white/15 bg-[#0B1426] text-navy-400'
              }`}
            >
              {step.tone === 'done' ? <CheckCircle2 size={13} /> : index + 1}
            </span>
            <p className="min-w-0 flex-1 truncate text-[13px] font-semibold text-white">{step.skill}</p>
            <span className={`shrink-0 text-[11.5px] ${step.tone === 'active' ? 'text-brand-300' : 'text-navy-400'}`}>
              {step.state}
            </span>
          </li>
        ))}
      </ol>

      <div className="mt-auto border-t border-white/[0.08] pt-2.5">
        <div className="flex items-center justify-between text-[11.5px] text-navy-400">
          <span>Progress</span>
          <span>1 of 5 done</span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
          <div className="h-full w-1/5 rounded-full bg-gradient-to-r from-cyanx to-brand-500" />
        </div>
      </div>
    </PreviewShell>
  )
}
