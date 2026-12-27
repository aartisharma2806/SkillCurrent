import { useEffect, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ArrowDownUp, Search } from 'lucide-react'
import { get, query } from '../lib/api'
import type { DemandResponse, TrendPoint } from '../lib/types'
import { useAsync } from '../lib/useAsync'
import {
  Card,
  CardHeader,
  ChangeBadge,
  ErrorNote,
  Note,
  PageHeader,
  Provenance,
  ProgressBar,
  Spinner,
} from '../components/ui'
import { CHART_COLORS, axisProps, gridProps, shortPeriod } from '../lib/charts'
import { SectionTabs, TREND_TABS } from '../components/SectionTabs'

export default function SkillDemand() {
  const [role, setRole] = useState('')
  const [location, setLocation] = useState('')
  const [experience, setExperience] = useState('')
  const [category, setCategory] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<'demand' | 'change' | 'name'>('demand')
  const [selectedSkill, setSelectedSkill] = useState<{ id: number; name: string } | null>(null)

  const params = query({
    role: role || undefined,
    location: location || undefined,
    experience_level: experience || undefined,
    category: category || undefined,
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
    limit: 60,
  })

  const { data, loading, error, reload } = useAsync<DemandResponse>(() => get(`/skills/demand${params}`), [
    role,
    location,
    experience,
    category,
    dateFrom,
    dateTo,
  ])

  // Auto-select the top skill so the trend chart immediately pairs an answer with evidence
  useEffect(() => {
    if (!selectedSkill && data?.items?.length) {
      setSelectedSkill({ id: data.items[0].skill_id, name: data.items[0].skill_name })
    }
  }, [data, selectedSkill])

  const trend = useAsync<{ series: { skill_id: number; skill_name: string; points: TrendPoint[] }[] }>(
    () => get(`/skills/trends${params}${selectedSkill ? `&skill_ids=${selectedSkill.id}` : ''}`),
    [params, selectedSkill?.id],
  )

  const rows = useMemo(() => {
    if (!data) return []
    let items = data.items.filter((item) =>
      item.skill_name.toLowerCase().includes(search.trim().toLowerCase()),
    )
    if (sort === 'demand') items = [...items].sort((a, b) => b.demand_percentage - a.demand_percentage)
    if (sort === 'change') items = [...items].sort((a, b) => (b.change_pp ?? -99) - (a.change_pp ?? -99))
    if (sort === 'name') items = [...items].sort((a, b) => a.skill_name.localeCompare(b.skill_name))
    return items
  }, [data, search, sort])

  const trendData = useMemo(() => {
    const series = trend.data?.series?.[0]
    if (!series) return []
    return series.points.map((point) => ({
      period: shortPeriod(point.period),
      demand: point.demand_percentage,
      listings: point.sample_size,
    }))
  }, [trend.data])

  return (
    <div className="animate-in">
      <SectionTabs tabs={TREND_TABS} />
      <PageHeader
        title="Skill demand"
        description="Share of filtered listings mentioning each skill, compared with the previous period."
      />

      <div className="sheet mb-5 flex flex-wrap items-end gap-3 p-4">
        <label className="min-w-[140px] flex-1">
          <span className="label">Role</span>
          <select className="input" value={role} onChange={(event) => setRole(event.target.value)}>
            <option value="">All roles</option>
            {data?.roles.map((item) => (
              <option key={item.name} value={item.name}>{item.name}</option>
            ))}
          </select>
        </label>
        <label className="min-w-[130px] flex-1">
          <span className="label">Location</span>
          <select className="input" value={location} onChange={(event) => setLocation(event.target.value)}>
            <option value="">All locations</option>
            {data?.locations.map((item) => (
              <option key={item.name} value={item.name}>{item.name}</option>
            ))}
          </select>
        </label>
        <label className="min-w-[120px] flex-1">
          <span className="label">Experience</span>
          <select className="input" value={experience} onChange={(event) => setExperience(event.target.value)}>
            <option value="">All levels</option>
            {data?.experience_levels.map((item) => (
              <option key={item.name} value={item.name}>{item.name}</option>
            ))}
          </select>
        </label>
        <label className="min-w-[140px] flex-1">
          <span className="label">Category</span>
          <select className="input" value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="">All categories</option>
            {data?.categories.map((item) => (
              <option key={item.name} value={item.name}>{item.name}</option>
            ))}
          </select>
        </label>
        <label className="min-w-[130px]">
          <span className="label">From</span>
          <input type="date" className="input" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} />
        </label>
        <label className="min-w-[130px]">
          <span className="label">To</span>
          <input type="date" className="input" value={dateTo} onChange={(event) => setDateTo(event.target.value)} />
        </label>
      </div>

      <ErrorNote error={error} onRetry={reload} />

      {loading && !data ? (
        <Spinner label="Computing demand" />
      ) : data ? (
        <>
          <div className="mb-5">
            <Note>
              <strong>{data.sample_size.toLocaleString()}</strong> eligible listings in filter. Compared against{' '}
              <strong>{data.comparison_basis}</strong> ({data.previous_sample.toLocaleString()} listings).{' '}
              {data.limitations}
            </Note>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
            <Card className="overflow-hidden xl:col-span-3">
              <CardHeader
                title="Demand table"
                subtitle="Select any row to plot its monthly demand trend"
                action={
                  <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                    <div className="relative min-w-0 flex-1 sm:flex-none">
                      <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-faint" />
                      <input
                        className="input h-8 w-full pl-7 text-xs sm:w-40"
                        placeholder="Filter skills"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                      />
                    </div>
                    <button
                      type="button"
                      className="btn-ghost btn-sm"
                      onClick={() =>
                        setSort(sort === 'demand' ? 'change' : sort === 'change' ? 'name' : 'demand')
                      }
                    >
                      <ArrowDownUp size={13} />
                      {sort === 'demand' ? 'Demand' : sort === 'change' ? 'Change' : 'Name'}
                    </button>
                  </div>
                }
              />
              <div className="max-h-[580px] overflow-x-auto overflow-y-auto">
                <table className="w-full min-w-[540px] border-collapse">
                  <thead className="sticky top-0 z-10 border-b border-line bg-surface">
                    <tr>
                      <th className="th">Skill</th>
                      <th className="th">Category</th>
                      <th className="th text-right">Listings</th>
                      <th className="th">Share</th>
                      <th className="th text-right">Change</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-subtle">
                    {rows.map((item) => {
                      const active = selectedSkill?.id === item.skill_id
                      return (
                        <tr
                          key={item.skill_id}
                          onClick={() => setSelectedSkill({ id: item.skill_id, name: item.skill_name })}
                          className={`cursor-pointer transition-colors ${
                            active ? 'bg-accent-soft' : 'hover:bg-canvas'
                          }`}
                        >
                          <td className="td font-semibold text-ink">{item.skill_name}</td>
                          <td className="td text-xs text-ink-muted">{item.category}</td>
                          <td className="td text-right text-xs text-ink-muted">{item.count}</td>
                          <td className="td">
                            <div className="flex items-center gap-2.5">
                              <div className="w-24">
                                <ProgressBar value={item.demand_percentage} />
                              </div>
                              <span className="w-11 text-right text-xs font-semibold text-ink tabular-nums">
                                {item.demand_percentage.toFixed(1)}%
                              </span>
                            </div>
                          </td>
                          <td className="td text-right">
                            <ChangeBadge value={item.change_pp} />
                          </td>
                        </tr>
                      )
                    })}
                    {rows.length === 0 && (
                      <tr>
                        <td className="td py-10 text-center text-ink-muted" colSpan={5}>
                          No skills match this filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <Provenance
                sampleSize={data.sample_size}
                dateRange={data.date_range}
                comparison={data.comparison_basis}
              />
            </Card>

            <div className="space-y-4 xl:col-span-2">
              <Card className="overflow-hidden">
                <CardHeader
                  title={selectedSkill ? `${selectedSkill.name} over time` : 'Monthly demand trend'}
                  subtitle={
                    selectedSkill
                      ? 'Monthly share of listings mentioning this skill'
                      : 'Select a skill in the table'
                  }
                />
                <div className="h-56 px-2 py-4">
                  {selectedSkill && trendData.length ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={trendData} margin={{ top: 5, right: 12, left: -16, bottom: 0 }}>
                        <CartesianGrid {...gridProps} vertical={false} />
                        <XAxis dataKey="period" {...axisProps} />
                        <YAxis unit="%" {...axisProps} />
                        <Tooltip formatter={(value: number) => `${Number(value).toFixed(1)}%`} />
                        <Line type="monotone" dataKey="demand" stroke="#0B6B6B" strokeWidth={2.25} dot={{ r: 2.5, fill: '#0B6B6B' }} />
                      </LineChart>
                    </ResponsiveContainer>
                  ) : (
                    <p className="py-16 text-center text-sm text-ink-muted">
                      {trend.loading ? 'Loading monthly trend…' : 'No monthly points for this skill.'}
                    </p>
                  )}
                </div>
                {selectedSkill && (
                  <div className="border-t border-line-subtle bg-canvas/60 px-5 py-2.5 text-xs text-ink-muted">
                    Monthly sample counts vary; hover points to inspect exact shares.
                  </div>
                )}
              </Card>

              <Card className="overflow-hidden">
                <CardHeader title="Category mix" subtitle="Listings per category" />
                <div className="h-52 px-2 py-3">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={data.categories} dataKey="count" nameKey="name" innerRadius={42} outerRadius={72}>
                        {data.categories.map((entry, index) => (
                          <Cell key={entry.name} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              <Card className="overflow-hidden">
                <CardHeader title="Experience mix" subtitle="Listings per level" />
                <div className="h-44 px-2 py-3">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.experience_levels} margin={{ top: 0, right: 8, left: -22, bottom: 0 }}>
                      <CartesianGrid {...gridProps} vertical={false} />
                      <XAxis dataKey="name" {...axisProps} />
                      <YAxis allowDecimals={false} {...axisProps} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#3E4C5E" radius={[3, 3, 0, 0]} barSize={22} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </div>
          </div>

          <p className="mt-4 text-xs text-ink-muted">
            Formula: Demand % = (listings mentioning skill ÷ eligible listings) × 100. Figures describe this stored sample only.
          </p>
        </>
      ) : null}
    </div>
  )
}
