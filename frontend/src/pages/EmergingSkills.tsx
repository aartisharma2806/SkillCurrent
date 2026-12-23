import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowDownRight, ArrowUpRight, Sparkles } from 'lucide-react'
import { get, query } from '../lib/api'
import type { EmergingResponse } from '../lib/types'
import { useAsync } from '../lib/useAsync'
import { Badge, Card, CardHeader, ChangeBadge, ErrorNote, Note, PageHeader, Provenance, Spinner } from '../components/ui'
import { axisProps, gridProps } from '../lib/charts'
import { SectionTabs, TREND_TABS } from '../components/SectionTabs'
import { AnimatedCard } from '../components/AnimatedCard'

const TABS = [
  { key: 'emerging', label: 'Fast growing' },
  { key: 'new', label: 'Newly observed' },
  { key: 'declining', label: 'Declining' },
  { key: 'stable', label: 'Stable' },
] as const

export default function EmergingSkills() {
  const [recentDays, setRecentDays] = useState(90)
  const [minSample, setMinSample] = useState(10)
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('emerging')

  const { data, loading, error, reload } = useAsync<EmergingResponse>(
    () => get(`/skills/emerging${query({ recent_days: recentDays, min_sample: minSample })}`),
    [recentDays, minSample],
  )

  const items = data?.items.filter((item) => item.status === tab) ?? []
  const featured = useMemo(
    () => (data?.items ?? []).filter((item) => item.status === 'emerging' || item.status === 'new').slice(0, 3),
    [data],
  )
  const growthChart = (data?.items ?? [])
    .filter((item) => item.status !== 'stable')
    .slice(0, 10)
    .map((item) => ({ name: item.skill_name, change: item.change_pp }))

  return (
    <div className="animate-in">
      <SectionTabs tabs={TREND_TABS} />
      <PageHeader
        title="Emerging skills"
        description="Compares two equal-length windows inside stored listings. Rising skills increase by at least 2 percentage points with enough samples in both windows."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              className="input h-9 w-auto text-[13px]"
              value={recentDays}
              onChange={(event) => setRecentDays(Number(event.target.value))}
              aria-label="Comparison window length"
            >
              <option value={60}>60-day windows</option>
              <option value={90}>90-day windows</option>
              <option value={180}>180-day windows</option>
            </select>
            <select
              className="input h-9 w-auto text-[13px]"
              value={minSample}
              onChange={(event) => setMinSample(Number(event.target.value))}
              aria-label="Minimum listings threshold"
            >
              <option value={5}>Min 5 listings</option>
              <option value={10}>Min 10 listings</option>
              <option value={20}>Min 20 listings</option>
            </select>
          </div>
        }
      />

      <ErrorNote error={error} onRetry={reload} />

      {loading && !data ? (
        <Spinner label="Comparing time windows" />
      ) : data ? (
        <>
          <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Card className="p-4">
              <p className="text-xs font-medium text-ink-muted">Recent window</p>
              <p className="mt-1 text-[15px] font-semibold text-ink tabular-nums">
                {data.window_recent.start} to {data.window_recent.end}
              </p>
              <p className="mt-0.5 text-xs text-ink-muted tabular-nums">{data.window_recent.sample} listings</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-medium text-ink-muted">Previous window</p>
              <p className="mt-1 text-[15px] font-semibold text-ink tabular-nums">
                {data.window_previous.start} to {data.window_previous.end}
              </p>
              <p className="mt-0.5 text-xs text-ink-muted tabular-nums">{data.window_previous.sample} listings</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-medium text-ink-muted">Minimum sample threshold</p>
              <p className="mt-1 text-[15px] font-semibold text-ink tabular-nums">
                {data.min_sample_threshold} listings
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">Below this threshold skills stay unclassified</p>
            </Card>
          </div>

          <div className="mb-5">
            <Note tone="warn">
              Emerging means rising inside this stored sample. It is not a market-wide forecast. {data.limitations}
            </Note>
          </div>

          {featured.length > 0 && (
            <div className="mb-5 grid grid-cols-1 gap-3.5 md:grid-cols-3">
              {featured.map((item, idx) => (
                <AnimatedCard key={item.skill_id} as="div" index={idx} className="h-full">
                  <div className="flex-1 pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[14.5px] font-semibold text-ink transition-colors group-hover:text-accent">
                          {item.skill_name}
                        </p>
                        <p className="mt-0.5 text-xs text-ink-muted">{item.category}</p>
                      </div>
                      <Badge tone={item.status === 'new' ? 'blue' : 'green'}>{item.status}</Badge>
                    </div>
                    <p className="mt-3 text-[22px] font-semibold leading-none tracking-[-0.02em] text-status-pos-ink tabular-nums">
                      {item.change_pp >= 0 ? '+' : ''}
                      {item.change_pp.toFixed(1)} pp
                    </p>
                  </div>
                  <div className="flex items-center justify-between border-t border-line-subtle pt-2.5 text-xs text-ink-muted tabular-nums">
                    <span>{item.previous_percentage.toFixed(1)}% → {item.recent_percentage.toFixed(1)}%</span>
                    <span>{item.recent_count} listings</span>
                  </div>
                </AnimatedCard>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
            <Card className="overflow-hidden xl:col-span-3">
              <div className="flex flex-wrap gap-5 border-b border-line px-5" role="tablist" aria-label="Skill status">
                {TABS.map((item) => {
                  const count = data.items.filter((entry) => entry.status === item.key).length
                  const active = tab === item.key
                  return (
                    <button
                      key={item.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setTab(item.key)}
                      className={`border-b-2 py-3 text-[13px] font-medium transition-colors tabular-nums ${
                        active
                          ? 'border-accent text-ink'
                          : 'border-transparent text-ink-muted hover:text-ink'
                      }`}
                    >
                      {item.label} <span className="ml-1 text-xs text-ink-faint">{count}</span>
                    </button>
                  )
                })}
              </div>

              <div className="divide-y divide-line-subtle">
                {items.length === 0 && (
                  <p className="px-5 py-12 text-center text-sm text-ink-muted">
                    No skills in this group for the selected windows. Try a longer window or lower sample threshold.
                  </p>
                )}
                {items.map((item) => (
                  <div key={item.skill_id} className="px-5 py-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-[14.5px] font-semibold text-ink">{item.skill_name}</p>
                          <Badge tone={item.status === 'declining' ? 'red' : item.status === 'new' ? 'blue' : item.status === 'emerging' ? 'green' : 'slate'}>
                            {item.status}
                          </Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-ink-muted">{item.category}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-[15px] font-semibold text-ink tabular-nums">
                          {item.recent_percentage.toFixed(1)}%
                        </p>
                        <ChangeBadge value={item.change_pp} />
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        {item.change_pp >= 0 ? (
                          <ArrowUpRight size={13} className="text-status-pos" />
                        ) : (
                          <ArrowDownRight size={13} className="text-status-neg" />
                        )}
                        {item.previous_percentage.toFixed(1)}% → {item.recent_percentage.toFixed(1)}%
                      </span>
                      <span>
                        {item.previous_count} → {item.recent_count} listings
                      </span>
                    </div>

                    <p className="mt-2 rounded-lg bg-canvas px-3 py-2 text-xs leading-relaxed text-ink-secondary">
                      {item.explanation}
                    </p>
                  </div>
                ))}
              </div>
            </Card>

            <div className="space-y-4 xl:col-span-2">
              <Card className="overflow-hidden">
                <CardHeader title="Change in listing share" subtitle="Percentage points, recent minus previous" />
                <div className="h-80 px-2 py-4">
                  {growthChart.length ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={growthChart} layout="vertical" margin={{ top: 0, right: 16, left: 8, bottom: 0 }}>
                        <CartesianGrid {...gridProps} horizontal={false} />
                        <XAxis type="number" unit="pp" {...axisProps} />
                        <YAxis type="category" dataKey="name" width={108} {...axisProps} />
                        <Tooltip formatter={(value: number) => `${Number(value).toFixed(1)} pp`} />
                        <Bar dataKey="change" radius={[0, 3, 3, 0]} barSize={11}>
                          {growthChart.map((entry) => (
                            <Cell key={entry.name} fill={entry.change >= 0 ? '#1F7A4C' : '#B33242'} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <p className="py-16 text-center text-sm text-ink-muted">No movement in this selection.</p>
                  )}
                </div>
              </Card>

              <Card className="overflow-hidden">
                <CardHeader title="Classification rules" />
                <div className="space-y-2.5 px-5 py-4 text-[13px] leading-relaxed text-ink-secondary">
                  <p className="flex gap-2">
                    <Sparkles size={14} className="mt-1 shrink-0 text-accent" />
                    <span>
                      <strong className="font-semibold text-ink">Emerging:</strong> share rises by 2 pp or more and relative growth is at least 15%.
                    </span>
                  </p>
                  <p>
                    <strong className="font-semibold text-ink">New:</strong> zero mentions in the previous window and at least 3 in the recent window.
                  </p>
                  <p>
                    <strong className="font-semibold text-ink">Declining:</strong> share falls by 2 pp or more.
                  </p>
                  <p>
                    <strong className="font-semibold text-ink">Stable:</strong> all other skills with at least 2 recent mentions.
                  </p>
                </div>
                <Provenance
                  sampleSize={data.window_recent.sample}
                  dateRange={{ from: data.window_recent.start, to: data.window_recent.end }}
                />
              </Card>
            </div>
          </div>
        </>
      ) : null}
    </div>
  )
}
