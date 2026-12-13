import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BookOpenCheck,
  BriefcaseBusiness,
  CheckCircle2,
  Clock3,
  GraduationCap,
  Layers,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react'
import { get } from '../lib/api'
import type { CareerTarget, GapItem, Overview as OverviewData, Plan, UserSkill } from '../lib/types'
import { useAsync } from '../lib/useAsync'
import { useAuth } from '../lib/auth'
import { Badge, Card, ErrorNote, Note, PageHeader, ProgressBar, Spinner } from '../components/ui'

type Priorities = {
  role_name: string
  coverage_score: number
  high: GapItem[]
  medium: GapItem[]
  low: GapItem[]
  methodology: string
}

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
  const toLearn = useMemo(() => {
    if (!priorities.data) return []
    return [...priorities.data.high, ...priorities.data.medium].slice(0, 5)
  }, [priorities.data])

  const activePlans = useMemo(
    () => (plans.data ?? []).filter((plan) => plan.status === 'active'),
    [plans.data],
  )
  const overallProgress = useMemo(() => {
    const withItems = activePlans.filter((plan) => plan.items.length > 0)
    if (withItems.length === 0) return null
    return withItems.reduce((sum, plan) => sum + plan.progress_pct, 0) / withItems.length
  }, [activePlans])

  const nextSteps = useMemo(() => {
    const steps: { title: string; body: string; to: string; label: string }[] = []
    if (skills.length === 0) {
      steps.push({
        title: 'Add the skills you already have',
        body: 'Your profile powers the gap analysis. Add at least a few skills to start.',
        to: '/settings',
        label: 'Add skills',
      })
    }
    if (!target) {
      steps.push({
        title: 'Choose your target role',
        body: 'Pick a career you want, then compare it with your skills.',
        to: '/career',
        label: 'Choose a role',
      })
    } else if (!priorities.data) {
      steps.push({
        title: `Check your gap for ${target.role_name}`,
        body: 'Run the analysis to see which skills are missing.',
        to: '/career',
        label: 'Run analysis',
      })
    }
    if (activePlans.length === 0) {
      steps.push({
        title: 'Create your learning roadmap',
        body: 'Turn your skill gaps into a step-by-step plan.',
        to: '/planner',
        label: 'Open planner',
      })
    } else {
      const pending = activePlans
        .flatMap((plan) => plan.items.map((item) => ({ plan, item })))
        .find(({ item }) => item.status !== 'completed')
      if (pending) {
        steps.push({
          title: `Continue: ${pending.item.skill_name}`,
          body: `Next step in “${pending.plan.title}”. Mark steps as done to track progress.`,
          to: '/planner',
          label: 'Continue plan',
        })
      }
    }
    steps.push({
      title: target ? `Find ${target.role_name} jobs` : 'Explore real job listings',
      body: 'Read sample listings and see the skills each job asks for.',
      to: '/jobs',
      label: 'Explore jobs',
    })
    return steps.slice(0, 4)
  }, [skills.length, target, priorities.data, activePlans])

  const trending = (overview.data?.emerging_highlights ?? []).slice(0, 5)
  const topSkills = (overview.data?.top_skills ?? []).slice(0, 5)

  return (
    <div className="animate-in">
      <PageHeader
        title={`Hi${user?.name ? `, ${user.name.split(' ')[0]}` : ''} 👋`}
        description="Your career snapshot. Pick one small step today and move forward."
        actions={
          <Link to="/career" className="btn-accent">
            <Target size={15} /> Check my skill gap
          </Link>
        }
      />

      {overview.data && overview.data.summary.sample_listings > 0 && (
        <div className="mb-4">
          <Note tone="warn">
            <strong>Sample data.</strong> {overview.data.summary.sample_listings.toLocaleString()} of{' '}
            {overview.data.summary.total_listings.toLocaleString()} listings are labelled synthetic. The rest
            are imported listings. Numbers describe this sample only.
          </Note>
        </div>
      )}

      <ErrorNote error={overview.error || profile.error} />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {/* career goal */}
        <Card className="p-5">
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-brand-500/15 p-1.5 text-brand-400">
              <Target size={16} />
            </span>
            <p className="text-sm font-semibold text-white">Your Career Goal</p>
          </div>
          <p className="mt-3 text-lg font-semibold text-white">
            {target?.role_name ?? user?.preferred_role ?? 'Not chosen yet'}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-navy-400">
            {user?.career_goals ?? 'Pick a target role to see the skills you need.'}
          </p>
          <Link to="/career" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-teal-300 hover:underline">
            {target ? 'Change goal' : 'Choose a goal'} <ArrowRight size={12} />
          </Link>
        </Card>

        {/* skills you have */}
        <Card className="p-5">
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-emerald-500/10 p-1.5 text-emerald-400">
              <CheckCircle2 size={16} />
            </span>
            <p className="text-sm font-semibold text-white">Skills You Already Have</p>
            <span className="ml-auto text-sm font-semibold text-white">{skills.length}</span>
          </div>
          {profile.loading && !profile.data ? (
            <Spinner label="Loading skills" />
          ) : skills.length === 0 ? (
            <p className="mt-3 text-xs leading-relaxed text-navy-400">
              No skills added yet. Add your skills to get a useful gap analysis.
            </p>
          ) : (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {skills.slice(0, 6).map((skill) => (
                <span key={skill.skill_id} className="chip">
                  {skill.skill_name}
                  <span className="ml-1 text-navy-300">{LEVEL_LABEL[skill.proficiency] ?? skill.proficiency}</span>
                </span>
              ))}
              {skills.length > 6 && <span className="chip">+{skills.length - 6} more</span>}
            </div>
          )}
          <Link to="/settings" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-teal-300 hover:underline">
            Edit my skills <ArrowRight size={12} />
          </Link>
        </Card>

        {/* skills to learn */}
        <Card className="p-5">
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-brand-500/15 p-1.5 text-brand-400">
              <Layers size={16} />
            </span>
            <p className="text-sm font-semibold text-white">Skills You Need To Learn</p>
            {priorities.data && (
              <span className="ml-auto text-sm font-semibold text-white">
                {priorities.data.high.length + priorities.data.medium.length}
              </span>
            )}
          </div>
          {!target ? (
            <p className="mt-3 text-xs leading-relaxed text-navy-400">
              Choose a target role to see the skills it asks for.
            </p>
          ) : !priorities.data ? (
            <p className="mt-3 text-xs leading-relaxed text-navy-400">
              Run the career gap analysis to list the missing skills.
            </p>
          ) : toLearn.length === 0 ? (
            <p className="mt-3 text-xs leading-relaxed text-navy-400">
              No high or medium priority gaps right now.
            </p>
          ) : (
            <ul className="mt-3 space-y-1.5">
              {toLearn.map((skill) => (
                <li key={skill.skill_id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-medium text-navy-200">{skill.skill_name}</span>
                  <Badge tone={skill.priority === 'high' ? 'red' : 'amber'}>{skill.priority ?? 'medium'}</Badge>
                </li>
              ))}
            </ul>
          )}
          <Link to="/planner" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-teal-300 hover:underline">
            See my roadmap <ArrowRight size={12} />
          </Link>
        </Card>

        {/* trending skills */}
        <Card className="p-5">
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-amber-500/10 p-1.5 text-amber-400">
              <TrendingUp size={16} />
            </span>
            <p className="text-sm font-semibold text-white">Trending Skills</p>
            <Link to="/demand" className="ml-auto text-xs font-semibold text-teal-300 hover:underline">
              All trends
            </Link>
          </div>
          {overview.loading && !overview.data ? (
            <Spinner label="Loading trends" />
          ) : trending.length === 0 ? (
            <ul className="mt-3 space-y-1.5">
              {topSkills.map((skill) => (
                <li key={skill.skill_id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-medium text-navy-200">{skill.skill_name}</span>
                  <span className="text-navy-500">{skill.demand_percentage.toFixed(1)}% of jobs</span>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="mt-3 space-y-1.5">
              {trending.map((skill) => (
                <li key={skill.skill_id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <Sparkles size={11} className="shrink-0 text-amber-500" />
                    <span className="truncate font-medium text-navy-200">{skill.skill_name}</span>
                  </span>
                  <span
                    className={`shrink-0 font-semibold ${
                      skill.change_pp >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {skill.change_pp >= 0 ? '+' : ''}
                    {skill.change_pp.toFixed(1)} pp
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-[11px] text-navy-400">
            Change in the share of listings, latest window against the previous window.
          </p>
        </Card>

        {/* learning progress */}
        <Card className="p-5">
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-teal-50 p-1.5 text-teal-400">
              <GraduationCap size={16} />
            </span>
            <p className="text-sm font-semibold text-white">Learning Progress</p>
            <Link to="/plans" className="ml-auto text-xs font-semibold text-teal-300 hover:underline">
              Saved plans
            </Link>
          </div>
          {plans.loading && !plans.data ? (
            <Spinner label="Loading plans" />
          ) : activePlans.length === 0 ? (
            <p className="mt-3 text-xs leading-relaxed text-navy-400">
              No active plan yet. Create one from your skill gaps.
            </p>
          ) : (
            <div className="mt-3 space-y-3">
              {overallProgress !== null && (
                <div>
                  <div className="flex items-center justify-between text-xs text-navy-500">
                    <span>Overall</span>
                    <span className="font-semibold text-white">{overallProgress.toFixed(0)}%</span>
                  </div>
                  <div className="mt-1.5">
                    <ProgressBar value={overallProgress} tone="emerald" />
                  </div>
                </div>
              )}
              {activePlans.slice(0, 2).map((plan) => (
                <div key={plan.id} className="text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-navy-200">{plan.title}</span>
                    <span className="shrink-0 text-navy-500">{plan.progress_pct.toFixed(0)}%</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-navy-400">
                    {plan.items.filter((item) => item.status === 'completed').length} of {plan.items.length} steps done
                  </p>
                </div>
              ))}
            </div>
          )}
          <Link to="/planner" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-teal-300 hover:underline">
            Open my roadmap <ArrowRight size={12} />
          </Link>
        </Card>

        {/* recommended next steps */}
        <Card className="p-5">
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-violet-500/15 p-1.5 text-violet-400">
              <BookOpenCheck size={16} />
            </span>
            <p className="text-sm font-semibold text-white">Recommended Next Steps</p>
          </div>
          <ol className="mt-3 space-y-2.5">
            {nextSteps.map((step, index) => (
              <li key={step.title} className="flex gap-2">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#111D32]/5 text-[10px] font-semibold text-navy-200">
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white">{step.title}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-navy-400">{step.body}</p>
                  <Link to={step.to} className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-teal-300 hover:underline">
                    {step.label} <ArrowRight size={11} />
                  </Link>
                </div>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      {/* data snapshot */}
      {overview.data && (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="card flex items-center gap-3 p-4">
            <span className="rounded-lg bg-[#111D32]/5 p-2 text-navy-500">
              <BriefcaseBusiness size={16} />
            </span>
            <div>
              <p className="text-lg font-semibold leading-none text-white">
                {overview.data.summary.total_listings.toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-navy-400">Job listings analysed</p>
            </div>
          </div>
          <div className="card flex items-center gap-3 p-4">
            <span className="rounded-lg bg-[#111D32]/5 p-2 text-navy-500">
              <Layers size={16} />
            </span>
            <div>
              <p className="text-lg font-semibold leading-none text-white">{overview.data.summary.unique_skills}</p>
              <p className="mt-1 text-xs text-navy-400">Skills found in the data</p>
            </div>
          </div>
          <div className="card flex items-center gap-3 p-4">
            <span className="rounded-lg bg-[#111D32]/5 p-2 text-navy-500">
              <Clock3 size={16} />
            </span>
            <div>
              <p className="text-sm font-semibold leading-tight text-white">
                {overview.data.date_range.from ?? '—'} to {overview.data.date_range.to ?? '—'}
              </p>
              <p className="mt-1 text-xs text-navy-400">Listing dates in this sample</p>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
