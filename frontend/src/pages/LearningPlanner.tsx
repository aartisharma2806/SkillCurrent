import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, CheckCircle2, Circle, ListPlus, PlayCircle, Trash2 } from 'lucide-react'
import { del, get, patch, post } from '../lib/api'
import type { CareerTarget, GapItem, Plan, PlanItem, UserSkill } from '../lib/types'
import { useAsync } from '../lib/useAsync'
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

const PRIORITY_TONE: Record<string, 'red' | 'amber' | 'slate'> = { high: 'red', medium: 'amber', low: 'slate' }

const STAGE_LABEL: Record<string, string> = {
  foundation: 'Start here',
  core: 'Build the core',
  applied: 'Apply it',
  advanced: 'Go deeper',
}

export default function LearningPlanner() {
  const targets = useAsync<CareerTarget[]>(() => get('/career-targets'), [])
  const plans = useAsync<Plan[]>(() => get('/learning-plans'), [])
  const profile = useAsync<UserSkill[]>(() => get('/profile/skills'), [])
  const [targetId, setTargetId] = useState<number | null>(null)
  const [activePlanId, setActivePlanId] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [planTitle, setPlanTitle] = useState('')
  const [planDate, setPlanDate] = useState('')
  const [showCreate, setShowCreate] = useState(false)

  useEffect(() => {
    if (targetId === null && targets.data?.length) setTargetId(targets.data[0].id)
  }, [targets.data, targetId])

  useEffect(() => {
    if (activePlanId === null && plans.data?.length) setActivePlanId(plans.data[0].id)
  }, [plans.data, activePlanId])

  const priorities = useAsync<{ role_name: string; coverage_score: number; high: GapItem[]; medium: GapItem[]; low: GapItem[]; methodology: string }>(
    () => (targetId ? get(`/career-targets/${targetId}/priorities`) : Promise.resolve(null as unknown as never)),
    [targetId],
  )

  const activePlan = useMemo(
    () => plans.data?.find((plan) => plan.id === activePlanId) ?? null,
    [plans.data, activePlanId],
  )

  const orderedItems = useMemo(() => {
    if (!activePlan) return []
    return [...activePlan.items].sort(
      (a, b) => (a.roadmap_order ?? 0) - (b.roadmap_order ?? 0),
    )
  }, [activePlan])

  const generateRoadmap = async () => {
    if (!targetId) return
    setBusy(true)
    setError(null)
    try {
      const plan = await post<Plan>('/learning-plans/generate-roadmap', {
        target_id: targetId,
        title: planTitle.trim() || undefined,
      })
      setPlanTitle('')
      plans.reload()
      setActivePlanId(plan.id)
      setShowCreate(false)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const createPlan = async () => {
    if (!targetId) return
    setBusy(true)
    setError(null)
    try {
      const target = targets.data?.find((item) => item.id === targetId)
      const plan = await post<Plan>('/learning-plans', {
        title: planTitle.trim() || `${target?.role_name ?? 'Career'} learning plan`,
        target_id: targetId,
        role_name: target?.role_name,
        target_date: planDate || null,
      })
      setPlanTitle('')
      setPlanDate('')
      plans.reload()
      setActivePlanId(plan.id)
      setShowCreate(false)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const addSkill = async (item: GapItem) => {
    setError(null)
    try {
      let planId = activePlanId
      if (!planId) {
        const target = targets.data?.find((entry) => entry.id === targetId)
        const plan = await post<Plan>('/learning-plans', {
          title: planTitle.trim() || `${target?.role_name ?? 'Career'} learning plan`,
          target_id: targetId,
          role_name: target?.role_name,
        })
        plans.reload()
        planId = plan.id
        setActivePlanId(plan.id)
      }
      await post<Plan>(`/learning-plans/${planId}/items`, {
        skill_id: item.skill_id,
        priority: item.priority ?? 'medium',
      })
      plans.reload()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const updateItem = async (item: PlanItem, changes: Record<string, unknown>) => {
    if (!activePlan) return
    setError(null)
    try {
      await patch<Plan>(`/learning-plans/${activePlan.id}/items/${item.id}`, changes)
      plans.reload()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const removeItem = async (item: PlanItem) => {
    if (!activePlan) return
    try {
      await del<Plan>(`/learning-plans/${activePlan.id}/items/${item.id}`)
      plans.reload()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const ownedNames = new Set(profile.data?.map((skill) => skill.skill_name) ?? [])

  return (
    <div className="animate-in">
      <PageHeader
        title="My Learning Roadmap"
        description="A simple step-by-step plan for your target role. Start at step 1 and mark steps as you learn."
      />

      <ErrorNote error={error} />

      {targets.data && targets.data.length === 0 ? (
        <Card>
          <EmptyState
            title="Choose a career goal first"
            description="Open Career Analysis, pick a target role and run the analysis. Your roadmap follows from there."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
          {/* recommended skills */}
          <div className="xl:col-span-2">
            <Card>
              <CardHeader title="Skills to learn next" subtitle="In the best order for you" />
              <div className="border-b border-navy-100 px-4 py-3">
                <label className="block">
                  <span className="label">Your target role</span>
                  <select
                    className="input"
                    value={targetId ?? ''}
                    onChange={(event) => setTargetId(Number(event.target.value))}
                  >
                    {targets.data?.map((target) => (
                      <option key={target.id} value={target.id}>
                        {target.role_name}
                      </option>
                    ))}
                  </select>
                </label>
                {priorities.data && (
                  <p className="mt-2 text-xs text-navy-500">
                    You match <strong className="text-white">{priorities.data.coverage_score.toFixed(0)}%</strong>{' '}
                    of this role today.
                  </p>
                )}
              </div>

              {priorities.loading && !priorities.data ? (
                <Spinner label="Ranking skills" />
              ) : (
                <div className="max-h-[560px] divide-y divide-white/10 overflow-y-auto">
                  {(['high', 'medium', 'low'] as const).map((level) => (
                    <div key={level}>
                      <div className="sticky top-0 flex items-center justify-between bg-[#111D32]/95 px-4 py-1.5 backdrop-blur">
                        <Badge tone={PRIORITY_TONE[level]}>
                          {level === 'high' ? 'Learn first' : level === 'medium' ? 'Learn next' : 'Nice to have'}
                        </Badge>
                        <span className="text-[11px] text-navy-400">
                          {priorities.data?.[level].length ?? 0} skills
                        </span>
                      </div>
                      {(priorities.data?.[level] ?? []).map((item) => (
                        <div key={item.skill_id} className="flex items-start gap-3 px-4 py-3">
                          <div className="min-w-0 flex-1">
                            <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-white">
                              {item.skill_name}
                              {item.gap_level === 'insufficient' && <Badge tone="amber">improve</Badge>}
                              {ownedNames.has(item.skill_name) && <Badge tone="teal">you have it</Badge>}
                            </p>
                            <p className="mt-0.5 text-[11px] text-navy-400">
                              Asked for in {item.requirement_frequency.toFixed(1)}% of jobs · in demand by{' '}
                              {item.demand_percentage.toFixed(1)}%
                            </p>
                            <p className="mt-1 text-[11px] leading-relaxed text-navy-200">{item.explanation}</p>
                          </div>
                          <button className="btn-ghost btn-sm shrink-0" onClick={() => addSkill(item)}>
                            <ListPlus size={13} /> Add
                          </button>
                        </div>
                      ))}
                      {(priorities.data?.[level] ?? []).length === 0 && (
                        <p className="px-4 pb-3 text-[11px] text-navy-400">No skills in this group.</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
              <div className="border-t border-navy-100 px-4 py-2.5">
                <Note>{priorities.data?.methodology ?? 'Select a career goal to see the method.'}</Note>
              </div>
            </Card>
          </div>

          {/* roadmap */}
          <div className="space-y-4 xl:col-span-3">
            <Card>
              <CardHeader
                title={activePlan ? activePlan.title : 'Your roadmap'}
                subtitle={activePlan?.role_name ?? 'Create a plan to start'}
                action={
                  <div className="flex items-center gap-1.5">
                    {plans.data && plans.data.length > 0 && (
                      <select
                        className="input h-8 w-auto max-w-[160px] text-xs"
                        value={activePlanId ?? ''}
                        onChange={(event) => setActivePlanId(Number(event.target.value))}
                        aria-label="Choose a plan"
                      >
                        {plans.data.map((plan) => (
                          <option key={plan.id} value={plan.id}>
                            {plan.title}
                          </option>
                        ))}
                      </select>
                    )}
                    <button className="btn-ghost btn-sm" onClick={() => setShowCreate((open) => !open)}>
                      New plan
                    </button>
                  </div>
                }
              />

              {showCreate && (
                <div className="space-y-2.5 border-b border-navy-100 bg-[#111D32]/5 px-4 py-3">
                  <input
                    className="input"
                    placeholder="Plan name (optional)"
                    value={planTitle}
                    onChange={(event) => setPlanTitle(event.target.value)}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-2 text-xs text-navy-500">
                      Target date
                      <input
                        type="date"
                        className="input h-9 w-auto text-xs"
                        value={planDate}
                        onChange={(event) => setPlanDate(event.target.value)}
                      />
                    </label>
                    <button className="btn-accent" onClick={generateRoadmap} disabled={busy || !targetId}>
                      {busy ? 'Building…' : 'Build roadmap from my gaps'}
                    </button>
                    <button className="btn-ghost" onClick={createPlan} disabled={busy || !targetId}>
                      Create empty plan
                    </button>
                  </div>
                  <p className="text-[11px] text-navy-400">
                    “Build roadmap” adds the recommended skills, in order, with time estimates and a project idea.
                  </p>
                </div>
              )}

              {!activePlan ? (
                <EmptyState
                  title="No roadmap yet"
                  description="Click “New plan”, then “Build roadmap from my gaps”. You can also add single skills from the list."
                />
              ) : (
                <>
                  <div className="px-4 py-3">
                    <div className="flex items-center justify-between text-xs text-navy-500">
                      <span>
                        {activePlan.items.filter((item) => item.status === 'completed').length} of{' '}
                        {activePlan.items.length} steps done
                      </span>
                      <span className="font-semibold text-white">{activePlan.progress_pct.toFixed(0)}%</span>
                    </div>
                    <div className="mt-1.5">
                      <ProgressBar value={activePlan.progress_pct} tone="emerald" />
                    </div>
                    {activePlan.target_date && (
                      <p className="mt-2 inline-flex items-center gap-1 text-[11px] text-navy-400">
                        <CalendarDays size={12} /> Target date {activePlan.target_date}
                      </p>
                    )}
                  </div>

                  {orderedItems.length === 0 ? (
                    <EmptyState
                      title="This plan is empty"
                      description="Add skills from the list on the left, or build the roadmap from your gaps."
                    />
                  ) : (
                    <ol className="divide-y divide-white/10 border-t border-navy-100">
                      {orderedItems.map((item, index) => (
                        <li key={item.id} className="flex gap-3 px-4 py-3">
                          <div className="flex flex-col items-center">
                            <button
                              onClick={() =>
                                updateItem(item, {
                                  status:
                                    item.status === 'completed'
                                      ? 'todo'
                                      : item.status === 'todo'
                                        ? 'in_progress'
                                        : 'completed',
                                })
                              }
                              title="Change status: to do → in progress → done"
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${
                                item.status === 'completed'
                                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                                  : item.status === 'in_progress'
                                    ? 'border-sky-200 bg-brand-500/15 text-brand-400'
                                    : 'border-white/15 bg-[#111D32] text-navy-500'
                              }`}
                            >
                              {item.status === 'completed' ? (
                                <CheckCircle2 size={16} />
                              ) : item.status === 'in_progress' ? (
                                <PlayCircle size={16} />
                              ) : (
                                index + 1
                              )}
                            </button>
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p
                                className={`text-sm font-medium ${
                                  item.status === 'completed' ? 'text-navy-400 line-through' : 'text-white'
                                }`}
                              >
                                {item.skill_name}
                              </p>
                              {item.stage && (
                                <Badge tone="blue">{STAGE_LABEL[item.stage] ?? item.stage}</Badge>
                              )}
                              <Badge tone={PRIORITY_TONE[item.priority]}>{item.priority}</Badge>
                              {item.status === 'in_progress' && <Badge tone="blue">in progress</Badge>}
                            </div>

                            <div className="mt-1 space-y-1 text-[11px] leading-relaxed text-navy-500">
                              {item.estimated_hours ? (
                                <p>About {item.estimated_hours} hours of study.</p>
                              ) : null}
                              {item.prerequisites && item.prerequisites.length > 0 && (
                                <p>Learn first: {item.prerequisites.join(', ')}.</p>
                              )}
                              {item.project && <p>Practice project: {item.project}</p>}
                              {item.milestones && item.milestones.length > 0 && (
                                <ul className="list-disc pl-4">
                                  {item.milestones.map((milestone) => (
                                    <li key={milestone}>{milestone}</li>
                                  ))}
                                </ul>
                              )}
                              {item.resources && item.resources.length > 0 && (
                                <div className="flex flex-wrap gap-x-2 gap-y-1">
                                  {item.resources.map((resource) => (
                                    <a
                                      key={resource.url}
                                      href={resource.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="text-teal-300 underline"
                                    >
                                      {resource.title}
                                    </a>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <button
                              onClick={() =>
                                updateItem(item, { status: item.status === 'completed' ? 'todo' : 'completed' })
                              }
                              className="text-[11px] font-semibold text-teal-300 hover:underline"
                            >
                              {item.status === 'completed' ? 'Mark not done' : 'Mark done'}
                            </button>
                            <button
                              onClick={() => removeItem(item)}
                              className="rounded-md p-1 text-navy-300 hover:bg-rose-500/10 hover:text-rose-400"
                              aria-label={`Remove ${item.skill_name}`}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  )
}
