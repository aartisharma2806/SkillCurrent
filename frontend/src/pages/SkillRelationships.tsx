import { useMemo, useState } from 'react'
import { Info, Search } from 'lucide-react'
import { get, query } from '../lib/api'
import type { GraphMetrics, GraphResponse, RelatedSkill } from '../lib/types'
import { useAsync } from '../lib/useAsync'
import { layoutGraph } from '../lib/forceGraph'
import { Card, CardHeader, ErrorNote, Note, PageHeader, Provenance, Spinner } from '../components/ui'
import { SectionTabs, TREND_TABS } from '../components/SectionTabs'

const CATEGORY_COLORS: Record<string, string> = {
  'Programming Language': '#0B6B6B',
  Frontend: '#2E627A',
  Backend: '#3E4C5E',
  Database: '#5A6778',
  'Data & Analytics': '#1F7A4C',
  'AI & ML': '#9B2535',
  'Cloud & DevOps': '#B86D0B',
  Testing: '#4F7765',
  Security: '#8A4E04',
  'Tools & Practice': '#7A8594',
  Mobile: '#148080',
  'Data Engineering': '#4A5568',
}

export default function SkillRelationships() {
  const [role, setRole] = useState('')
  const [category, setCategory] = useState('')
  const [minStrength, setMinStrength] = useState(0.1)
  const [selected, setSelected] = useState<{ id: number; label: string } | null>(null)
  const [hovered, setHovered] = useState<number | null>(null)

  const graph = useAsync<GraphResponse>(
    () =>
      get(
        `/skills/graph${query({
          role: role || undefined,
          category: category || undefined,
          min_strength: minStrength,
          limit_nodes: 24,
        })}`,
      ),
    [role, category, minStrength],
  )
  const metrics = useAsync<GraphMetrics>(() => get('/skills/graph/metrics'), [])
  const roles = useAsync<{ roles: { role_name: string }[] }>(() => get('/roles'), [])
  const catalogue = useAsync<{ categories: string[] }>(() => get('/skills'), [])

  const related = useAsync<RelatedSkill[]>(
    () => (selected ? get(`/skills/${selected.id}/relationships?limit=10`) : Promise.resolve([])),
    [selected?.id],
  )

  const positioned = useMemo(
    () => (graph.data ? layoutGraph(graph.data.nodes, graph.data.edges) : []),
    [graph.data],
  )
  const nodeMap = useMemo(() => new Map(positioned.map((node) => [node.id, node])), [positioned])

  return (
    <div className="animate-in">
      <SectionTabs tabs={TREND_TABS} />
      <PageHeader
        title="Skill relationships"
        description="Skills that commonly appear together inside the same job descriptions."
      />

      <div className="sheet mb-5 flex flex-wrap items-end gap-4 p-4">
        <label className="min-w-[160px] flex-1">
          <span className="label">Job role</span>
          <select className="input" value={role} onChange={(event) => setRole(event.target.value)}>
            <option value="">All roles</option>
            {roles.data?.roles.map((item) => (
              <option key={item.role_name} value={item.role_name}>{item.role_name}</option>
            ))}
          </select>
        </label>
        <label className="min-w-[160px] flex-1">
          <span className="label">Category</span>
          <select className="input" value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="">All categories</option>
            {catalogue.data?.categories.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
        </label>
        <label className="min-w-[190px] flex-1">
          <span className="label tabular-nums">Minimum edge strength: {minStrength.toFixed(2)}</span>
          <input
            type="range"
            min={0}
            max={0.6}
            step={0.02}
            value={minStrength}
            onChange={(event) => setMinStrength(Number(event.target.value))}
            className="mt-2 w-full accent-accent"
          />
        </label>
      </div>

      <ErrorNote error={graph.error} onRetry={graph.reload} />

      {graph.loading && !graph.data ? (
        <Spinner label="Building skill graph" />
      ) : graph.data ? (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <Card className="overflow-hidden xl:col-span-2">
            <CardHeader
              title="Co-occurrence graph"
              subtitle="Node size reflects listing count. Click any node to inspect related skills."
            />
            <div className="w-full overflow-x-auto bg-surface/40 px-2 py-2">
              {positioned.length === 0 ? (
                <p className="py-16 text-center text-sm text-ink-muted">
                  No relationships meet the current filter. Lower minimum strength or clear filters.
                </p>
              ) : (
                <svg
                  viewBox="0 0 760 460"
                  className="h-[320px] w-full min-w-[320px] sm:h-[460px]"
                  role="img"
                  aria-label="Interactive skill co-occurrence graph"
                >
                  {graph.data.edges.map((edge) => {
                    const a = nodeMap.get(edge.source)
                    const b = nodeMap.get(edge.target)
                    if (!a || !b) return null
                    const highlighted =
                      hovered === null ||
                      hovered === a.id ||
                      hovered === b.id ||
                      selected?.id === a.id ||
                      selected?.id === b.id
                    return (
                      <line
                        key={`${edge.source}-${edge.target}`}
                        x1={a.x}
                        y1={a.y}
                        x2={b.x}
                        y2={b.y}
                        stroke={highlighted ? '#9AA6B5' : '#E5E9EE'}
                        strokeWidth={0.75 + edge.strength * 3}
                        strokeOpacity={highlighted ? 0.78 : 0.45}
                      />
                    )
                  })}
                  {positioned.map((node) => {
                    const active = hovered === node.id || selected?.id === node.id
                    return (
                      <g
                        key={node.id}
                        transform={`translate(${node.x},${node.y})`}
                        onClick={() => setSelected({ id: node.id, label: node.label })}
                        onMouseEnter={() => setHovered(node.id)}
                        onMouseLeave={() => setHovered(null)}
                        className="cursor-pointer"
                        role="button"
                        tabIndex={0}
                        aria-label={`Inspect ${node.label}`}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            setSelected({ id: node.id, label: node.label })
                          }
                        }}
                      >
                        <circle
                          r={node.radius}
                          fill={CATEGORY_COLORS[node.category] ?? '#47505C'}
                          fillOpacity={active ? 1 : 0.85}
                          stroke={active ? 'var(--ink)' : 'var(--canvas)'}
                          strokeWidth={active ? 2.5 : 1.75}
                        />
                        <text
                          y={-(node.radius + 7)}
                          textAnchor="middle"
                          className="select-none"
                          fontSize={node.radius > 13 ? 11.5 : 10.5}
                          fill={active ? 'var(--ink)' : 'var(--ink-secondary)'}
                          fontWeight={active ? 700 : 500}
                          stroke="var(--canvas)"
                          strokeWidth={4}
                          strokeLinejoin="round"
                          paintOrder="stroke"
                        >
                          {node.label}
                        </text>
                      </g>
                    )
                  })}
                </svg>
              )}
            </div>
            <div className="flex flex-wrap gap-3 border-t border-line-subtle px-5 py-3 text-xs text-ink-secondary">
              {Array.from(new Set(positioned.map((node) => node.category))).map((name) => (
                <span key={name} className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ background: CATEGORY_COLORS[name] ?? '#47505C' }}
                  />
                  {name}
                </span>
              ))}
            </div>
            <Provenance
              sampleSize={graph.data.sample_size}
              sources="Computed from extracted skills in the filtered listings"
            />
          </Card>

          <div className="space-y-4">
            <Card className="overflow-hidden">
              <CardHeader
                title={selected ? selected.label : 'Inspect a skill'}
                subtitle={selected ? 'Frequently listed together with' : 'Click any node in the graph'}
              />
              {selected ? (
                related.loading ? (
                  <Spinner label="Loading connections" />
                ) : (
                  <div className="divide-y divide-line-subtle">
                    {(related.data ?? []).map((item) => (
                      <button
                        key={item.skill_id}
                        type="button"
                        onClick={() => setSelected({ id: item.skill_id, label: item.skill_name })}
                        className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left transition-colors hover:bg-canvas"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ink">{item.skill_name}</p>
                          <p className="text-xs text-ink-muted tabular-nums">
                            {item.co_occurrence} shared listings · lift {item.lift}×
                          </p>
                        </div>
                        <div className="shrink-0 text-right tabular-nums">
                          <p className="text-xs font-semibold text-ink">{item.confidence_pct.toFixed(0)}%</p>
                          <p className="text-[11px] text-ink-muted">co-mention</p>
                        </div>
                      </button>
                    ))}
                    {(related.data ?? []).length === 0 && (
                      <p className="px-5 py-8 text-center text-sm text-ink-muted">No co-occurrences found.</p>
                    )}
                  </div>
                )
              ) : (
                <div className="px-5 py-8 text-center text-sm text-ink-muted">
                  <Search size={18} className="mx-auto mb-2 text-ink-faint" />
                  Select a node to inspect connected skills and lift scores.
                </div>
              )}
            </Card>

            <Card className="overflow-hidden">
              <CardHeader title="Graph metrics" subtitle="Computed over the co-occurrence network" />
              <div className="grid grid-cols-3 divide-x divide-line-subtle border-b border-line-subtle text-center">
                <div className="px-3 py-3.5">
                  <p className="text-[20px] font-semibold text-ink tabular-nums">{metrics.data?.nodes ?? '—'}</p>
                  <p className="text-xs text-ink-muted">Nodes</p>
                </div>
                <div className="px-3 py-3.5">
                  <p className="text-[20px] font-semibold text-ink tabular-nums">{metrics.data?.edges ?? '—'}</p>
                  <p className="text-xs text-ink-muted">Edges</p>
                </div>
                <div className="px-3 py-3.5">
                  <p className="text-[20px] font-semibold text-ink tabular-nums">
                    {metrics.data?.density?.toFixed(2) ?? '—'}
                  </p>
                  <p className="text-xs text-ink-muted">Density</p>
                </div>
              </div>
              {metrics.data?.communities?.length ? (
                <div className="space-y-2.5 border-b border-line-subtle px-5 py-3.5">
                  <p className="text-xs font-medium text-ink-muted">Detected clusters</p>
                  {metrics.data.communities.slice(0, 3).map((group, index) => (
                    <div key={index} className="flex flex-wrap gap-1.5">
                      {group.slice(0, 5).map((name) => (
                        <span key={name} className="chip">{name}</span>
                      ))}
                    </div>
                  ))}
                </div>
              ) : null}
              <div className="p-4">
                <Note>
                  <span className="inline-flex items-start gap-1.5">
                    <Info size={13} className="mt-0.5 shrink-0" />
                    <span>
                      Co-occurrence means employers mention two skills together. It does not imply one is a strict prerequisite of the other.
                    </span>
                  </span>
                </Note>
              </div>
            </Card>
          </div>
        </div>
      ) : null}
    </div>
  )
}
