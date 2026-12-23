import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BriefcaseBusiness,
  CheckCircle2,
  Circle,
  GraduationCap,
  PlayCircle,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { get } from '../lib/api'
import type { CareerTarget, GapItem, Overview as OverviewData, Plan, UserSkill } from '../lib/types'
import { useAsync } from '../lib/useAsync'
import { useAuth } from '../lib/auth'
import { axisProps, gridProps, tooltipProps } from '../lib/charts'
import { Badge, Card, CardHeader, EmptyState, ErrorNote, ProgressBar, Ring, Spinner } from '../components/ui'

type Priorities = {
  role_name: string
  coverage_score: number
  high: GapItem[]
  medium: GapItem[]
  low: GapItem[]
  methodology: string
}

const LEVEL_DOT: Record<string, string> = {
  expert: 'bg-accent',
  advanced: 'bg-status-pos',
  intermediate: 'bg-status-warn',
  beginner: 'bg-ink-faint',
}

export default function Overview() {
  const { user } = useAuth()
  const overview = useAsync<OverviewData>(() => get('/overview'), [])
  const profile = useAsync<UserSkill[]>(() => get('/profile/skills'), [])
  const targets = useAsync<CareerTarget[]>(() => get('/career-targets'), [])
  const plans = useAsync<Plan[]>(() => get('/learning-plans'), [])

  const [chartView, setChartView] = useState<'demand' | 'movers'>('demand')

  const target = targets.data?.[0] ?? null
  const priorities = useAsync<Priorities | null>(
    () => (target ? get(`/career-targets/${target.id}/priorities`) : Promise.resolve(null)),
    [target?.id],
  )

  const skills = profile.data ?? []
  const priorityGaps = useMemo(() => {
    if (!priorities.data) return []
    return [...priorities.data.high, ...priorities.data.medium]
  }, [priorities.data])

  const activePlans = useMemo(
    () => (plans.data ?? []).filter((plan) => plan.status === 'active'),
    [plans.data],
  )
  const primaryPlan = activePlans[0] ?? null
  const completedCount = primaryPlan
    ? primaryPlan.items.filter((item) => item.status === 'completed').length
    : 0
  const totalPlanItems = primaryPlan?.items.length ?? 0
  const overallProgress = primaryPlan && totalPlanItems > 0 ? primaryPlan.progress_pct : 0

  const topSkills = useMemo(
    () =>
      (overview.data?.top_skills ?? []).slice(0, 7).map((item) => ({
        name:
          item.skill_name.length > 14
            ? `${item.skill_name.slice(0, 13)}…`
            : item.skill_name,
        fullName: item.skill_name,
        share: Number(item.demand_percentage.toFixed(1)),
        count: item.count,
      })),
    [overview.data?.top_skills],
  )

  const trending = (overview.data?.emerging_highlights ?? []).slice(0, 6)

  const nextSteps = useMemo(() => {
    const steps: { title: string; detail: string; to: string; cta: string }[] = []
    if (skills.length === 0) {
      steps.push({
        title: 'Add your current skills',
        detail: 'Match scoring compares your proficiency against stored listings.',
        to: '/settings',
        cta: 'Add skills',
      })
    }
    if (!target) {
      steps.push({
        title: 'Choose a target role',
        detail: 'Score your readiness and surface missing required skills.',
        to: '/career',
        cta: 'Pick role',
      })
    } else if (!priorities.data) {
      steps.push({
        title: `Run analysis for ${target.role_name}`,
        detail: 'Rank missing and partial skills by listing frequency.',
        to: '/career',
        cta: 'Analyze',
      })
    }
    if (!primaryPlan) {
      steps.push({
        title: 'Generate a learning roadmap',
        detail: 'Turn ranked gaps into an ordered study checklist.',
        to: '/planner',
        cta: 'Build plan',
      })
    } else {
      const pending = primaryPlan.items.find((item) => item.status !== 'completed')
      if (pending) {
        steps.push({
          title: `Continue ${pending.skill_name}`,
          detail: `${completedCount} of ${totalPlanItems} items done in “${primaryPlan.title}”.`,
          to: '/planner',
          cta: 'Open plan',
        })
      }
    }
    steps.push({
      title: target ? `Explore ${target.role_name} listings` : 'Explore job listings',
      detail: 'Inspect extracted skill tags across stored job descriptions.',
      to: '/jobs',
      cta: 'Browse',
    })
    return steps.slice(0, 3)
  }, [skills.length, target, priorities.data, primaryPlan, completedCount, totalPlanItems])

  const firstName = user?.name?.split(' ')[0]
  const roleHeading = target?.role_name ?? user?.preferred_role ?? null
  const primaryAction =
    !target || skills.length === 0
      ? { to: '/career', label: 'Run career analysis' }
      : { to: '/planner', label: primaryPlan ? 'Continue roadmap' : 'Build roadmap' }

  return (
    <div className="animate-in space-y-6">
      <ErrorNote error={overview.error || profile.error || targets.error} />

      {/* Saazio/shadcn greeting bar */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="ts-title text-[26px] leading-[1.15] text-ink sm:text-[30px]">
            {firstName ? `Welcome back, ${firstName}` : 'Overview'}
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            {roleHeading
              ? `Tracking readiness toward ${roleHeading} against stored job listings.`
              : 'Track employer skill demand, measure your gaps, and manage your roadmap.'}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Link to="/market" className="btn-ghost btn-sm">
            Market overview
          </Link>
          <Link to={primaryAction.to} className="ts-button ts-button-sm">
            {primaryAction.label}
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
      </header>

      {/* 4-column shadcn KPI bento strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Key metrics">
        <div className="sheet px-5 py-4 transition-colors hover:border-line-strong">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[12.5px] font-medium text-ink-muted">Match score</p>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-canvas text-accent">
              <Target size={15} aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2.5 text-[28px] font-semibold leading-none tracking-[-0.025em] text-ink tabular-nums">
            {priorities.data ? `${priorities.data.coverage_score.toFixed(0)}%` : '—'}
          </p>
          <div className="mt-3">
            {priorities.data ? (
              <ProgressBar value={priorities.data.coverage_score} tone="teal" />
            ) : (
              <p className="text-xs text-ink-muted">{target ? 'Ready to score' : 'Select a target role'}</p>
            )}
          </div>
        </div>

        <div className="sheet px-5 py-4 transition-colors hover:border-line-strong">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[12.5px] font-medium text-ink-muted">Priority gaps</p>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-canvas text-status-warn">
              <BarChart3 size={15} aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2.5 text-[28px] font-semibold leading-none tracking-[-0.025em] text-ink tabular-nums">
            {priorities.data ? priorityGaps.length : '—'}
          </p>
          <p className="mt-2.5 text-xs text-ink-muted tabular-nums">
            {priorities.data
              ? `${priorities.data.high.length} high · ${priorities.data.medium.length} medium`
              : `${skills.length} skills saved in profile`}
          </p>
        </div>

        <div className="sheet px-5 py-4 transition-colors hover:border-line-strong">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[12.5px] font-medium text-ink-muted">Roadmap progress</p>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-canvas text-status-pos">
              <GraduationCap size={15} aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2.5 text-[28px] font-semibold leading-none tracking-[-0.025em] text-ink tabular-nums">
            {primaryPlan ? `${overallProgress.toFixed(0)}%` : '0%'}
          </p>
          <div className="mt-3">
            {primaryPlan ? (
              <ProgressBar value={overallProgress} tone="emerald" />
            ) : (
              <p className="text-xs text-ink-muted">No active plan yet</p>
            )}
          </div>
        </div>

        <div className="sheet px-5 py-4 transition-colors hover:border-line-strong">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[12.5px] font-medium text-ink-muted">Listings tracked</p>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-canvas text-ink-secondary">
              <BriefcaseBusiness size={15} aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2.5 text-[28px] font-semibold leading-none tracking-[-0.025em] text-ink tabular-nums">
            {overview.data ? overview.data.summary.total_listings.toLocaleString() : '—'}
          </p>
          <p className="mt-2.5 text-xs text-ink-muted tabular-nums">
            {overview.data
              ? `${overview.data.summary.unique_skills} skills · ${overview.data.summary.real_listings} imported`
              : 'Loading dataset…'}
          </p>
        </div>
      </section>

      {/* Main bento row: Skill demand chart (7 cols) + Gap snapshot (5 cols) */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Card className="flex flex-col xl:col-span-7">
          <CardHeader
            title="Market skill pulse"
            subtitle={
              chartView === 'demand'
                ? 'Share of stored listings requesting each top skill.'
                : 'Percentage-point shifts versus the prior equal-length window.'
            }
            action={
              <div className="inline-flex rounded-lg border border-line bg-canvas p-0.5" role="tablist" aria-label="Chart view">
                <button
                  type="button"
                  role="tab"
                  aria-selected={chartView === 'demand'}
                  onClick={() => setChartView('demand')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    chartView === 'demand'
                      ? 'bg-surface text-ink shadow-[0_1px_2px_rgb(15_23_42/0.08)]'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  Top skills
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={chartView === 'movers'}
                  onClick={() => setChartView('movers')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    chartView === 'movers'
                      ? 'bg-surface text-ink shadow-[0_1px_2px_rgb(15_23_42/0.08)]'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  Rising movers
                </button>
              </div>
            }
          />

          <div className="flex-1 px-4 py-5 sm:px-5">
            {overview.loading && !overview.data ? (
              <Spinner label="Loading skill pulse" />
            ) : chartView === 'demand' ? (
              topSkills.length > 0 ? (
                <div className="h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={topSkills} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                      <CartesianGrid vertical={false} {...gridProps} />
                      <XAxis dataKey="name" {...axisProps} interval={0} tickMargin={8} />
                      <YAxis {...axisProps} tickFormatter={(v) => `${v}%`} />
                      <Tooltip
                        {...tooltipProps()}
                        cursor={{ fill: '#F1F3F5', opacity: 0.7 }}
                        formatter={(value: number) => [`${value}%`, 'Listing share']}
                        labelFormatter={(_, payload) =>
                          String((payload?.[0]?.payload as { fullName?: string } | undefined)?.fullName ?? '')
                        }
                      />
                      <Bar dataKey="share" radius={[6, 6, 0, 0]} maxBarSize={42}>
                        {topSkills.map((entry, idx) => (
                          <Cell
                            key={entry.fullName}
                            fill={idx === 0 ? '#0B6B6B' : idx === 1 ? '#148080' : '#94A3B8'}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyState title="No skill demand data yet" description="Import listings to view demand trends." />
              )
            ) : trending.length > 0 ? (
              <ul className="divide-y divide-line-subtle">
                {trending.map((skill) => {
                  const positive = skill.change_pp >= 0
                  return (
                    <li key={skill.skill_id} className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1">
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-medium text-ink">{skill.skill_name}</p>
                        <p className="text-xs text-ink-muted">{skill.category}</p>
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
                          positive
                            ? 'border-status-pos-border bg-status-pos-soft text-status-pos-ink'
                            : 'border-status-neg-border bg-status-neg-soft text-status-neg-ink'
                        }`}
                      >
                        {positive ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                        {positive ? '+' : ''}
                        {skill.change_pp.toFixed(1)} pp
                      </span>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <EmptyState title="No recent shifts" description="Not enough dated listings to compare time windows." />
            )}
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-line-subtle bg-canvas/50 px-5 py-2.5 text-xs text-ink-muted">
            <span className="tabular-nums">
              {overview.data
                ? `${overview.data.summary.sample_listings.toLocaleString()} sample · ${overview.data.summary.real_listings.toLocaleString()} imported`
                : 'Dataset summary'}
            </span>
            <Link to="/demand" className="inline-flex items-center gap-1 font-medium text-accent hover:underline underline-offset-2">
              View skill trends <ArrowUpRight size={12} aria-hidden="true" />
            </Link>
          </div>
        </Card>

        <Card className="flex flex-col xl:col-span-5">
          <CardHeader
            title="Career gap snapshot"
            subtitle={target ? `Priority gaps for ${target.role_name}.` : 'Compare your skills against a target role.'}
            action={
              <Link to="/career" className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline underline-offset-2">
                Full analysis <ArrowUpRight size={12} aria-hidden="true" />
              </Link>
            }
          />

          <div className="flex-1 px-5 py-5">
            {!target ? (
              <EmptyState
                title="No target role selected"
                description="Choose a role in Career analysis to score coverage and rank missing skills."
                action={
                  <Link to="/career" className="ts-button ts-button-sm">
                    Pick target role
                  </Link>
                }
              />
            ) : priorities.loading && !priorities.data ? (
              <Spinner label="Scoring gaps" />
            ) : !priorities.data ? (
              <EmptyState
                title={`Analyze ${target.role_name}`}
                description="Run gap analysis to compute match score and prioritize skills."
                action={
                  <Link to="/career" className="ts-button ts-button-sm">
                    Run analysis
                  </Link>
                }
              />
            ) : (
              <div>
                <div className="flex items-center gap-4 rounded-xl border border-line-subtle bg-canvas/70 p-4">
                  <Ring value={priorities.data.coverage_score} size={76} stroke={6} />
                  <div className="min-w-0">
                    <p className="truncate text-[14.5px] font-semibold text-ink">{target.role_name}</p>
                    <p className="mt-1 text-xs text-ink-muted tabular-nums">
                      {priorities.data.high.length} high · {priorities.data.medium.length} medium · {priorities.data.low.length} low
                    </p>
                  </div>
                </div>

                {priorityGaps.length === 0 ? (
                  <p className="mt-5 text-[13px] text-ink-muted">
                    No high or medium priority gaps right now.
                  </p>
                ) : (
                  <ul className="mt-4 divide-y divide-line-subtle">
                    {priorityGaps.slice(0, 5).map((gap) => (
                      <li key={gap.skill_id} className="flex items-center justify-between gap-3 py-2.5">
                        <span className="truncate text-[13.5px] font-medium text-ink">{gap.skill_name}</span>
                        <Badge tone={gap.priority === 'high' ? 'red' : 'amber'}>
                          {gap.priority ?? 'medium'}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </Card>
      </section>

      {/* Bottom bento row: Learning roadmap (6 cols) + Next steps & skills (6 cols) */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="flex flex-col lg:col-span-6">
          <CardHeader
            title="Active learning roadmap"
            subtitle={primaryPlan ? primaryPlan.title : 'Convert ranked gaps into an ordered study plan.'}
            action={
              <Link to="/planner" className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline underline-offset-2">
                Open roadmap <ArrowUpRight size={12} aria-hidden="true" />
              </Link>
            }
          />
          <div className="flex-1 px-5 py-5">
            {plans.loading && !plans.data ? (
              <Spinner label="Loading roadmap" />
            ) : !primaryPlan ? (
              <EmptyState
                title="No active roadmap"
                description="Generate an ordered to-do, in-progress, and done plan straight from your gap analysis."
                action={
                  <Link to="/planner" className="ts-button ts-button-sm">
                    Create roadmap
                  </Link>
                }
              />
            ) : (
              <div>
                <div className="mb-2 flex items-center justify-between text-xs text-ink-muted tabular-nums">
                  <span>
                    {completedCount} of {totalPlanItems} steps completed
                  </span>
                  <span className="font-semibold text-ink">{overallProgress.toFixed(0)}%</span>
                </div>
                <ProgressBar value={overallProgress} tone="emerald" />

                <ul className="mt-4 divide-y divide-line-subtle">
                  {primaryPlan.items.slice(0, 5).map((item) => {
                    const done = item.status === 'completed'
                    const active = item.status === 'in_progress'
                    return (
                      <li key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                        <div className="flex min-w-0 items-center gap-2.5">
                          {done ? (
                            <CheckCircle2 size={15} className="shrink-0 text-status-pos" aria-hidden="true" />
                          ) : active ? (
                            <PlayCircle size={15} className="shrink-0 text-accent" aria-hidden="true" />
                          ) : (
                            <Circle size={15} className="shrink-0 text-ink-faint" aria-hidden="true" />
                          )}
                          <span
                            className={`truncate text-[13.5px] ${
                              done ? 'text-ink-muted line-through' : 'font-medium text-ink'
                            }`}
                          >
                            {item.skill_name}
                          </span>
                        </div>
                        <Badge tone={done ? 'green' : active ? 'blue' : 'slate'}>
                          {done ? 'Done' : active ? 'In progress' : 'To do'}
                        </Badge>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
          </div>
        </Card>

        <Card className="flex flex-col lg:col-span-6">
          <CardHeader
            title="Next steps & saved skills"
            subtitle="Recommended actions based on your current profile."
            action={
              <Link to="/settings" className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline underline-offset-2">
                Edit skills <ArrowUpRight size={12} aria-hidden="true" />
              </Link>
            }
          />
          <div className="flex flex-1 flex-col px-5 py-5">
            <ol className="divide-y divide-line-subtle">
              {nextSteps.map((step, idx) => (
                <li key={step.title} className="flex items-start justify-between gap-3 py-3 first:pt-0">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-line bg-canvas text-[11px] font-semibold text-ink-muted tabular-nums">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-semibold text-ink">{step.title}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">{step.detail}</p>
                    </div>
                  </div>
                  <Link
                    to={step.to}
                    className="shrink-0 text-xs font-medium text-accent hover:underline underline-offset-2"
                  >
                    {step.cta}
                  </Link>
                </li>
              ))}
            </ol>

            <div className="mt-auto border-t border-line-subtle pt-4">
              <div className="flex items-center justify-between text-xs text-ink-muted">
                <span>Saved profile skills</span>
                <span className="tabular-nums">{skills.length} total</span>
              </div>
              {skills.length === 0 ? (
                <p className="mt-2 text-xs text-ink-faint">No skills added yet.</p>
              ) : (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {skills.slice(0, 8).map((skill) => (
                    <span key={skill.skill_id} className="chip">
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 rounded-full ${LEVEL_DOT[skill.proficiency] ?? 'bg-ink-faint'}`}
                      />
                      <span className="text-ink">{skill.skill_name}</span>
                    </span>
                  ))}
                  {skills.length > 8 && (
                    <span className="chip tabular-nums">+{skills.length - 8} more</span>
                  )}
                </div>
              )}
            </div>
          </div>
        </Card>
      </section>

      {/* Quiet dataset provenance footer */}
      {overview.data && (
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-xs text-ink-muted tabular-nums">
          <span>
            {overview.data.summary.total_listings.toLocaleString()} listings (
            {overview.data.summary.sample_listings.toLocaleString()} labelled synthetic sample ·{' '}
            {overview.data.summary.real_listings.toLocaleString()} imported) ·{' '}
            {overview.data.date_range.from ?? '—'} to {overview.data.date_range.to ?? '—'}
          </span>
          <Link to="/sources" className="font-medium text-accent hover:underline underline-offset-2">
            Data sources
          </Link>
        </footer>
      )}
    </div>
  )
}
