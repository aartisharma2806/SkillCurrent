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
import { CHART_COLORS, SERIES_COLORS, axisProps, gridProps, shortPeriod } from '../lib/charts'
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

export default function MarketOverview() {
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
  const hasFilters = Boolean(role || location || experience || category || range)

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
        description="Skill demand calculated from stored job listings. Every chart reports its sample size and date span."
        actions={
          <Link to="/career" className="ts-button">
            Check my skill gap
          </Link>
        }
      />

      {/* Shared filter bar */}
      <div className="sheet mb-5 flex flex-wrap items-end gap-3 p-4">
        <label className="min-w-[148px] flex-1">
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
        <label className="min-w-[140px] flex-1">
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
        <label className="min-w-[130px] flex-1">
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
        <label className="min-w-[148px] flex-1">
          <span className="label">Category</span>
          <select className="input" value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="">All categories</option>
            {data?.breakdown.categories.map((item) => (
              <option key={item.name} value={item.name}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-[140px] flex-1">
          <span className="label">Date range</span>
          <select className="input" value={range} onChange={(event) => setRange(Number(event.target.value))}>
            {RANGES.map((option) => (
              <option key={option.label} value={option.months}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        {hasFilters && (
          <button
            type="button"
            className="btn-ghost btn-sm h-9 px-3"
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
          {data.summary.sample_listings > 0 && (
            <div className="mb-5">
              <Note tone="warn">
                <strong>Sample data included.</strong> {data.summary.sample_listings.toLocaleString()} of{' '}
                {data.summary.total_listings.toLocaleString()} listings are labelled synthetic. Import your own CSV or a licensed feed in Data sources for verified figures.
              </Note>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard
              label="Listings analysed"
              value={data.summary.total_listings.toLocaleString()}
              hint={`${data.sample_size.toLocaleString()} in current filter`}
              icon={<BriefcaseBusiness size={15} />}
            />
            <StatCard
              label="Unique skills found"
              value={data.summary.unique_skills}
              hint={`${data.summary.taxonomy_skills} in catalogue`}
              icon={<Layers size={15} />}
            />
            <StatCard
              label="Job roles"
              value={data.summary.roles_analysed}
              hint="Observed in listings"
              icon={<Users size={15} />}
            />
            <StatCard
              label="Skills per listing"
              value={data.summary.avg_skills_per_listing}
              hint="Average extracted"
              icon={<Sparkles size={15} />}
            />
            <StatCard
              label="Data sources"
              value={data.summary.sources}
              hint={data.summary.latest_listing ? `Latest ${data.summary.latest_listing}` : 'None yet'}
              icon={<Database size={15} />}
            />
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 xl:grid-cols-3">
            <Card className="overflow-hidden xl:col-span-2">
              <CardHeader
                title="Skill demand over time"
                subtitle="Monthly share of listings mentioning the top five skills"
              />
              <div className="h-64 px-3 py-4">
                {trend.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trend} margin={{ top: 5, right: 12, left: -12, bottom: 0 }}>
                      <CartesianGrid {...gridProps} vertical={false} />
                      <XAxis dataKey="period" {...axisProps} />
                      <YAxis unit="%" {...axisProps} />
                      <Tooltip formatter={(value: number) => `${Number(value).toFixed(1)}%`} />
                      {data.top_series.map((series, index) => (
                        <Line
                          key={series.skill_id}
                          type="monotone"
                          dataKey={series.skill_name}
                          stroke={SERIES_COLORS[index % SERIES_COLORS.length]}
                          strokeWidth={index === 0 ? 2.5 : 1.5}
                          dot={false}
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="py-16 text-center text-sm text-ink-muted">No trend data for this filter.</p>
                )}
              </div>
              <div className="flex flex-wrap gap-4 border-t border-line-subtle px-5 py-2.5 text-xs text-ink-secondary">
                {data.top_series.map((series, index) => (
                  <span key={series.skill_id} className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ background: SERIES_COLORS[index % SERIES_COLORS.length] }}
                    />
                    <span className={index === 0 ? 'font-semibold text-ink' : ''}>{series.skill_name}</span>
                  </span>
                ))}
              </div>
              <Provenance sampleSize={data.sample_size} dateRange={data.date_range} />
            </Card>

            <Card className="overflow-hidden">
              <CardHeader title="Top 10 skills" subtitle="Share of current sample" />
              <div className="h-72 px-2 py-3">
                {topSkills.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={topSkills} layout="vertical" margin={{ top: 0, right: 16, left: 10, bottom: 0 }}>
                      <CartesianGrid {...gridProps} horizontal={false} />
                      <XAxis type="number" unit="%" {...axisProps} />
                      <YAxis type="category" dataKey="skill_name" width={94} {...axisProps} />
                      <Tooltip formatter={(value: number) => `${Number(value).toFixed(1)}%`} />
                      <Bar dataKey="demand_percentage" radius={[0, 3, 3, 0]} barSize={12}>
                        {topSkills.map((entry, idx) => (
                          <Cell key={entry.skill_id} fill={idx === 0 ? '#0B6B6B' : '#47505C'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="py-16 text-center text-sm text-ink-muted">No skills in this filter.</p>
                )}
              </div>
            </Card>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
            <Card className="overflow-hidden">
              <CardHeader title="Category mix" subtitle="Listings mentioning each skill area" />
              <div className="h-56 px-2 py-3">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryData}
                      dataKey="count"
                      nameKey="name"
                      innerRadius={48}
                      outerRadius={76}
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
              <div className="grid grid-cols-2 gap-1.5 border-t border-line-subtle px-5 py-3 text-xs text-ink-secondary">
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

            <Card className="overflow-hidden">
              <CardHeader title="Job roles" subtitle="Listings per role" />
              <div className="h-72 px-2 py-3">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.breakdown.roles.slice(0, 8)}
                    layout="vertical"
                    margin={{ top: 0, right: 16, left: 6, bottom: 0 }}
                  >
                    <CartesianGrid {...gridProps} horizontal={false} />
                    <XAxis type="number" allowDecimals={false} {...axisProps} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={126}
                      tick={{ fill: '#47505C', fontSize: 10.5 }}
                      axisLine={{ stroke: '#DFE3E8' }}
                      tickLine={false}
                    />
                    <Tooltip />
                    <Bar dataKey="count" radius={[0, 3, 3, 0]} fill="#3E4C5E" barSize={11} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="overflow-hidden">
              <CardHeader title="Demand by location" subtitle="Listings posted per location" />
              <div className="h-72 px-2 py-3">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.breakdown.locations.slice(0, 8)} margin={{ top: 0, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid {...gridProps} vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: '#47505C', fontSize: 9.5 }}
                      axisLine={{ stroke: '#DFE3E8' }}
                      tickLine={false}
                      interval={0}
                      angle={-22}
                      textAnchor="end"
                      height={52}
                    />
                    <YAxis allowDecimals={false} {...axisProps} />
                    <Tooltip />
                    <Bar dataKey="count" radius={[3, 3, 0, 0]} fill="#0B6B6B" barSize={15} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
            <Card className="overflow-hidden xl:col-span-2">
              <CardHeader
                title="Fastest moving skills"
                subtitle="Latest 90-day window compared with the previous window"
                action={
                  <Link to="/emerging" className="text-xs font-semibold text-accent hover:underline underline-offset-2">
                    View emerging skills
                  </Link>
                }
              />
              <div className="divide-y divide-line-subtle">
                {emerging.length === 0 && (
                  <p className="px-5 py-8 text-center text-sm text-ink-muted">
                    Not enough listings in both comparison windows.
                  </p>
                )}
                {emerging.map((skill) => (
                  <div key={skill.skill_id} className="flex items-center gap-3 px-5 py-3">
                    <span
                      className={
                        skill.status === 'declining' ? 'text-status-neg' : 'text-status-pos'
                      }
                    >
                      {skill.status === 'declining' ? <TrendingDown size={15} /> : <TrendingUp size={15} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink">{skill.skill_name}</p>
                      <p className="truncate text-xs text-ink-muted">
                        {skill.category} · {skill.explanation}
                      </p>
                    </div>
                    <Badge tone={skill.status === 'declining' ? 'red' : skill.status === 'new' ? 'blue' : 'green'}>
                      {skill.status}
                    </Badge>
                    <ChangeBadge value={skill.change_pp} />
                  </div>
                ))}
              </div>
            </Card>

            <Card className="overflow-hidden">
              <CardHeader title="Most demanded skills" subtitle="Share of filtered listings" />
              <div className="divide-y divide-line-subtle">
                {data.top_skills.slice(0, 6).map((skill) => (
                  <div key={skill.skill_id} className="px-5 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-ink">{skill.skill_name}</p>
                      <span className="shrink-0 text-xs font-semibold text-ink tabular-nums">
                        {skill.demand_percentage.toFixed(1)}%
                      </span>
                    </div>
                    <div className="mt-1.5">
                      <ProgressBar value={skill.demand_percentage} />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between">
                      <p className="text-xs text-ink-muted tabular-nums">
                        {skill.count} of {data.sample_size}
                      </p>
                      <ChangeBadge value={skill.change_pp} />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <CalendarClock size={13} />
              Last updated: {data.summary.last_update ? new Date(data.summary.last_update).toLocaleString() : '—'}
            </span>
            <span>{data.limitations}</span>
          </div>
        </>
      ) : null}
    </div>
  )
}
