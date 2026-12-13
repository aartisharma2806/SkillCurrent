import { useMemo, useState } from 'react'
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
  Badge,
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
import { CHART_COLORS, axisProps, shortPeriod } from '../lib/charts'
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

  const trend = useAsync<{ series: { skill_id: number; skill_name: string; points: TrendPoint[] }[] }>(
    () => get(`/skills/trends${params}${selectedSkill ? `&skill_ids=${selectedSkill.id}` : ''}`),
    [params, selectedSkill],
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
        title="Skill Trends"
        description="See which skills jobs ask for most. Demand is the share of listings that mention a skill."
      />
      <div className="mb-4">
        <Note>
          How to read this: 20% demand means 1 in 5 listings asks for that skill in the current
          filter. Change shows the difference against the previous period.
        </Note>
      </div>

      <div className="card mb-4 flex flex-wrap items-end gap-3 px-4 py-3">
        <label className="min-w-[140px] flex-1">
          <span className="label">Role</span>
          <select className="input" value={role} onChange={(event) => setRole(event.target.value)}>
            <option value="">All roles</option>
            {data?.roles.map((item) => (
              <option key={item.name} value={item.name}>{item.name}</option>
            ))}
          </select>
        </label>
        <label className="min-w-[140px] flex-1">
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
          <div className="mb-4">
            <Note>
              {data.sample_size.toLocaleString()} eligible listings in the filter. Previous-period comparison:{' '}
              <strong>{data.comparison_basis}</strong> ({data.previous_sample.toLocaleString()} listings).{' '}
              {data.limitations}
            </Note>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
            <Card className="xl:col-span-3">
              <CardHeader
                title="Skill demand table"
                subtitle="Click a skill to see its monthly trend"
                action={
                  <div className="flex items-center gap-2">
                    <div className="relative">
                      <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-navy-300" />
                      <input
                        className="input h-8 w-40 pl-7 text-xs"
                        placeholder="Filter skills"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                      />
                    </div>
                    <button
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
              <div className="max-h-[560px] overflow-x-auto overflow-y-auto">
                <table className="w-full">
                  <thead className="sticky top-0 bg-[#111D32] shadow-[0_1px_0_#1d2f47]">
                    <tr>
                      <th className="th">Skill</th>
                      <th className="th">Category</th>
                      <th className="th text-right">Listings</th>
                      <th className="th">Demand</th>
                      <th className="th text-right">Change</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {rows.map((item) => (
                      <tr
                        key={item.skill_id}
                        onClick={() => setSelectedSkill({ id: item.skill_id, name: item.skill_name })}
                        className={`cursor-pointer transition-colors hover:bg-[#111D32]/5 ${
                          selectedSkill?.id === item.skill_id ? 'bg-teal-50/40' : ''
                        }`}
                      >
                        <td className="td font-medium text-white">{item.skill_name}</td>
                        <td className="td text-xs text-navy-400">{item.category}</td>
                        <td className="td text-right text-xs">{item.count}</td>
                        <td className="td">
                          <div className="flex items-center gap-2">
                            <div className="w-24">
                              <ProgressBar value={item.demand_percentage} />
                            </div>
                            <span className="text-xs font-semibold text-navy-200">
                              {item.demand_percentage.toFixed(1)}%
                            </span>
                          </div>
                        </td>
                        <td className="td text-right">
                          <ChangeBadge value={item.change_pp} />
                        </td>
                      </tr>
                    ))}
                    {rows.length === 0 && (
                      <tr>
                        <td className="td text-center text-navy-400" colSpan={5}>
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
              <Card>
                <CardHeader
                  title={selectedSkill ? `${selectedSkill.name} — monthly demand` : 'Monthly demand trend'}
                  subtitle={
                    selectedSkill
                      ? 'Share of listings per month that mention this skill'
                      : 'Select a skill in the table to plot its trend'
                  }
                />
                <div className="h-56 px-2 py-3">
                  {selectedSkill && trendData.length ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={trendData} margin={{ top: 5, right: 12, left: -16, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1d2f47" vertical={false} />
                        <XAxis dataKey="period" {...axisProps} />
                        <YAxis unit="%" {...axisProps} />
                        <Tooltip formatter={(value: number) => `${Number(value).toFixed(1)}%`} />
                        <Line type="monotone" dataKey="demand" stroke="#16C7D5" strokeWidth={2} dot={{ r: 2 }} />
                      </LineChart>
                    </ResponsiveContainer>
                  ) : (
                    <p className="py-14 text-center text-sm text-navy-400">
                      {selectedSkill ? 'No trend data.' : 'Choose a skill to see its trend.'}
                    </p>
                  )}
                </div>
                {selectedSkill && (
                  <div className="border-t border-navy-100 px-4 py-2.5 text-[11px] text-navy-400">
                    Monthly sample size varies; hover a point to see the demand value.
                  </div>
                )}
              </Card>

              <Card>
                <CardHeader title="Category distribution" subtitle="Listings mentioning each category" />
                <div className="h-52 px-2 py-2">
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

              <Card>
                <CardHeader title="Demand by experience level" subtitle="Listings per experience level" />
                <div className="h-44 px-2 py-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.experience_levels} margin={{ top: 0, right: 8, left: -22, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1d2f47" vertical={false} />
                      <XAxis dataKey="name" {...axisProps} />
                      <YAxis allowDecimals={false} {...axisProps} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#60A5FA" radius={[4, 4, 0, 0]} barSize={22} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3 text-[11px] text-navy-400">
            <Badge tone="teal">Formula</Badge>
            Skill demand % = (listings mentioning the skill ÷ eligible listings) × 100. Percentages describe this
            sample, not the whole job market.
          </div>
        </>
      ) : null}
    </div>
  )
}
