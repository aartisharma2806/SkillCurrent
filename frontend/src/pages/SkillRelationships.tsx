import { useMemo, useState } from 'react'
import { Info, Network, Search } from 'lucide-react'
import { get, query } from '../lib/api'
import type { GraphMetrics, GraphResponse, RelatedSkill } from '../lib/types'
import { useAsync } from '../lib/useAsync'
import { layoutGraph } from '../lib/forceGraph'
import { Badge, Card, CardHeader, ErrorNote, Note, PageHeader, Provenance, Spinner } from '../components/ui'
import { SectionTabs, TREND_TABS } from '../components/SectionTabs'

const CATEGORY_COLORS: Record<string, string> = {
  'Programming Language': '#3B82F6',
  Frontend: '#60A5FA',
  Backend: '#16C7D5',
  Database: '#818cf8',
  'Data & Analytics': '#22b8c7',
  'AI & ML': '#fb7185',
  'Cloud & DevOps': '#fbbf24',
  Testing: '#34d399',
  Security: '#f59e0b',
  'Tools & Practice': '#64748b',
  Mobile: '#22b8c7',
  'Data Engineering': '#a78bfa',
}

export default function SkillRelationships() {
  const [role, setRole] = useState('')
  const [category, setCategory] = useState('')
  const [minStrength, setMinStrength] = useState(0.1)
  const [selected, setSelected] = useState<{ id: number; label: string } | null>(null)
  const [hovered, setHovered] = useState<number | null>(null)

  const graph = useAsync<GraphResponse>(
    () => get(`/skills/graph${query({ role: role || undefined, category: category || undefined, min_strength: minStrength, limit_nodes: 24 })}`),
    [role, category, minStrength],
  )
  const metrics = useAsync<GraphMetrics>(() => get('/skills/graph/metrics'), [])
  const roles = useAsync<{ roles: { role_name: string }[] }>(() => get('/roles'), [])
  const catalogue = useAsync<{ categories: string[] }>(() => get('/skills'), [])

  const related = useAsync<RelatedSkill[]>(
    () => (selected ? get(`/skills/${selected.id}/relationships?limit=10`) : Promise.resolve([])),
    [selected],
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
        title="Skill Relationships"
        description="See which skills usually appear together in the same job. Learn related skills in one go."
      />

      <div className="card mb-4 flex flex-wrap items-end gap-3 px-4 py-3">
        <label className="min-w-[150px] flex-1">
          <span className="label">Job role</span>
          <select className="input" value={role} onChange={(event) => setRole(event.target.value)}>
            <option value="">All roles</option>
            {roles.data?.roles.map((item) => (
              <option key={item.role_name} value={item.role_name}>{item.role_name}</option>
            ))}
          </select>
        </label>
        <label className="min-w-[150px] flex-1">
          <span className="label">Skill category</span>
          <select className="input" value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="">All categories</option>
            {catalogue.data?.categories.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
        </label>
        <label className="min-w-[180px] flex-1">
          <span className="label">Minimum edge strength: {minStrength.toFixed(2)}</span>
          <input
            type="range"
            min={0}
            max={0.6}
            step={0.02}
            value={minStrength}
            onChange={(event) => setMinStrength(Number(event.target.value))}
            className="w-full accent-teal-600"
          />
        </label>
      </div>

      <ErrorNote error={graph.error} onRetry={graph.reload} />

      {graph.loading && !graph.data ? (
        <Spinner label="Building the skill graph" />
      ) : graph.data ? (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <div className="xl:col-span-2 [transform:perspective(1100px)_rotateX(1.5deg)_rotateY(-1.5deg)] transition-transform duration-500 hover:[transform:perspective(1100px)_rotateX(0deg)_rotateY(0deg)] motion-reduce:[transform:none]">
            <Card>
            <CardHeader
              title="Co-occurrence graph"
              subtitle="Node size = listings that mention the skill. Click a node to inspect its connections."
            />
            <div className="w-full overflow-hidden px-2 py-2">
              {positioned.length === 0 ? (
                <p className="py-16 text-center text-sm text-navy-400">
                  No relationships meet the current filter. Lower the minimum strength or clear the filters.
                </p>
              ) : (
                <svg viewBox="0 0 760 460" className="h-[460px] w-full">
                  {graph.data.edges.map((edge) => {
                    const a = nodeMap.get(edge.source)
                    const b = nodeMap.get(edge.target)
                    if (!a || !b) return null
                    const highlighted =
                      hovered === null || hovered === a.id || hovered === b.id || selected?.id === a.id || selected?.id === b.id
                    return (
                      <line
                        key={`${edge.source}-${edge.target}`}
                        x1={a.x}
                        y1={a.y}
                        x2={b.x}
                        y2={b.y}
                        stroke={highlighted ? '#7fb3c9' : '#22354d'}
                        strokeWidth={0.6 + edge.strength * 3}
                        strokeOpacity={highlighted ? 0.55 : 0.18}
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
                      >
                        <circle
                          r={node.radius}
                          fill={CATEGORY_COLORS[node.category] ?? '#64748b'}
                          fillOpacity={active ? 0.95 : 0.72}
                          stroke={active ? '#0a1220' : 'white'}
                          strokeWidth={active ? 2 : 1.5}
                        />
                        <text
                          y={-(node.radius + 5)}
                          textAnchor="middle"
                          className="select-none"
                          fontSize={node.radius > 13 ? 11 : 9.5}
                          fill={active ? '#101b2e' : '#4a5f8c'}
                          fontWeight={active ? 700 : 500}
                        >
                          {node.label}
                        </text>
                      </g>
                    )
                  })}
                </svg>
              )}
            </div>
            <div className="flex flex-wrap gap-3 border-t border-navy-100 px-4 py-2.5 text-[11px] text-navy-500">
              {Array.from(new Set(positioned.map((node) => node.category))).map((name) => (
                <span key={name} className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ background: CATEGORY_COLORS[name] ?? '#64748b' }} />
                  {name}
                </span>
              ))}
            </div>
            <Provenance sampleSize={graph.data.sample_size} sources="Computed from extracted skills in the selected listings" />
          </Card>
          </div>

          <div className="space-y-4">
            <Card>
              <CardHeader
                title={selected ? selected.label : 'Explore a skill'}
                subtitle={selected ? 'Frequently listed together with' : 'Search the catalogue or click a node'}
              />
              {selected ? (
                related.loading ? (
                  <Spinner label="Loading connections" />
                ) : (
                  <div className="divide-y divide-white/10">
                    {(related.data ?? []).map((item) => (
                      <button
                        key={item.skill_id}
                        onClick={() => setSelected({ id: item.skill_id, label: item.skill_name })}
                        className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left hover:bg-[#111D32]/5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-white">{item.skill_name}</p>
                          <p className="text-[11px] text-navy-400">
                            {item.co_occurrence} shared listings · lift {item.lift}×
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-xs font-semibold text-navy-200">{item.confidence_pct.toFixed(0)}%</p>
                          <p className="text-[10px] text-navy-400">of {selected.label} listings</p>
                        </div>
                      </button>
                    ))}
                    {(related.data ?? []).length === 0 && (
                      <p className="px-4 py-6 text-center text-sm text-navy-400">No co-occurrences found.</p>
                    )}
                  </div>
                )
              ) : (
                <div className="px-4 py-6 text-center text-sm text-navy-400">
                  <Search size={18} className="mx-auto mb-2 text-navy-300" />
                  Select a node in the graph to see its connected skills.
                </div>
              )}
            </Card>

            <Card>
              <CardHeader title="Graph metrics" subtitle="NetworkX on the co-occurrence graph" />
              <div className="grid grid-cols-3 gap-2 px-4 py-3 text-center">
                <div className="rounded-lg bg-[#111D32]/5 py-2">
                  <p className="text-lg font-semibold text-white">{metrics.data?.nodes ?? '—'}</p>
                  <p className="text-[10px] uppercase tracking-wide text-navy-400">Nodes</p>
                </div>
                <div className="rounded-lg bg-[#111D32]/5 py-2">
                  <p className="text-lg font-semibold text-white">{metrics.data?.edges ?? '—'}</p>
                  <p className="text-[10px] uppercase tracking-wide text-navy-400">Edges</p>
                </div>
                <div className="rounded-lg bg-[#111D32]/5 py-2">
                  <p className="text-lg font-semibold text-white">{metrics.data?.density?.toFixed(2) ?? '—'}</p>
                  <p className="text-[10px] uppercase tracking-wide text-navy-400">Density</p>
                </div>
              </div>
              {metrics.data?.communities?.length ? (
                <div className="space-y-2 border-t border-navy-100 px-4 py-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-navy-400">Skill clusters</p>
                  {metrics.data.communities.slice(0, 3).map((group, index) => (
                    <div key={index} className="flex flex-wrap gap-1">
                      {group.slice(0, 5).map((name) => (
                        <span key={name} className="chip">{name}</span>
                      ))}
                    </div>
                  ))}
                </div>
              ) : null}
              <div className="border-t border-navy-100 px-4 py-3">
                <Note>
                  <span className="inline-flex items-start gap-1">
                    <Info size={12} className="mt-0.5" />
                    <span>
                      Co-occurrence shows that employers ask for these skills together. It does not prove that one
                      skill is a prerequisite of the other.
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
