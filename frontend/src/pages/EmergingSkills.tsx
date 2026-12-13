import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowDownRight, ArrowUpRight, Sparkles } from 'lucide-react'
import { get, query } from '../lib/api'
import type { EmergingResponse } from '../lib/types'
import { useAsync } from '../lib/useAsync'
import { Badge, Card, CardHeader, ChangeBadge, ErrorNote, Note, PageHeader, Provenance, Spinner } from '../components/ui'
import { axisProps } from '../lib/charts'
import { SectionTabs, TREND_TABS } from '../components/SectionTabs'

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
  const growthChart = (data?.items ?? [])
    .filter((item) => item.status !== 'stable')
    .slice(0, 10)
    .map((item) => ({ name: item.skill_name, change: item.change_pp }))

  return (
    <div className="animate-in">
      <SectionTabs tabs={TREND_TABS} />
      <PageHeader
        title="Emerging Skills"
        description="Two equal-length windows are compared. A skill is 'emerging' when its share of listings rises by at least 2 percentage points, and both windows have enough listings."
        actions={
          <div className="flex items-center gap-2">
            <select className="input h-9 w-auto" value={recentDays} onChange={(event) => setRecentDays(Number(event.target.value))}>
              <option value={60}>60-day windows</option>
              <option value={90}>90-day windows</option>
              <option value={180}>180-day windows</option>
            </select>
            <select className="input h-9 w-auto" value={minSample} onChange={(event) => setMinSample(Number(event.target.value))}>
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
          <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Card className="p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-navy-400">Recent window</p>
              <p className="mt-1 text-sm font-semibold text-white">
                {data.window_recent.start} → {data.window_recent.end}
              </p>
              <p className="mt-0.5 text-xs text-navy-500">{data.window_recent.sample} listings</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-navy-400">Previous window</p>
              <p className="mt-1 text-sm font-semibold text-white">
                {data.window_previous.start} → {data.window_previous.end}
              </p>
              <p className="mt-0.5 text-xs text-navy-500">{data.window_previous.sample} listings</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-navy-400">Minimum sample threshold</p>
              <p className="mt-1 text-sm font-semibold text-white">{data.min_sample_threshold} listings</p>
              <p className="mt-0.5 text-xs text-navy-500">Skills below this are never classified</p>
            </Card>
          </div>

          <div className="mb-4">
            <Note tone="warn">
              Emerging means "rising inside this sample". It does not predict the future. {data.limitations}
            </Note>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
            <Card className="xl:col-span-3">
              <div className="flex flex-wrap gap-1 border-b border-navy-100 px-3 py-2">
                {TABS.map((item) => (
                  <button
                    key={item.key}
                    onClick={() => setTab(item.key)}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      tab === item.key ? 'bg-brand-600 text-white' : 'text-navy-500 hover:bg-[#111D32]/5'
                    }`}
                  >
                    {item.label}
                    <span className="ml-1.5 opacity-70">
                      {data.items.filter((entry) => entry.status === item.key).length}
                    </span>
                  </button>
                ))}
              </div>
              <div className="divide-y divide-white/10">
                {items.length === 0 && (
                  <p className="px-4 py-10 text-center text-sm text-navy-400">
                    No skills in this group for the current windows. Try a longer window or a lower threshold.
                  </p>
                )}
                {items.map((item) => (
                  <div key={item.skill_id} className="px-4 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 text-sm font-semibold text-white">
                          {item.skill_name}
                          <Badge tone={item.status === 'declining' ? 'red' : item.status === 'new' ? 'violet' : 'green'}>
                            {item.status}
                          </Badge>
                        </p>
                        <p className="mt-0.5 text-[11px] text-navy-400">{item.category}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-semibold text-white">{item.recent_percentage.toFixed(1)}%</p>
                        <ChangeBadge value={item.change_pp} />
                      </div>
                    </div>
                    <div className="mt-2 flex items-center gap-3 text-[11px] text-navy-500">
                      <span className="inline-flex items-center gap-1">
                        {item.change_pp >= 0 ? <ArrowUpRight size={12} className="text-emerald-400" /> : <ArrowDownRight size={12} className="text-rose-400" />}
                        {item.previous_percentage.toFixed(1)}% → {item.recent_percentage.toFixed(1)}%
                      </span>
                      <span>
                        {item.previous_count} → {item.recent_count} listings
                      </span>
                    </div>
                    <p className="mt-1.5 rounded-md bg-[#111D32]/5 px-2.5 py-1.5 text-[11px] leading-relaxed text-navy-200">
                      {item.explanation}
                    </p>
                  </div>
                ))}
              </div>
            </Card>

            <div className="space-y-4 xl:col-span-2">
              <Card>
                <CardHeader title="Change in share of listings" subtitle="Percentage points, recent minus previous" />
                <div className="h-80 px-2 py-3">
                  {growthChart.length ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={growthChart} layout="vertical" margin={{ top: 0, right: 16, left: 8, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1d2f47" horizontal={false} />
                        <XAxis type="number" unit="pp" {...axisProps} />
                        <YAxis type="category" dataKey="name" width={108} {...axisProps} />
                        <Tooltip formatter={(value: number) => `${Number(value).toFixed(1)} pp`} />
                        <Bar dataKey="change" radius={[0, 4, 4, 0]} barSize={11}>
                          {growthChart.map((entry) => (
                            <Cell key={entry.name} fill={entry.change >= 0 ? '#34d399' : '#fb7185'} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <p className="py-16 text-center text-sm text-navy-400">No movement in this sample.</p>
                  )}
                </div>
              </Card>

              <Card>
                <CardHeader title="How the classification works" />
                <div className="space-y-2 px-4 py-3 text-xs leading-relaxed text-navy-200">
                  <p className="flex gap-2">
                    <Sparkles size={14} className="mt-0.5 shrink-0 text-teal-400" />
                    <span>
                      <strong>Emerging:</strong> share rises by 2 pp or more and the growth is at least 15%.
                    </span>
                  </p>
                  <p>
                    <strong>New:</strong> no mentions in the previous window and at least 3 in the recent window.
                  </p>
                  <p>
                    <strong>Declining:</strong> share falls by 2 pp or more.
                  </p>
                  <p>
                    <strong>Stable:</strong> everything else. A skill with fewer than 2 recent mentions is left out.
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
