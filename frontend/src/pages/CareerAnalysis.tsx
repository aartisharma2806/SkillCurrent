import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, CircleDashed, ListPlus, RefreshCw, Target, TriangleAlert } from 'lucide-react'
import { get, post } from '../lib/api'
import type { CareerTarget, GapAnalysis, GapItem, Plan, RoleOverview, UserSkill } from '../lib/types'
import { useAsync } from '../lib/useAsync'
import { SkillsEditor } from '../components/SkillsEditor'
import { CAREER_TABS, SectionTabs } from '../components/SectionTabs'
import { AiLoader } from '../components/AiLoader'
import {
  Badge,
  Card,
  CardHeader,
  EmptyState,
  ErrorNote,
  PageHeader,
  ProgressBar,
  Spinner,
} from '../components/ui'

const PRIORITY_TONE: Record<string, 'red' | 'amber' | 'slate'> = {
  high: 'red',
  medium: 'amber',
  low: 'slate',
}

const TIER_LABEL: Record<string, string> = {
  essential: 'Essential',
  frequently_requested: 'Frequent',
  optional: 'Optional',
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
        title="Career analysis"
        description="Compare your current skills against a target role to see what you cover, what to strengthen, and what is missing."
        actions={
          <button type="button" className="ts-button" onClick={analyse} disabled={working || !roleName}>
            <RefreshCw size={15} className={working ? 'animate-spin' : ''} />
            {working ? 'Analysing…' : 'Analyse gap'}
          </button>
        }
      />

      <ErrorNote error={error} />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[0.95fr_1.55fr]">
        {/* Left: Target role + editable skills */}
        <div className="space-y-5">
          <Card>
            <CardHeader title="Target role" subtitle="Roles present in the stored job listings" />
            <div className="p-4 sm:p-5">
              <select
                className="input"
                value={roleName}
                onChange={(event) => {
                  setRoleName(event.target.value)
                  setAnalysis(null)
                }}
                aria-label="Target role"
              >
                {roleOptions.map((role) => (
                  <option key={role.role_name} value={role.role_name}>
                    {role.role_name} ({role.listing_count} listings)
                  </option>
                ))}
              </select>

              {currentRole && (
                <div className="mt-4 space-y-2.5">
                  <p className="text-xs font-medium text-ink-muted">Most frequent requirements</p>
                  {currentRole.top_skills.slice(0, 6).map((skill) => (
                    <div key={skill.skill_id} className="grid grid-cols-[minmax(84px,120px)_minmax(0,1fr)_38px] items-center gap-2.5">
                      <span className="truncate text-[13px] text-ink">{skill.skill_name}</span>
                      <ProgressBar value={skill.frequency} height="h-1.5" />
                      <span className="text-right text-xs text-ink-muted tabular-nums">
                        {skill.frequency.toFixed(0)}%
                      </span>
                    </div>
                  ))}
                  <p className="border-t border-line-subtle pt-2.5 text-xs text-ink-muted tabular-nums">
                    Sample: {currentRole.listing_count} listings
                    {currentRole.sources?.length ? ` · ${currentRole.sources.join(', ')}` : ''}
                  </p>
                </div>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Your skills" subtitle="Self-assessed proficiency weights the match score" />
            <div className="p-4 sm:p-5">
              {profile.loading && skills.length === 0 ? (
                <Spinner label="Loading your skills" />
              ) : (
                <SkillsEditor skills={skills} onChange={setSkills} />
              )}
            </div>
          </Card>
        </div>

        {/* Right: Results */}
        <div className="space-y-5">
          {working ? (
            <Card>
              <AiLoader
                label="Analysing"
                size="lg"
                description={`Comparing your ${skills.length} ${skills.length === 1 ? 'skill' : 'skills'} against stored ${roleName} job listings and computing priority gaps…`}
                stages={['Matching requirements', 'Weighting proficiency', 'Ranking skill gaps']}
              />
            </Card>
          ) : !analysis ? (
            <Card>
              <EmptyState
                title="Ready to analyse"
                description="Choose a target role and confirm your saved skills on the left, then select Analyse gap to compute your ranked coverage."
                action={
                  <button type="button" className="ts-button" onClick={analyse} disabled={working || !roleName}>
                    Analyse gap
                  </button>
                }
              />
            </Card>
          ) : (
            <>
              <Card className="p-5">
                <div className="grid gap-5 sm:grid-cols-3 sm:items-end">
                  <div>
                    <p className="text-xs font-medium text-ink-muted">Weighted match</p>
                    <p className="mt-1 text-[34px] font-semibold leading-none tracking-[-0.025em] text-ink tabular-nums">
                      {analysis.coverage_score.toFixed(1)}%
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-ink-muted">Requirements checked</p>
                    <p className="mt-1 text-[24px] font-semibold leading-none text-ink tabular-nums">
                      {analysis.coverage_breakdown.requirements_considered}
                    </p>
                    <p className="mt-1 text-xs text-ink-muted tabular-nums">
                      In ≥{analysis.coverage_breakdown.min_requirement_frequency}% of {analysis.role_sample_size} listings
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-ink-muted">Weighted strength</p>
                    <p className="mt-1 text-[24px] font-semibold leading-none text-ink tabular-nums">
                      {(analysis.coverage_breakdown.weighted_strength * 100).toFixed(1)}%
                    </p>
                    <p className="mt-1 text-xs text-ink-muted">Beginner 0.35 → Expert 1.00</p>
                  </div>
                </div>

                {(() => {
                  const total = Math.max(1, analysis.coverage_breakdown.requirements_considered)
                  const covered = (analysis.coverage_breakdown.possessed / total) * 100
                  const partial = (analysis.coverage_breakdown.insufficient / total) * 100
                  const missing = Math.max(0, 100 - covered - partial)
                  return (
                    <div className="mt-5">
                      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-subtle">
                        <div className="h-full bg-status-pos" style={{ width: `${covered}%` }} />
                        <div className="h-full bg-status-warn" style={{ width: `${partial}%` }} />
                        <div className="h-full bg-status-neg" style={{ width: `${missing}%` }} />
                      </div>
                      <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-muted tabular-nums">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full bg-status-pos" />
                          Covered ({analysis.coverage_breakdown.possessed})
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full bg-status-warn" />
                          Partial ({analysis.coverage_breakdown.insufficient})
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full bg-status-neg" />
                          Missing ({analysis.coverage_breakdown.missing})
                        </span>
                      </div>
                    </div>
                  )
                })()}
              </Card>

              <Card className="overflow-hidden">
                <CardHeader
                  title="Skill gaps by priority"
                  subtitle="Ordered by requirement frequency, demand share, relatedness, and difficulty"
                  action={
                    <input
                      className="input h-8 w-44 text-xs"
                      placeholder="New plan name (optional)"
                      value={newPlanTitle}
                      onChange={(event) => setNewPlanTitle(event.target.value)}
                    />
                  }
                />
                {planNotice && (
                  <div className="mx-5 mt-3 rounded-lg border border-status-pos-border bg-status-pos-soft px-3 py-2 text-xs text-status-pos-ink">
                    {planNotice}
                  </div>
                )}
                <div className="max-h-[560px] divide-y divide-line-subtle overflow-y-auto">
                  {gaps.map((item) => (
                    <div key={item.skill_id} className="px-5 py-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-[14.5px] font-semibold text-ink">{item.skill_name}</p>
                            <Badge tone={PRIORITY_TONE[item.priority ?? 'low']}>{item.priority ?? 'low'}</Badge>
                            <Badge tone="slate">{TIER_LABEL[item.tier ?? 'optional']}</Badge>
                            <Badge tone={item.gap_level === 'missing' ? 'red' : 'amber'}>
                              {item.gap_level === 'missing' ? 'Missing' : 'Partial'}
                            </Badge>
                          </div>
                          <p className="mt-1 text-xs text-ink-muted tabular-nums">
                            {item.category} · in {item.requirement_frequency.toFixed(1)}% of {analysis.role_name} listings ({item.listing_count}) · overall demand {item.demand_percentage.toFixed(1)}%
                          </p>
                        </div>
                        <button type="button" className="btn-ghost btn-sm shrink-0" onClick={() => addToPlan(item)}>
                          <ListPlus size={13} /> Add to roadmap
                        </button>
                      </div>
                      <p className="mt-2 text-[13px] leading-relaxed text-ink-secondary">{item.explanation}</p>
                      {item.related_to_owned.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {item.related_to_owned.map((name) => (
                            <span key={name} className="chip">Related to {name}</span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                  {gaps.length === 0 && (
                    <div className="px-5 py-10 text-center text-sm text-ink-muted">
                      <CheckCircle2 className="mx-auto mb-2 text-status-pos" size={20} />
                      No missing requirements in the top list for {analysis.role_name}.
                    </div>
                  )}
                </div>
              </Card>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Card>
                  <CardHeader title="Covered skills" subtitle="Advanced or expert level in profile" />
                  <div className="flex flex-wrap gap-1.5 p-4 sm:px-5">
                    {analysis.possessed.length === 0 && (
                      <p className="text-xs text-ink-muted">No requirements are fully covered yet.</p>
                    )}
                    {analysis.possessed.map((item) => (
                      <span
                        key={item.skill_id}
                        className="inline-flex items-center gap-1 rounded-md border border-status-pos-border bg-status-pos-soft px-2 py-0.5 text-xs font-medium text-status-pos-ink"
                      >
                        <CheckCircle2 size={11} /> {item.skill_name}
                      </span>
                    ))}
                  </div>
                </Card>

                <Card>
                  <CardHeader title="Partial matches" subtitle="Saved below advanced level" />
                  <div className="flex flex-wrap gap-1.5 p-4 sm:px-5">
                    {analysis.insufficient.length === 0 && (
                      <p className="text-xs text-ink-muted">No partial matches.</p>
                    )}
                    {analysis.insufficient.map((item) => (
                      <span
                        key={item.skill_id}
                        className="inline-flex items-center gap-1 rounded-md border border-status-warn-border bg-status-warn-soft px-2 py-0.5 text-xs font-medium text-status-warn-ink"
                      >
                        <CircleDashed size={11} /> {item.skill_name} ({item.proficiency})
                      </span>
                    ))}
                  </div>
                </Card>
              </div>

              <Card className="p-5">
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-ink">
                      <Target size={13} className="text-accent" /> Method
                    </p>
                    <p className="text-xs leading-relaxed text-ink-muted">{analysis.methodology}</p>
                  </div>
                  <div>
                    <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-ink">
                      <TriangleAlert size={13} className="text-status-warn" /> Limits
                    </p>
                    <p className="text-xs leading-relaxed text-ink-muted">{analysis.limitations}</p>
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
