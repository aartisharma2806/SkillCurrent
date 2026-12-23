import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, CircleDot, ListChecks, TrendingDown, TrendingUp } from 'lucide-react'
import { get } from '../lib/api'
import type { CareerTarget, GapItem, Overview as OverviewData, Plan, UserSkill } from '../lib/types'
import { useAsync } from '../lib/useAsync'
import { useAuth } from '../lib/auth'
import { Badge, ErrorNote, ProgressBar, Spinner } from '../components/ui'

type Priorities = {
  role_name: string
  coverage_score: number
  high: GapItem[]
  medium: GapItem[]
  low: GapItem[]
  methodology: string
}

type StageKey = 'profile' | 'gaps' | 'roadmap'

const LEVEL_LABEL: Record<string, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
  expert: 'Expert',
}

export default function Overview() {
  const { user } = useAuth()
  const overview = useAsync<OverviewData>(() => get('/overview'), [])
  const profile = useAsync<UserSkill[]>(() => get('/profile/skills'), [])
  const targets = useAsync<CareerTarget[]>(() => get('/career-targets'), [])
  const plans = useAsync<Plan[]>(() => get('/learning-plans'), [])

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
  const overallProgress = primaryPlan && totalPlanItems > 0 ? primaryPlan.progress_pct : null

  const defaultStage: StageKey = useMemo(() => {
    if (!target || skills.length === 0) return 'profile'
    if (priorityGaps.length > 0 && activePlans.length === 0) return 'gaps'
    return 'roadmap'
  }, [target, skills.length, priorityGaps.length, activePlans.length])

  const [focusedStage, setFocusedStage] = useState<StageKey>('gaps')
  const [userPickedStage, setUserPickedStage] = useState(false)

  useEffect(() => {
    if (!userPickedStage) setFocusedStage(defaultStage)
  }, [defaultStage, userPickedStage])

  const chooseStage = (stage: StageKey) => {
    setUserPickedStage(true)
    setFocusedStage(stage)
  }

  const nextSteps = useMemo(() => {
    const steps: { title: string; detail: string; to: string; cta: string }[] = []
    if (skills.length === 0) {
      steps.push({
        title: 'Add your current skills',
        detail: 'Gap scoring compares your self-assessed proficiency against job listings.',
        to: '/settings',
        cta: 'Edit profile skills',
      })
    }
    if (!target) {
      steps.push({
        title: 'Choose a target role',
        detail: 'Select a role to inspect its requirements and compute your match score.',
        to: '/career',
        cta: 'Pick target role',
      })
    } else if (!priorities.data) {
      steps.push({
        title: `Run gap analysis for ${target.role_name}`,
        detail: 'Rank missing and partial skills by listing frequency.',
        to: '/career',
        cta: 'Open analysis',
      })
    }
    if (!primaryPlan) {
      steps.push({
        title: 'Build your learning roadmap',
        detail: 'Convert ranked skill gaps into an ordered to-do, in-progress, and done plan.',
        to: '/planner',
        cta: 'Open roadmap',
      })
    } else {
      const pending = primaryPlan.items.find((item) => item.status !== 'completed')
      if (pending) {
        steps.push({
          title: `Continue studying ${pending.skill_name}`,
          detail: `Next open item in “${primaryPlan.title}” (${completedCount} of ${totalPlanItems} done).`,
          to: '/planner',
          cta: 'Open roadmap',
        })
      }
    }
    steps.push({
      title: target ? `Browse ${target.role_name} listings` : 'Browse stored job listings',
      detail: 'Inspect descriptions and extracted skill confidence for individual posts.',
      to: '/jobs',
      cta: 'Explore jobs',
    })
    return steps.slice(0, 4)
  }, [skills.length, target, priorities.data, primaryPlan, completedCount, totalPlanItems])

  const trending = (overview.data?.emerging_highlights ?? []).slice(0, 5)
  const topSkills = (overview.data?.top_skills ?? []).slice(0, 5)
  const maxTopPct = Math.max(1, ...topSkills.map((s) => s.demand_percentage))

  const roleHeading = target?.role_name ?? user?.preferred_role ?? null
  const primaryAction = !target || skills.length === 0
    ? { to: '/career', label: 'Set role and check gaps' }
    : !primaryPlan
      ? { to: '/planner', label: 'Build learning roadmap' }
      : { to: '/planner', label: 'Continue roadmap' }

  const stageMeta: { key: StageKey; label: string; count: string }[] = [
    { key: 'profile', label: 'Profile', count: String(skills.length) },
    { key: 'gaps', label: 'Gaps', count: priorities.data ? String(priorityGaps.length) : '—' },
    {
      key: 'roadmap',
      label: 'Roadmap',
      count: primaryPlan ? `${completedCount}/${totalPlanItems}` : '0',
    },
  ]

  const firstName = user?.name?.split(' ')[0]

  return (
    <div className="animate-in space-y-8">
      <ErrorNote error={overview.error || profile.error || targets.error} />

      {/* Handover Workspace (SkillCurrent drawn pattern) */}
      <section className="ts-handover" aria-label="Career progress handover">
        <div className="title">
          <h1 className="ts-title text-[26px] leading-[1.15] text-ink sm:text-[30px]">
            {roleHeading ? `Path to ${roleHeading}` : firstName ? `${firstName}’s career overview` : 'Career overview'}
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Move from your current skills, to ranked gaps, to an ordered learning roadmap.
          </p>
        </div>

        <div className="tools">
          <div className="flex flex-wrap items-center gap-1.5 lg:hidden" role="tablist" aria-label="Workspace stages">
            {stageMeta.map((s) => (
              <button
                key={s.key}
                type="button"
                role="tab"
                aria-selected={focusedStage === s.key}
                onClick={() => chooseStage(s.key)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium tabular-nums transition-colors ${
                  focusedStage === s.key
                    ? 'bg-ink text-white'
                    : 'border border-line bg-surface text-ink-secondary'
                }`}
              >
                {s.label} ({s.count})
              </button>
            ))}
          </div>
          <Link to="/market" className="btn-ghost btn-sm hidden lg:inline-flex">
            Market overview
          </Link>
        </div>

        <div className="work">
          {/* Stage 1: Profile & role */}
          <article
            data-current={focusedStage === 'profile' ? 'true' : undefined}
            className={`sheet flex flex-col p-5 transition-colors ${
              focusedStage === 'profile'
                ? 'border-accent bg-surface'
                : 'hidden bg-surface/70 hover:bg-surface lg:flex'
            }`}
          >
            <button
              type="button"
              onClick={() => chooseStage('profile')}
              className="flex w-full items-center justify-between gap-2 border-b border-line-subtle pb-3 text-left"
            >
              <span className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-ink">
                <CheckCircle2
                  size={15}
                  className={skills.length > 0 && target ? 'text-status-pos' : 'text-ink-faint'}
                />
                1. Profile & role
              </span>
              <span className="text-xs font-semibold text-ink-muted tabular-nums">{skills.length} skills</span>
            </button>

            <div className="mt-4 flex-1">
              <p className="text-xs text-ink-muted">Target role</p>
              <p className="mt-0.5 text-[15px] font-semibold text-ink">
                {roleHeading ?? 'Not selected yet'}
              </p>

              {profile.loading && !profile.data ? (
                <Spinner label="Loading skills" />
              ) : skills.length === 0 ? (
                <p className="mt-3 text-[13px] leading-relaxed text-ink-muted">
                  No skills recorded yet. Add the skills you already know to score your gap accurately.
                </p>
              ) : (
                <div className="mt-3.5">
                  <p className="text-xs text-ink-muted">Saved skills</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {skills.slice(0, focusedStage === 'profile' ? 10 : 5).map((skill) => (
                      <span key={skill.skill_id} className="chip">
                        <span className="text-ink">{skill.skill_name}</span>
                        <span className="text-ink-muted">{LEVEL_LABEL[skill.proficiency] ?? skill.proficiency}</span>
                      </span>
                    ))}
                    {skills.length > (focusedStage === 'profile' ? 10 : 5) && (
                      <span className="chip tabular-nums">
                        +{skills.length - (focusedStage === 'profile' ? 10 : 5)} more
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line-subtle pt-3.5">
              <Link to="/settings" className="btn-ghost btn-sm">
                Edit skills
              </Link>
              <Link to="/career" className="text-xs font-medium text-accent hover:underline underline-offset-2">
                {target ? 'Change role' : 'Choose role'}
              </Link>
            </div>
          </article>

          {/* Stage 2: Ranked gaps */}
          <article
            data-current={focusedStage === 'gaps' ? 'true' : undefined}
            className={`sheet flex flex-col p-5 transition-colors ${
              focusedStage === 'gaps'
                ? 'border-accent bg-surface'
                : 'hidden bg-surface/70 hover:bg-surface lg:flex'
            }`}
          >
            <button
              type="button"
              onClick={() => chooseStage('gaps')}
              className="flex w-full items-center justify-between gap-2 border-b border-line-subtle pb-3 text-left"
            >
              <span className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-ink">
                <CircleDot
                  size={15}
                  className={focusedStage === 'gaps' ? 'text-accent' : 'text-ink-faint'}
                />
                2. Ranked gaps
              </span>
              <span className="text-xs font-semibold text-ink-muted tabular-nums">
                {priorities.data ? `${priorityGaps.length} open` : 'Waiting'}
              </span>
            </button>

            <div className="mt-4 flex-1">
              {!target ? (
                <p className="text-[13px] leading-relaxed text-ink-muted">
                  Waiting on a target role. Pick one in Career analysis to compare requirements against your profile.
                </p>
              ) : priorities.loading && !priorities.data ? (
                <Spinner label="Ranking gaps" />
              ) : !priorities.data ? (
                <p className="text-[13px] leading-relaxed text-ink-muted">
                  Run gap analysis for {target.role_name} to list missing and partial skills.
                </p>
              ) : (
                <>
                  <div className="flex items-baseline justify-between gap-3">
                    <div>
                      <p className="text-xs text-ink-muted">Weighted match</p>
                      <p className="mt-0.5 text-[28px] font-semibold leading-none tracking-[-0.02em] text-ink tabular-nums">
                        {priorities.data.coverage_score.toFixed(0)}%
                      </p>
                    </div>
                    <p className="text-xs text-ink-muted tabular-nums">
                      {priorities.data.high.length} high · {priorities.data.medium.length} medium
                    </p>
                  </div>
                  <div className="mt-2.5">
                    <ProgressBar value={priorities.data.coverage_score} tone="teal" />
                  </div>

                  {priorityGaps.length === 0 ? (
                    <p className="mt-4 text-[13px] text-ink-muted">
                      No high or medium priority gaps right now for {target.role_name}.
                    </p>
                  ) : (
                    <ul className="mt-4 divide-y divide-line-subtle">
                      {priorityGaps.slice(0, focusedStage === 'gaps' ? 6 : 4).map((gap) => (
                        <li key={gap.skill_id} className="flex items-center justify-between gap-3 py-2">
                          <span className="truncate text-[13.5px] font-medium text-ink">{gap.skill_name}</span>
                          <Badge tone={gap.priority === 'high' ? 'red' : 'amber'}>
                            {gap.priority ?? 'medium'}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line-subtle pt-3.5">
              <Link to="/career" className="btn-ghost btn-sm">
                Review gaps
              </Link>
              <Link to="/roles" className="text-xs font-medium text-accent hover:underline underline-offset-2">
                Compare roles
              </Link>
            </div>
          </article>

          {/* Stage 3: Learning roadmap */}
          <article
            data-current={focusedStage === 'roadmap' ? 'true' : undefined}
            className={`sheet flex flex-col p-5 transition-colors ${
              focusedStage === 'roadmap'
                ? 'border-accent bg-surface'
                : 'hidden bg-surface/70 hover:bg-surface lg:flex'
            }`}
          >
            <button
              type="button"
              onClick={() => chooseStage('roadmap')}
              className="flex w-full items-center justify-between gap-2 border-b border-line-subtle pb-3 text-left"
            >
              <span className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-ink">
                <ListChecks
                  size={15}
                  className={focusedStage === 'roadmap' ? 'text-accent' : 'text-ink-faint'}
                />
                3. Roadmap
              </span>
              <span className="text-xs font-semibold text-ink-muted tabular-nums">
                {primaryPlan ? `${completedCount} of ${totalPlanItems}` : 'No plan'}
              </span>
            </button>

            <div className="mt-4 flex-1">
              {plans.loading && !plans.data ? (
                <Spinner label="Loading plans" />
              ) : !primaryPlan ? (
                <p className="text-[13px] leading-relaxed text-ink-muted">
                  No active learning plan yet. Generate an ordered roadmap directly from your ranked gaps.
                </p>
              ) : (
                <>
                  <p className="truncate text-[14.5px] font-semibold text-ink">{primaryPlan.title}</p>
                  <div className="mt-2.5 flex items-center justify-between text-xs text-ink-muted tabular-nums">
                    <span>{completedCount} of {totalPlanItems} steps completed</span>
                    <span className="font-semibold text-ink">
                      {(overallProgress ?? 0).toFixed(0)}%
                    </span>
                  </div>
                  <div className="mt-1.5">
                    <ProgressBar value={overallProgress ?? 0} tone="emerald" />
                  </div>

                  <ul className="mt-4 divide-y divide-line-subtle">
                    {primaryPlan.items.slice(0, focusedStage === 'roadmap' ? 5 : 3).map((item) => (
                      <li key={item.id} className="flex items-center justify-between gap-2 py-2">
                        <span
                          className={`truncate text-[13.5px] ${
                            item.status === 'completed'
                              ? 'text-ink-muted line-through'
                              : 'font-medium text-ink'
                          }`}
                        >
                          {item.skill_name}
                        </span>
                        <Badge
                          tone={
                            item.status === 'completed'
                              ? 'green'
                              : item.status === 'in_progress'
                                ? 'blue'
                                : 'slate'
                          }
                        >
                          {item.status === 'completed'
                            ? 'Done'
                            : item.status === 'in_progress'
                              ? 'In progress'
                              : 'To do'}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line-subtle pt-3.5">
              <Link to="/planner" className="btn-ghost btn-sm">
                Open roadmap
              </Link>
              <Link to="/plans" className="text-xs font-medium text-accent hover:underline underline-offset-2">
                All plans ({activePlans.length})
              </Link>
            </div>
          </article>
        </div>

        {/* Scope & Evidence row */}
        <div className="scope text-xs text-ink-muted">
          {overview.data ? (
            <>
              <span>
                <strong className="font-semibold text-ink">{overview.data.summary.total_listings.toLocaleString()}</strong>{' '}
                listings ({overview.data.summary.sample_listings.toLocaleString()} labelled synthetic sample,{' '}
                {overview.data.summary.real_listings.toLocaleString()} imported)
              </span>
              <span>
                <strong className="font-semibold text-ink">{overview.data.summary.unique_skills}</strong> skills extracted
              </span>
              <span>
                Dates {overview.data.date_range.from ?? '—'} to {overview.data.date_range.to ?? '—'}
              </span>
            </>
          ) : (
            <span>Loading dataset scope…</span>
          )}
        </div>

        <div className="actions">
          <Link to={primaryAction.to} className="ts-button">
            {primaryAction.label}
          </Link>
        </div>
      </section>

      {/* Secondary analytical strip: Next steps + Market pulse */}
      <div className="grid gap-8 border-t border-line pt-8 lg:grid-cols-[1.15fr_1fr] lg:gap-12">
        <section aria-labelledby="next-steps-heading">
          <h2 id="next-steps-heading" className="text-[16px] font-semibold text-ink">
            Recommended next steps
          </h2>
          <ol className="mt-4 divide-y divide-line-subtle border-t border-line">
            {nextSteps.map((step, index) => (
              <li key={step.title} className="flex items-start gap-3.5 py-3.5">
                <span className="mt-0.5 text-xs font-semibold text-ink-muted tabular-nums">
                  {index + 1}.
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-semibold text-ink">{step.title}</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-ink-muted">{step.detail}</p>
                </div>
                <Link
                  to={step.to}
                  className="shrink-0 text-xs font-semibold text-accent hover:underline underline-offset-2"
                >
                  {step.cta}
                </Link>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="pulse-heading">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="pulse-heading" className="text-[16px] font-semibold text-ink">
              {trending.length > 0 ? 'Rising in recent listings' : 'Most requested skills'}
            </h2>
            <Link to="/demand" className="text-xs font-semibold text-accent hover:underline underline-offset-2">
              View all trends
            </Link>
          </div>

          {overview.loading && !overview.data ? (
            <Spinner label="Loading skill pulse" />
          ) : trending.length > 0 ? (
            <ul className="mt-4 divide-y divide-line-subtle border-t border-line">
              {trending.map((skill) => {
                const positive = skill.change_pp >= 0
                return (
                  <li key={skill.skill_id} className="flex items-center justify-between gap-3 py-3">
                    <span className="truncate text-[14px] font-medium text-ink">{skill.skill_name}</span>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 text-[13px] font-semibold tabular-nums ${
                        positive ? 'text-status-pos-ink' : 'text-status-neg-ink'
                      }`}
                    >
                      {positive ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
                      {positive ? '+' : ''}
                      {skill.change_pp.toFixed(1)} pp
                    </span>
                  </li>
                )
              })}
            </ul>
          ) : (
            <ul className="mt-4 space-y-3 border-t border-line pt-4">
              {topSkills.map((skill, idx) => (
                <li key={skill.skill_id} className="grid grid-cols-[120px_minmax(0,1fr)_48px] items-center gap-3">
                  <span className="truncate text-[13.5px] font-medium text-ink">{skill.skill_name}</span>
                  <div className="h-2 overflow-hidden rounded-full bg-subtle">
                    <div
                      className={`h-full rounded-full ${idx === 0 ? 'bg-accent' : 'bg-ink/65'}`}
                      style={{ width: `${Math.max(4, (skill.demand_percentage / maxTopPct) * 100)}%` }}
                    />
                  </div>
                  <span className="text-right text-xs font-semibold text-ink tabular-nums">
                    {skill.demand_percentage.toFixed(0)}%
                  </span>
                </li>
              ))}
            </ul>
          )}

          <p className="mt-3 text-xs text-ink-muted">
            {trending.length > 0
              ? 'Change in share of listings compared with the previous equal-length window.'
              : 'Share of stored listings that mention each skill.'}
          </p>
        </section>
      </div>
    </div>
  )
}
