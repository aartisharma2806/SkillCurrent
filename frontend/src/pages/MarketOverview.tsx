import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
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
import {
  BriefcaseBusiness,
  CalendarClock,
  Database,
  Layers,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react'
import { get, query } from '../lib/api'
import type { Overview as OverviewData } from '../lib/types'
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
  StatCard,
} from '../components/ui'
import { CHART_COLORS, axisProps, shortPeriod } from '../lib/charts'
import { SectionTabs, TREND_TABS } from '../components/SectionTabs'

const RANGES = [
  { label: 'All time', months: 0 },
  { label: 'Last 3 months', months: 3 },
  { label: 'Last 6 months', months: 6 },
  { label: 'Last 12 months', months: 12 },
]

function isoDaysAgo(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() - days)
  return date.toISOString().slice(0, 10)
}

export default function Overview() {
  const [role, setRole] = useState('')
  const [location, setLocation] = useState('')
  const [experience, setExperience] = useState('')
  const [category, setCategory] = useState('')
  const [range, setRange] = useState(0)

  const dateFrom = range === 0 ? '' : isoDaysAgo(range * 30)

  const params = query({
    role: role || undefined,
    location: location || undefined,
    experience_level: experience || undefined,
    category: category || undefined,
    date_from: dateFrom || undefined,
  })

  const { data, loading, error, reload } = useAsync<OverviewData>(() => get(`/overview${params}`), [
    role,
    location,
    experience,
    category,
    dateFrom,
  ])

  const filters = data?.breakdown
  const trend = useMemo(() => {
    if (!data) return []
    const periods = new Set<string>()
    data.top_series.forEach((series) => series.points.forEach((point) => periods.add(point.period)))
    return Array.from(periods)
      .sort()
      .map((period) => {
        const row: Record<string, string | number> = { period: shortPeriod(period) }
        data.top_series.forEach((series) => {
          const point = series.points.find((item) => item.period === period)
          if (point) row[series.skill_name] = point.demand_percentage
        })
        return row
      })
  }, [data])

  const topSkills = data?.top_skills.slice(0, 10) ?? []
  const categoryData = data?.breakdown.categories.slice(0, 7) ?? []
  const emerging = data?.emerging_highlights ?? []

  return (
    <div className="animate-in">
      <SectionTabs tabs={TREND_TABS} />
      <PageHeader
        title="Market overview"
        description="Skill demand computed from the job listings stored in SkillCurrent. Every chart shows its sample size and date range."
        actions={
          <Link to="/career" className="btn-accent">
            Check my skill gap
          </Link>
        }
      />

      <div className="card mb-4 flex flex-wrap items-end gap-3 px-4 py-3">
        <label className="min-w-[150px] flex-1">
          <span className="label">Job role</span>
          <select className="input" value={role} onChange={(event) => setRole(event.target.value)}>
            <option value="">All roles</option>
            {filters?.roles.map((item) => (
              <option key={item.name} value={item.name}>
                {item.name} ({item.count})
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-[150px] flex-1">
          <span className="label">Location</span>
          <select className="input" value={location} onChange={(event) => setLocation(event.target.value)}>
            <option value="">All locations</option>
            {filters?.locations.map((item) => (
              <option key={item.name} value={item.name}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-[140px] flex-1">
          <span className="label">Experience</span>
          <select className="input" value={experience} onChange={(event) => setExperience(event.target.value)}>
            <option value="">All levels</option>
            {filters?.experience_levels.map((item) => (
              <option key={item.name} value={item.name}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-[150px] flex-1">
          <span className="label">Skill category</span>
          <select className="input" value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="">All categories</option>
            {data?.breakdown.categories.map((item) => (
              <option key={item.name} value={item.name}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-[150px] flex-1">
          <span className="label">Date range</span>
          <select className="input" value={range} onChange={(event) => setRange(Number(event.target.value))}>
            {RANGES.map((option) => (
              <option key={option.label} value={option.months}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        {(role || location || experience || category || range) && (
          <button
            className="btn-ghost btn-sm"
            onClick={() => {
              setRole('')
              setLocation('')
              setExperience('')
              setCategory('')
              setRange(0)
            }}
          >
            Clear filters
          </button>
        )}
      </div>

      <ErrorNote error={error} onRetry={reload} />

      {loading && !data ? (
        <Spinner label="Loading market analytics" />
      ) : data ? (
        <>
          {data.summary.data_kind === 'sample' && (
            <div className="mb-4">
              <Note tone="warn">
                <strong>Sample data.</strong> These listings are a labelled synthetic dataset included with the
                product. Import your own CSV or a licensed dataset to analyse verified market data.
              </Note>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard
              label="Listings analysed"
              value={data.summary.total_listings.toLocaleString()}
              hint={`${data.sample_size.toLocaleString()} in the current filter`}
              icon={<BriefcaseBusiness size={16} />}
            />
            <StatCard
              label="Unique skills found"
              value={data.summary.unique_skills}
              hint={`${data.summary.taxonomy_skills} skills in the catalogue`}
              icon={<Layers size={16} />}
              tone="teal"
            />
            <StatCard
              label="Job roles"
              value={data.summary.roles_analysed}
              hint="Roles observed in the listings"
              icon={<Users size={16} />}
              tone="navy"
            />
            <StatCard
              label="Skills per listing"
              value={data.summary.avg_skills_per_listing}
              hint="Average after extraction"
              icon={<Sparkles size={16} />}
              tone="amber"
            />
            <StatCard
              label="Data sources"
              value={data.summary.sources}
              hint={data.summary.latest_listing ? `Latest listing ${data.summary.latest_listing}` : 'No listings yet'}
              icon={<Database size={16} />}
              tone="green"
            />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardHeader
                title="Skill demand over time"
                subtitle="Monthly share of listings that mention the top five skills"
              />
              <div className="h-64 px-2 py-3">
                {trend.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trend} margin={{ top: 5, right: 12, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1d2f47" vertical={false} />
                      <XAxis dataKey="period" {...axisProps} />
                      <YAxis unit="%" {...axisProps} />
                      <Tooltip formatter={(value: number) => `${Number(value).toFixed(1)}%`} />
                      {data.top_series.map((series, index) => (
                        <Line
                          key={series.skill_id}
                          type="monotone"
                          dataKey={series.skill_name}
                          stroke={CHART_COLORS[index % CHART_COLORS.length]}
                          strokeWidth={2}
                          dot={false}
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="py-12 text-center text-sm text-navy-400">No data for this selection.</p>
                )}
              </div>
              <div className="flex flex-wrap gap-3 border-t border-navy-100 px-4 py-2.5 text-[11px] text-navy-500">
                {data.top_series.map((series, index) => (
                  <span key={series.skill_id} className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ background: CHART_COLORS[index % CHART_COLORS.length] }}
                    />
                    {series.skill_name}
                  </span>
                ))}
              </div>
              <Provenance sampleSize={data.sample_size} dateRange={data.date_range} />
            </Card>

            <Card>
              <CardHeader title="Top 10 in-demand skills" subtitle="Share of the current sample" />
              <div className="h-72 px-2 py-3">
                {topSkills.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={topSkills} layout="vertical" margin={{ top: 0, right: 16, left: 12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1d2f47" horizontal={false} />
                      <XAxis type="number" unit="%" {...axisProps} />
                      <YAxis type="category" dataKey="skill_name" width={92} {...axisProps} />
                      <Tooltip formatter={(value: number) => `${Number(value).toFixed(1)}%`} />
                      <Bar dataKey="demand_percentage" radius={[0, 4, 4, 0]} fill="#16C7D5" barSize={12} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="py-12 text-center text-sm text-navy-400">No data yet.</p>
                )}
              </div>
            </Card>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
            <Card>
              <CardHeader title="Skill category distribution" subtitle="Listings mentioning each category" />
              <div className="h-60 px-2 py-3">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryData}
                      dataKey="count"
                      nameKey="name"
                      innerRadius={48}
                      outerRadius={78}
                      paddingAngle={2}
                    >
                      {categoryData.map((entry, index) => (
                        <Cell key={entry.name} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 gap-1.5 border-t border-navy-100 px-4 py-2.5 text-[11px] text-navy-500">
                {categoryData.map((entry, index) => (
                  <span key={entry.name} className="flex items-center gap-1.5 truncate">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ background: CHART_COLORS[index % CHART_COLORS.length] }}
                    />
                    <span className="truncate">{entry.name}</span>
                  </span>
                ))}
              </div>
            </Card>

            <Card>
              <CardHeader title="Job role distribution" subtitle="Listings per role in the filter" />
              <div className="h-72 px-2 py-3">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.breakdown.roles.slice(0, 8)}
                    layout="vertical"
                    margin={{ top: 0, right: 16, left: 8, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1d2f47" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} {...axisProps} />
                    <YAxis type="category" dataKey="name" width={124} tick={{ fill: '#9fb0d0', fontSize: 10 }} axisLine={{ stroke: '#22354d' }} tickLine={false} />
                    <Tooltip />
                    <Bar dataKey="count" radius={[0, 4, 4, 0]} fill="#3B82F6" barSize={11} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card>
              <CardHeader title="Demand by location" subtitle="Listings posted per location" />
              <div className="h-72 px-2 py-3">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.breakdown.locations.slice(0, 8)} margin={{ top: 0, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1d2f47" vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: '#9fb0d0', fontSize: 9 }} axisLine={{ stroke: '#22354d' }} tickLine={false} interval={0} angle={-20} textAnchor="end" height={48} />
                    <YAxis allowDecimals={false} {...axisProps} />
                    <Tooltip />
                    <Bar dataKey="count" radius={[4, 4, 0, 0]} fill="#60A5FA" barSize={14} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardHeader
                title="Fastest moving skills"
                subtitle="Latest 90-day window against the previous window"
                action={
                  <Link to="/emerging" className="text-xs font-semibold text-teal-300 hover:underline">
                    All emerging skills
                  </Link>
                }
              />
              <div className="divide-y divide-white/10">
                {emerging.length === 0 && (
                  <p className="px-4 py-8 text-center text-sm text-navy-400">Not enough listings in both windows.</p>
                )}
                {emerging.map((skill) => (
                  <div key={skill.skill_id} className="flex items-center gap-3 px-4 py-2.5">
                    <span
                      className={`rounded-md p-1.5 ${
                        skill.status === 'declining'
                          ? 'bg-rose-500/10 text-rose-400'
                          : 'bg-emerald-500/10 text-emerald-400'
                      }`}
                    >
                      {skill.status === 'declining' ? <TrendingDown size={14} /> : <TrendingUp size={14} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-white">{skill.skill_name}</p>
                      <p className="truncate text-[11px] text-navy-400">{skill.category} · {skill.explanation}</p>
                    </div>
                    <Badge tone={skill.status === 'declining' ? 'red' : skill.status === 'new' ? 'violet' : 'green'}>
                      {skill.status}
                    </Badge>
                    <ChangeBadge value={skill.change_pp} />
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <CardHeader title="Most demanded skills" subtitle="With change against the comparison window" />
              <div className="divide-y divide-white/10">
                {data.top_skills.slice(0, 6).map((skill) => (
                  <div key={skill.skill_id} className="px-4 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-medium text-white">{skill.skill_name}</p>
                      <span className="shrink-0 text-xs font-semibold text-navy-200">
                        {skill.demand_percentage.toFixed(1)}%
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <ProgressBar value={skill.demand_percentage} />
                    </div>
                    <div className="mt-1 flex items-center justify-between">
                      <p className="text-[11px] text-navy-400">
                        {skill.count} of {data.sample_size} listings
                      </p>
                      <ChangeBadge value={skill.change_pp} />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-navy-400">
            <span className="inline-flex items-center gap-1.5">
              <CalendarClock size={13} />
              Last data update: {data.summary.last_update ? new Date(data.summary.last_update).toLocaleString() : '—'}
            </span>
            <span>{data.limitations}</span>
          </div>
        </>
      ) : null}
    </div>
  )
}
