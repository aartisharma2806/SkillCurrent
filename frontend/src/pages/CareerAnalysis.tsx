import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, CircleDashed, ListPlus, RefreshCw, Target, TriangleAlert } from 'lucide-react'
import { get, post } from '../lib/api'
import type { CareerTarget, GapAnalysis, GapItem, Plan, RoleOverview, UserSkill } from '../lib/types'
import { useAsync } from '../lib/useAsync'
import { SkillsEditor } from '../components/SkillsEditor'
import { CAREER_TABS, SectionTabs } from '../components/SectionTabs'
import {
  Badge,
  Card,
  CardHeader,
  EmptyState,
  ErrorNote,
  Note,
  PageHeader,
  ProgressBar,
  Spinner,
} from '../components/ui'

const PRIORITY_TONE: Record<string, 'red' | 'amber' | 'slate'> = {
  high: 'red',
  medium: 'amber',
  low: 'slate',
}

const TIER_TONE: Record<string, 'teal' | 'slate' | 'amber'> = {
  essential: 'teal',
  frequently_requested: 'amber',
  optional: 'slate',
}

const TIER_LABEL: Record<string, string> = {
  essential: 'essential',
  frequently_requested: 'frequent',
  optional: 'optional',
}

export default function CareerAnalysis() {
  const navigate = useNavigate()
  const [roleName, setRoleName] = useState('')
  const [target, setTarget] = useState<CareerTarget | null>(null)
  const [analysis, setAnalysis] = useState<GapAnalysis | null>(null)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [planNotice, setPlanNotice] = useState<string | null>(null)
  const [newPlanTitle, setNewPlanTitle] = useState('')

  const roles = useAsync<{ roles: RoleOverview[] }>(() => get('/roles'), [])
  const profile = useAsync<UserSkill[]>(() => get('/profile/skills'), [])
  const targets = useAsync<CareerTarget[]>(() => get('/career-targets'), [])
  const plans = useAsync<Plan[]>(() => get('/learning-plans'), [])
  const [skills, setSkills] = useState<UserSkill[]>([])

  useEffect(() => {
    if (profile.data) setSkills(profile.data)
  }, [profile.data])

  useEffect(() => {
    if (!roleName && roles.data?.roles.length) {
      const preferred = targets.data?.[0]?.role_name
      setRoleName(preferred ?? roles.data.roles[0].role_name)
      if (targets.data?.[0]) setTarget(targets.data[0])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roles.data, targets.data])

  const roleOptions = roles.data?.roles ?? []
  const currentRole = roleOptions.find((role) => role.role_name === roleName)
  const existingPlan = useMemo(
    () => plans.data?.find((plan) => target && plan.target_id === target.id),
    [plans.data, target],
  )

  const analyse = async () => {
    if (!roleName) return
    setWorking(true)
    setError(null)
    setPlanNotice(null)
    try {
      let activeTarget = target
      if (!activeTarget || activeTarget.role_name !== roleName) {
        activeTarget = await post<CareerTarget>('/career-targets', { role_name: roleName })
        setTarget(activeTarget)
      }
      const result = await post<GapAnalysis>(`/career-targets/${activeTarget.id}/analyze`)
      setAnalysis(result)
      targets.reload()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setWorking(false)
    }
  }

  const addToPlan = async (item: GapItem) => {
    setError(null)
    try {
      let plan = existingPlan
      if (!plan) {
        if (!target) throw new Error('Run the analysis first')
        plan = await post<Plan>('/learning-plans', {
          title: newPlanTitle.trim() || `${target.role_name} learning plan`,
          target_id: target.id,
          role_name: target.role_name,
        })
        plans.reload()
      }
      await post<Plan>(`/learning-plans/${plan.id}/items`, {
        skill_id: item.skill_id,
        priority: item.priority ?? 'medium',
      })
      plans.reload()
      setPlanNotice(`${item.skill_name} added to “${plan.title}”.`)
      navigate('/planner')
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const gaps = useMemo(() => {
    if (!analysis) return []
    return [...analysis.missing, ...analysis.insufficient].sort((a, b) => b.priority_score - a.priority_score)
  }, [analysis])

  return (
    <div className="animate-in">
      <SectionTabs tabs={CAREER_TABS} />
      <PageHeader
        title="Career Analysis"
        description="Compare your skills with your target role. See what you have, what needs work, and what is missing."
        actions={
          <button className="btn-accent" onClick={analyse} disabled={working || !roleName}>
            <RefreshCw size={15} className={working ? 'animate-spin' : ''} />
            {working ? 'Analysing…' : 'Analyse gap'}
          </button>
        }
      />

      <ErrorNote error={error} />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="space-y-4">
          <Card>
            <CardHeader title="Target role" subtitle="Roles that have listings in the dataset" />
            <div className="px-4 py-3">
              <select
                className="input"
                value={roleName}
                onChange={(event) => {
                  setRoleName(event.target.value)
                  setAnalysis(null)
                }}
              >
                {roleOptions.map((role) => (
                  <option key={role.role_name} value={role.role_name}>
                    {role.role_name} ({role.listing_count} listings)
                  </option>
                ))}
              </select>
              {currentRole && (
                <div className="mt-3 space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-navy-400">
                    Top requirements in this role
                  </p>
                  {currentRole.top_skills.slice(0, 6).map((skill) => (
                    <div key={skill.skill_id} className="flex items-center gap-2">
                      <span className="w-32 truncate text-xs text-navy-200">{skill.skill_name}</span>
                      <div className="flex-1">
                        <ProgressBar value={skill.frequency} height="h-1.5" />
                      </div>
                      <span className="w-10 text-right text-[11px] text-navy-500">
                        {skill.frequency.toFixed(0)}%
                      </span>
                    </div>
                  ))}
                  <p className="pt-1 text-[11px] text-navy-400">
                    Sample: {currentRole.listing_count} listings with this role.
                  </p>
                  {currentRole.sources && currentRole.sources.length > 0 && (
                    <p className="text-[11px] text-navy-400">
                      Sources: {currentRole.sources.join(', ')}
                      {currentRole.last_updated ? ` · updated ${new Date(currentRole.last_updated).toLocaleDateString()}` : ''}
                    </p>
                  )}
                </div>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Your skills" subtitle="Self-assessed proficiency drives the weighting" />
            <div className="px-4 py-3">
              {profile.loading && skills.length === 0 ? (
                <Spinner label="Loading your skills" />
              ) : (
                <SkillsEditor skills={skills} onChange={setSkills} />
              )}
            </div>
          </Card>
        </div>

        <div className="space-y-4 xl:col-span-2">
          {!analysis ? (
            <Card>
              <EmptyState
                title="No analysis yet"
                description="Pick a target role, add the skills you already have, then run the analysis. Results are stored in the database."
              />
            </Card>
          ) : (
            <>
              {/* simple gap picture */}
              <Card className="p-4">
                <p className="text-sm font-semibold text-white">Your skill gap at a glance</p>
                <p className="mt-0.5 text-xs text-navy-400">
                  How your current skills match the {analysis.role_sample_size} {analysis.role_name} listings.
                </p>
                {(() => {
                  const total = Math.max(1, analysis.coverage_breakdown.requirements_considered)
                  const covered = (analysis.coverage_breakdown.possessed / total) * 100
                  const partial = (analysis.coverage_breakdown.insufficient / total) * 100
                  const missing = Math.max(0, 100 - covered - partial)
                  return (
                    <>
                      <div className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-navy-100">
                        <div className="h-full bg-emerald-500/100" style={{ width: `${covered}%` }} />
                        <div className="h-full bg-amber-400" style={{ width: `${partial}%` }} />
                        <div className="h-full bg-rose-400" style={{ width: `${missing}%` }} />
                      </div>
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-navy-500">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full bg-emerald-500/100" />
                          You have it ({analysis.coverage_breakdown.possessed})
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full bg-amber-400" />
                          Needs work ({analysis.coverage_breakdown.insufficient})
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full bg-rose-400" />
                          Missing ({analysis.coverage_breakdown.missing})
                        </span>
                      </div>
                    </>
                  )
                })()}
              </Card>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Card className="p-4">
                  <p className="text-xs font-medium uppercase tracking-wide text-navy-400">How much you match</p>
                  <p className="mt-1 text-3xl font-semibold text-white">
                    {analysis.coverage_score.toFixed(1)}
                    <span className="text-base font-medium text-navy-400">%</span>
                  </p>
                  <div className="mt-2">
                    <ProgressBar value={analysis.coverage_score} tone="teal" />
                  </div>
                  <p className="mt-2 text-[11px] text-navy-400">
                    {analysis.coverage_breakdown.possessed} covered · {analysis.coverage_breakdown.insufficient} partial ·{' '}
                    {analysis.coverage_breakdown.missing} missing
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs font-medium uppercase tracking-wide text-navy-400">Requirements considered</p>
                  <p className="mt-1 text-3xl font-semibold text-white">
                    {analysis.coverage_breakdown.requirements_considered}
                  </p>
                  <p className="mt-1 text-[11px] text-navy-400">
                    Skills required by at least {analysis.coverage_breakdown.min_requirement_frequency}% of{' '}
                    {analysis.role_sample_size} {analysis.role_name} listings
                  </p>
                  {analysis.data_profile?.source_names?.length ? (
                    <p className="mt-1 text-[11px] text-navy-400">
                      Sources: {analysis.data_profile.source_names.join(', ')}
                      {analysis.data_profile.last_updated ? ` · updated ${new Date(analysis.data_profile.last_updated).toLocaleDateString()}` : ''}
                      {analysis.data_profile.posted_range?.from ? ` · posted ${analysis.data_profile.posted_range.from} to ${analysis.data_profile.posted_range.to}` : ''}
                    </p>
                  ) : null}
                </Card>
                <Card className="p-4">
                  <p className="text-xs font-medium uppercase tracking-wide text-navy-400">Weighted strength</p>
                  <p className="mt-1 text-3xl font-semibold text-white">
                    {(analysis.coverage_breakdown.weighted_strength * 100).toFixed(1)}
                    <span className="text-base font-medium text-navy-400">%</span>
                  </p>
                  <p className="mt-1 text-[11px] text-navy-400">
                    Proficiency weighted: beginner 0.35 → expert 1.00
                  </p>
                </Card>
              </div>

              <Card>
                <CardHeader
                  title="Skill gap by priority"
                  subtitle="Ranked by requirement frequency, market demand, relatedness to your skills and difficulty"
                  action={
                    <input
                      className="input h-8 w-48 text-xs"
                      placeholder="Plan name (optional)"
                      value={newPlanTitle}
                      onChange={(event) => setNewPlanTitle(event.target.value)}
                    />
                  }
                />
                {planNotice && (
                  <div className="mx-4 mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
                    {planNotice}
                  </div>
                )}
                <div className="max-h-[560px] divide-y divide-white/10 overflow-y-auto">
                  {gaps.map((item) => (
                    <div key={item.skill_id} className="px-4 py-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-white">
                            {item.skill_name}
                            <Badge tone={PRIORITY_TONE[item.priority ?? 'low']}>{item.priority ?? 'low'}</Badge>
                            <Badge tone={TIER_TONE[item.tier ?? 'optional']}>{TIER_LABEL[item.tier ?? 'optional']}</Badge>
                            <Badge tone={item.gap_level === 'missing' ? 'red' : 'amber'}>
                              {item.gap_level}
                            </Badge>
                          </p>
                          <p className="mt-0.5 text-[11px] text-navy-400">
                            {item.category} · asked for in {item.requirement_frequency.toFixed(1)}% of jobs (
                            {item.listing_count}) · in demand by {item.demand_percentage.toFixed(1)}%
                          </p>
                        </div>
                        <button className="btn-ghost btn-sm" onClick={() => addToPlan(item)}>
                          <ListPlus size={13} /> Add to my plan
                        </button>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-navy-200">
                        <span className="font-semibold text-navy-200">Why it matters: </span>
                        {item.explanation}
                      </p>
                      {item.related_to_owned.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {item.related_to_owned.map((name) => (
                            <span key={name} className="chip">near {name}</span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                  {gaps.length === 0 && (
                    <div className="px-4 py-10 text-center text-sm text-navy-500">
                      <CheckCircle2 className="mx-auto mb-2 text-emerald-500" size={20} />
                      No missing requirements in the top list. Add more skills for other roles to compare.
                    </div>
                  )}
                </div>
              </Card>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Card>
                  <CardHeader title="Skills you already cover" subtitle="Advanced or expert level" />
                  <div className="flex flex-wrap gap-1.5 px-4 py-3">
                    {analysis.possessed.length === 0 && (
                      <p className="text-xs text-navy-400">None of the requirements are fully covered yet.</p>
                    )}
                    {analysis.possessed.map((item) => (
                      <span key={item.skill_id} className="inline-flex items-center gap-1 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-300">
                        <CheckCircle2 size={11} /> {item.skill_name}
                      </span>
                    ))}
                  </div>
                </Card>
                <Card>
                  <CardHeader title="Partial coverage" subtitle="Owned but below advanced level" />
                  <div className="flex flex-wrap gap-1.5 px-4 py-3">
                    {analysis.insufficient.length === 0 && (
                      <p className="text-xs text-navy-400">No partial matches.</p>
                    )}
                    {analysis.insufficient.map((item) => (
                      <span key={item.skill_id} className="inline-flex items-center gap-1 rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-1 text-[11px] font-medium text-amber-300">
                        <CircleDashed size={11} /> {item.skill_name} ({item.proficiency})
                      </span>
                    ))}
                  </div>
                </Card>
              </div>

              <Card>
                <div className="grid grid-cols-1 gap-3 px-4 py-3 md:grid-cols-2">
                  <div>
                    <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-navy-200">
                      <Target size={13} className="text-teal-400" /> How the coverage score works
                    </p>
                    <p className="text-[11px] leading-relaxed text-navy-500">{analysis.methodology}</p>
                  </div>
                  <div>
                    <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-navy-200">
                      <TriangleAlert size={13} className="text-amber-500" /> Limits
                    </p>
                    <p className="text-[11px] leading-relaxed text-navy-500">{analysis.limitations}</p>
                  </div>
                </div>
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
