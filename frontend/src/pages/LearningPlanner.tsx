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
const STATUS_TONE: Record<string, 'slate' | 'blue' | 'green'> = { todo: 'slate', in_progress: 'blue', completed: 'green' }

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
        title="Learning priority planner"
        description="Priorities come from the gap analysis: requirement frequency, current demand, relatedness to your existing skills and learning difficulty."
      />

      <ErrorNote error={error} />

      {targets.data && targets.data.length === 0 ? (
        <Card>
          <EmptyState
            title="No career target yet"
            description="Open Career Analysis, choose a target role and run the analysis. Priorities and plans follow from there."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
          <div className="space-y-4 xl:col-span-3">
            <Card>
              <CardHeader title="Recommended skills" subtitle="Ranked by the priority score" />
              <div className="flex flex-wrap items-end gap-2 border-b border-navy-100 px-4 py-3">
                <label className="min-w-[180px] flex-1">
                  <span className="label">Target role</span>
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
                <div className="text-xs text-navy-500">
                  {priorities.data ? (
                    <>
                      Coverage now:{' '}
                      <strong className="text-navy-800">{priorities.data.coverage_score.toFixed(1)}%</strong>
                    </>
                  ) : null}
                </div>
              </div>

              {priorities.loading && !priorities.data ? (
                <Spinner label="Ranking skills" />
              ) : (
                <div className="max-h-[520px] divide-y divide-navy-50 overflow-y-auto">
                  {(['high', 'medium', 'low'] as const).map((level) => (
                    <div key={level}>
                      <div className="sticky top-0 flex items-center justify-between bg-white/95 px-4 py-1.5 backdrop-blur">
                        <Badge tone={PRIORITY_TONE[level]}>{level} priority</Badge>
                        <span className="text-[11px] text-navy-400">
                          {priorities.data?.[level].length ?? 0} skills
                        </span>
                      </div>
                      {(priorities.data?.[level] ?? []).map((item) => (
                        <div key={item.skill_id} className="flex items-start gap-3 px-4 py-2.5">
                          <div className="min-w-0 flex-1">
                            <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-navy-800">
                              {item.skill_name}
                              {item.gap_level === 'insufficient' && <Badge tone="amber">improve</Badge>}
                              {ownedNames.has(item.skill_name) && <Badge tone="teal">in profile</Badge>}
                            </p>
                            <p className="mt-0.5 text-[11px] text-navy-400">
                              required by {item.requirement_frequency.toFixed(1)}% · demand{' '}
                              {item.demand_percentage.toFixed(1)}% · score {item.priority_score.toFixed(0)}
                            </p>
                            <p className="mt-1 text-[11px] leading-relaxed text-navy-600">{item.explanation}</p>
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
                <Note>{priorities.data?.methodology ?? 'Select a career target to see the method.'}</Note>
              </div>
            </Card>
          </div>

          <div className="space-y-4 xl:col-span-2">
            <Card>
              <CardHeader title="Create a learning plan" subtitle="Saved in the database, multiple plans allowed" />
              <div className="space-y-2.5 px-4 py-3">
                <input
                  className="input"
                  placeholder="Plan title"
                  value={planTitle}
                  onChange={(event) => setPlanTitle(event.target.value)}
                />
                <label className="block">
                  <span className="label">Target completion date</span>
                  <input
                    type="date"
                    className="input"
                    value={planDate}
                    onChange={(event) => setPlanDate(event.target.value)}
                  />
                </label>
                <button className="btn-primary w-full" onClick={createPlan} disabled={busy || !targetId}>
                  {busy ? 'Creating…' : 'Create empty plan'}
                </button>
                <button className="btn-accent w-full" onClick={generateRoadmap} disabled={busy || !targetId}>
                  {busy ? 'Generating…' : 'Generate roadmap from gap'}
                </button>
              </div>
            </Card>

            <Card>
              <CardHeader
                title={activePlan ? activePlan.title : 'Active plan'}
                subtitle={activePlan?.role_name ?? 'Choose a plan'}
                action={
                  plans.data && plans.data.length > 0 ? (
                    <select
                      className="input h-8 w-auto text-xs"
                      value={activePlanId ?? ''}
                      onChange={(event) => setActivePlanId(Number(event.target.value))}
                    >
                      {plans.data.map((plan) => (
                        <option key={plan.id} value={plan.id}>
                          {plan.title}
                        </option>
                      ))}
                    </select>
                  ) : undefined
                }
              />
              {!activePlan ? (
                <EmptyState title="No plan yet" description="Create a plan, then add recommended skills to it." />
              ) : (
                <>
                  <div className="px-4 py-3">
                    <div className="flex items-center justify-between text-xs text-navy-500">
                      <span>Progress</span>
                      <span className="font-semibold text-navy-800">{activePlan.progress_pct.toFixed(0)}%</span>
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
                  <div className="divide-y divide-navy-50">
                    {activePlan.items.map((item) => (
                      <div key={item.id} className="flex items-center gap-2 px-4 py-2.5">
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
                          title="Cycle status: todo → in progress → completed"
                          className="text-navy-400 hover:text-teal-600"
                        >
                          {item.status === 'completed' ? (
                            <CheckCircle2 size={17} className="text-emerald-500" />
                          ) : item.status === 'in_progress' ? (
                            <PlayCircle size={17} className="text-sky-500" />
                          ) : (
                            <Circle size={17} />
                          )}
                        </button>
                                                  <div className="min-w-0 flex-1">
                            <p className={`truncate text-sm ${item.status === 'completed' ? 'text-navy-400 line-through' : 'text-navy-800'}`}>
                              {item.skill_name}
                            </p>
                            <div className="mt-0.5 flex flex-wrap gap-1">
                              <Badge tone={PRIORITY_TONE[item.priority]}>{item.priority}</Badge>
                              <Badge tone={STATUS_TONE[item.status]}>{item.status.replace('_', ' ')}</Badge>
                              {item.stage && <Badge tone="slate">{item.stage}</Badge>}
                            </div>
                            <div className="mt-1 space-y-1 text-[11px] leading-relaxed text-navy-500">
                              {item.estimated_hours ? <p>Estimated time: about {item.estimated_hours} hours.</p> : null}
                              {item.prerequisites && item.prerequisites.length > 0 && (
                                <p>Prerequisites: {item.prerequisites.join(', ')}.</p>
                              )}
                              {item.project && <p>Project: {item.project}</p>}
                              {item.milestones && item.milestones.length > 0 && (
                                <ul className="list-disc pl-4">
                                  {item.milestones.map((milestone) => (
                                    <li key={milestone}>{milestone}</li>
                                  ))}
                                </ul>
                              )}
                              {item.resources && item.resources.length > 0 && (
                                <div className="flex flex-wrap gap-1">
                                  {item.resources.map((resource) => (
                                    <a
                                      key={resource.url}
                                      href={resource.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="text-teal-700 underline"
                                    >
                                      {resource.title}
                                    </a>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        <button
                          onClick={() => removeItem(item)}
                          className="rounded-md p-1 text-navy-300 hover:bg-rose-50 hover:text-rose-600"
                          aria-label={`Remove ${item.skill_name}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}
                    {activePlan.items.length === 0 && (
                      <p className="px-4 py-6 text-center text-xs text-navy-400">
                        No skills yet. Add recommendations from the left.
                      </p>
                    )}
                  </div>
                </>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  )
}
