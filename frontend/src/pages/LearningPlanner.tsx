import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, CheckCircle2, Circle, ListPlus, PlayCircle, Trash2 } from 'lucide-react'
import { del, get, patch, post } from '../lib/api'
import type { CareerTarget, GapItem, Plan, PlanItem, RoleOverview, UserSkill } from '../lib/types'
import { useAsync } from '../lib/useAsync'
import { Badge, EmptyState, ErrorNote, Note, ProgressBar, Spinner } from '../components/ui'
import { AiLoader } from '../components/AiLoader'

const PRIORITY_TONE: Record<string, 'red' | 'amber' | 'slate'> = {
  high: 'red',
  medium: 'amber',
  low: 'slate',
}

const STAGE_LABEL: Record<string, string> = {
  foundation: 'Foundation',
  core: 'Core',
  applied: 'Applied',
  advanced: 'Advanced',
}

type StatusKey = 'todo' | 'in_progress' | 'completed'

const COLUMNS: { key: StatusKey; label: string; emptyText: string }[] = [
  { key: 'todo', label: 'To do', emptyText: 'No queued skills. Add gaps below or generate a roadmap.' },
  { key: 'in_progress', label: 'In progress', emptyText: 'Nothing in progress yet. Start one skill from To do.' },
  { key: 'completed', label: 'Completed', emptyText: 'Completed skills appear here as you finish them.' },
]

export default function LearningPlanner() {
  const roles = useAsync<{ roles: RoleOverview[] }>(() => get('/roles'), [], { clearOnError: true })
  const targets = useAsync<CareerTarget[]>(() => get('/career-targets'), [])
  const plans = useAsync<Plan[]>(() => get('/learning-plans'), [])
  const profile = useAsync<UserSkill[]>(() => get('/profile/skills'), [])
  const [selectedRole, setSelectedRole] = useState('')
  const [activePlanId, setActivePlanId] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [generatingRoadmap, setGeneratingRoadmap] = useState(false)
  const [planTitle, setPlanTitle] = useState('')
  const [planDate, setPlanDate] = useState('')
  const [showCreate, setShowCreate] = useState(false)
  const [showRecommendations, setShowRecommendations] = useState(false)
  const [activeStage, setActiveStage] = useState<StatusKey>('in_progress')
  // Optimistic status overrides keyed by PlanItem.id for instant handover updates with rollback
  const [optimistic, setOptimistic] = useState<Record<number, StatusKey>>({})

  const roleOptions = roles.data?.roles ?? []

  // Initialize selectedRole once from existing target or first available career role.
  useEffect(() => {
    if (selectedRole) return
    if (targets.data?.length) {
      setSelectedRole(targets.data[0].role_name)
    } else if (roleOptions.length) {
      setSelectedRole(roleOptions[0].role_name)
    }
  }, [targets.data, roleOptions, selectedRole])

  // Auto-open the creation drawer when a student has no saved plans yet.
  useEffect(() => {
    if (plans.data && plans.data.length === 0) {
      setShowCreate(true)
    }
  }, [plans.data])

  const selectedTarget = useMemo(
    () => (selectedRole ? targets.data?.find((t) => t.role_name === selectedRole) ?? null : null),
    [targets.data, selectedRole],
  )
  const targetId = selectedTarget?.id ?? null

  useEffect(() => {
    if (activePlanId === null && plans.data?.length) setActivePlanId(plans.data[0].id)
  }, [plans.data, activePlanId])

  const priorities = useAsync<{
    role_name: string
    coverage_score: number
    high: GapItem[]
    medium: GapItem[]
    low: GapItem[]
    methodology: string
  } | null>(
    () => (targetId ? get(`/career-targets/${targetId}/priorities`) : Promise.resolve(null)),
    [targetId],
  )

  const ensureTargetForRole = async (roleName: string): Promise<CareerTarget> => {
    const existing = targets.data?.find((item) => item.role_name === roleName)
    if (existing) return existing
    const created = await post<CareerTarget>('/career-targets', { role_name: roleName })
    targets.reload()
    return created
  }

  const activePlan = useMemo(
    () => plans.data?.find((plan) => plan.id === activePlanId) ?? null,
    [plans.data, activePlanId],
  )

  const itemsWithStatus = useMemo(() => {
    if (!activePlan) return []
    return [...activePlan.items]
      .sort((a, b) => (a.roadmap_order ?? 0) - (b.roadmap_order ?? 0))
      .map((item) => ({
        ...item,
        status: optimistic[item.id] ?? (item.status as StatusKey),
      }))
  }, [activePlan, optimistic])

  const grouped = useMemo(() => {
    return {
      todo: itemsWithStatus.filter((i) => i.status === 'todo'),
      in_progress: itemsWithStatus.filter((i) => i.status === 'in_progress'),
      completed: itemsWithStatus.filter((i) => i.status === 'completed'),
    }
  }, [itemsWithStatus])

  const completedCount = grouped.completed.length
  const totalCount = itemsWithStatus.length
  const liveProgress = totalCount > 0 ? (completedCount / totalCount) * 100 : 0

  const generateRoadmap = async () => {
    if (!selectedRole) {
      setError('Please select a target role first.')
      return
    }
    setBusy(true)
    setGeneratingRoadmap(true)
    setError(null)
    setNotice(null)
    try {
      const target = await ensureTargetForRole(selectedRole)
      const plan = await post<Plan>('/learning-plans/generate-roadmap', {
        target_id: target.id,
        title: planTitle.trim() || undefined,
      })
      setPlanTitle('')
      setOptimistic({})
      plans.reload()
      setActivePlanId(plan.id)
      setShowCreate(false)
      setNotice(`Generated roadmap “${plan.title}” with ${plan.items.length} skills.`)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
      setGeneratingRoadmap(false)
    }
  }

  const createPlan = async () => {
    if (!selectedRole) {
      setError('Please select a target role first.')
      return
    }
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const target = await ensureTargetForRole(selectedRole)
      const plan = await post<Plan>('/learning-plans', {
        title: planTitle.trim() || `${target.role_name} learning plan`,
        target_id: target.id,
        role_name: target.role_name,
        target_date: planDate || null,
      })
      setPlanTitle('')
      setPlanDate('')
      plans.reload()
      setActivePlanId(plan.id)
      setShowCreate(false)
      setNotice(`Created empty plan “${plan.title}”.`)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const analyzeSelectedRole = async () => {
    if (!selectedRole) return
    setBusy(true)
    setError(null)
    try {
      await ensureTargetForRole(selectedRole)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const addSkill = async (item: GapItem) => {
    setError(null)
    setNotice(null)
    try {
      let planId = activePlanId
      if (!planId) {
        if (!selectedRole) {
          setError('Please select a target role first.')
          return
        }
        const target = await ensureTargetForRole(selectedRole)
        const plan = await post<Plan>('/learning-plans', {
          title: planTitle.trim() || `${target.role_name} learning plan`,
          target_id: target.id,
          role_name: target.role_name,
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
      setNotice(`Added ${item.skill_name} to To do.`)
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const moveItem = async (item: PlanItem, nextStatus: StatusKey) => {
    if (!activePlan) return
    setError(null)
    setNotice(null)
    setOptimistic((prev) => ({ ...prev, [item.id]: nextStatus }))
    try {
      await patch<Plan>(`/learning-plans/${activePlan.id}/items/${item.id}`, { status: nextStatus })
      await plans.reload()
      setOptimistic((prev) => {
        const copy = { ...prev }
        delete copy[item.id]
        return copy
      })
    } catch (err) {
      // Roll back optimistic move and name the affected skill
      setOptimistic((prev) => {
        const copy = { ...prev }
        delete copy[item.id]
        return copy
      })
      setError(`Could not move ${item.skill_name}: ${(err as Error).message}`)
    }
  }

  const removeItem = async (item: PlanItem) => {
    if (!activePlan) return
    setError(null)
    setNotice(null)
    try {
      await del<Plan>(`/learning-plans/${activePlan.id}/items/${item.id}`)
      plans.reload()
      setNotice(`Removed ${item.skill_name} from “${activePlan.title}”.`)
    } catch (err) {
      setError(`Could not remove ${item.skill_name}: ${(err as Error).message}`)
    }
  }

  const ownedNames = useMemo(
    () => new Set(profile.data?.map((skill) => skill.skill_name) ?? []),
    [profile.data],
  )
  const inPlanNames = useMemo(
    () => new Set(itemsWithStatus.map((item) => item.skill_name)),
    [itemsWithStatus],
  )
  const recommendedCount =
    (priorities.data?.high.length ?? 0) +
    (priorities.data?.medium.length ?? 0) +
    (priorities.data?.low.length ?? 0)

  const loadError = error || roles.error || targets.error || plans.error
  const retryFailed = () => {
    setError(null)
    if (roles.error) roles.reload()
    if (targets.error) targets.reload()
    if (plans.error) plans.reload()
  }

  return (
    <div className="animate-in space-y-6">
      <ErrorNote
        error={loadError}
        onRetry={roles.error || targets.error || plans.error ? retryFailed : undefined}
      />
      {notice && (
        <div
          role="status"
          className="rounded-lg border border-status-pos-border bg-status-pos-soft px-3.5 py-2.5 text-[13px] text-status-pos-ink"
        >
          {notice}
        </div>
      )}

      <>
          <section className="ts-handover" aria-label="Learning roadmap handover">
            <div className="title">
              <h1 className="ts-title text-[26px] leading-[1.15] text-ink sm:text-[28px]">
                {activePlan ? activePlan.title : 'Learning roadmap'}
              </h1>
              <p className="mt-1 text-sm text-ink-muted">
                {activePlan?.role_name
                  ? `Target role: ${activePlan.role_name}. Move each skill across stages as you study.`
                  : 'Create a roadmap from your ranked skill gaps and move items forward as you learn.'}
              </p>
            </div>

            <div className="tools">
              {plans.data && plans.data.length > 0 && (
                <select
                  className="input h-9 w-auto max-w-[210px] text-[13px]"
                  value={activePlanId ?? ''}
                  onChange={(event) => {
                    setOptimistic({})
                    setActivePlanId(Number(event.target.value))
                  }}
                  aria-label="Choose active learning plan"
                >
                  {plans.data.map((plan) => (
                    <option key={plan.id} value={plan.id}>
                      {plan.title}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                className="btn-secondary btn-sm h-9 px-3 text-[13px]"
                onClick={() => setShowRecommendations((open) => !open)}
              >
                <ListPlus size={14} /> Add gaps ({recommendedCount})
              </button>
              <button
                type="button"
                className="ts-button ts-button-sm h-9 px-3 text-[13px]"
                onClick={() => setShowCreate((open) => !open)}
              >
                {showCreate ? 'Close' : 'New roadmap'}
              </button>
            </div>

            {/* Named work grid-area holds inline drawer, mobile tabs, loader, and 3-stage handover */}
            <div className="work !block space-y-4">
            {/* Inline creation drawer */}
            {showCreate && (
              <div className="sheet space-y-3 border-accent/40 bg-surface p-4 sm:p-5">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <label className="block">
                    <span className="label">Target role</span>
                    <select
                      className="input h-10 w-full"
                      value={roles.loading && !roles.data ? '' : selectedRole}
                      disabled={roles.loading && !roles.data}
                      onChange={(event) => {
                        setError(null)
                        setSelectedRole(event.target.value)
                      }}
                      aria-label="Target role"
                    >
                      {roles.loading && !roles.data ? (
                        <option value="">Loading roles…</option>
                      ) : roles.error ? (
                        <option value="">Could not load roles</option>
                      ) : roleOptions.length === 0 ? (
                        <option value="">No career roles available</option>
                      ) : (
                        <>
                          <option value="">Select a target role…</option>
                          {roleOptions.map((role) => (
                            <option key={role.role_name} value={role.role_name}>
                              {role.role_name} ({role.listing_count} listings)
                            </option>
                          ))}
                        </>
                      )}
                    </select>
                  </label>
                  <label className="block">
                    <span className="label">Plan title (optional)</span>
                    <input
                      className="input h-10 w-full"
                      placeholder="e.g. Q1 Full Stack roadmap"
                      value={planTitle}
                      onChange={(event) => setPlanTitle(event.target.value)}
                    />
                  </label>
                  <label className="block">
                    <span className="label">Target date</span>
                    <input
                      type="date"
                      className="input h-10 w-full"
                      value={planDate}
                      onChange={(event) => setPlanDate(event.target.value)}
                    />
                  </label>
                </div>
                {roles.error && (
                  <p className="text-xs text-status-neg-ink">
                    Unable to load career roles.{' '}
                    <button type="button" onClick={roles.reload} className="font-semibold underline">
                      Retry
                    </button>
                  </p>
                )}
                {!roles.loading && !roles.error && roleOptions.length === 0 && (
                  <p className="text-xs text-ink-muted">
                    No roles with stored listings were found yet. Import listings in Data sources first.
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    className="ts-button"
                    onClick={generateRoadmap}
                    disabled={busy || !selectedRole || (roles.loading && !roles.data)}
                  >
                    {busy ? 'Building…' : 'Build roadmap from gaps'}
                  </button>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={createPlan}
                    disabled={busy || !selectedRole || (roles.loading && !roles.data)}
                  >
                    Create empty plan
                  </button>
                  <p className="text-xs text-ink-muted">
                    Building adds ranked skills with study estimates and practice projects.
                  </p>
                </div>
              </div>
            )}

            {/* Mobile stage switcher with counts */}
            {!generatingRoadmap && activePlan && (
            <div className="flex flex-wrap gap-1.5 lg:hidden" role="tablist" aria-label="Roadmap stages">
              {COLUMNS.map((col) => (
                <button
                  key={col.key}
                  type="button"
                  role="tab"
                  aria-selected={activeStage === col.key}
                  onClick={() => setActiveStage(col.key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium tabular-nums transition-colors ${
                    activeStage === col.key
                      ? 'bg-ink text-white'
                      : 'border border-line bg-surface text-ink-secondary'
                  }`}
                >
                  {col.label} ({grouped[col.key].length})
                </button>
              ))}
            </div>
            )}

            {/* 3-stage handover columns */}
            {generatingRoadmap ? (
              <div className="sheet">
                <AiLoader
                  label="Generating"
                  size="lg"
                  description={`Building your ordered learning roadmap for ${
                    selectedRole || 'your target role'
                  } with study estimates and practice projects…`}
                  stages={['Ordering prerequisites', 'Estimating study hours', 'Attaching projects']}
                />
              </div>
            ) : !activePlan ? (
              <div className="sheet">
                <EmptyState
                  title="No roadmap created yet"
                  description="Choose “New roadmap” above and build one directly from your ranked skill gaps, or create an empty plan and pick individual skills."
                  action={
                    <button type="button" className="ts-button" onClick={() => setShowCreate(true)}>
                      Build roadmap
                    </button>
                  }
                />
              </div>
            ) : (
              <div className="flex flex-col gap-4 lg:flex-row lg:items-stretch">
                {COLUMNS.map((col) => {
                  const list = grouped[col.key]
                  const isCurrent = activeStage === col.key
                  const Icon =
                    col.key === 'completed' ? CheckCircle2 : col.key === 'in_progress' ? PlayCircle : Circle

                  return (
                    <section
                      key={col.key}
                      data-current={isCurrent ? 'true' : undefined}
                      className={`sheet flex min-w-0 flex-col p-4 transition-all duration-200 ${
                        isCurrent
                          ? 'border-accent bg-surface lg:flex-[1.55]'
                          : 'hidden bg-surface/75 lg:flex lg:flex-1'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveStage(col.key)}
                        className="flex w-full items-center justify-between gap-2 border-b border-line-subtle pb-3 text-left"
                      >
                        <span className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-ink">
                          <Icon
                            size={15}
                            className={
                              col.key === 'completed'
                                ? 'text-status-pos'
                                : col.key === 'in_progress'
                                  ? 'text-accent'
                                  : 'text-ink-faint'
                            }
                          />
                          {col.label}
                        </span>
                        <span className="text-xs font-semibold text-ink-muted tabular-nums">{list.length}</span>
                      </button>

                      {list.length === 0 ? (
                        <p className="py-8 text-center text-[13px] leading-relaxed text-ink-muted">
                          {col.emptyText}
                        </p>
                      ) : (
                        <ol className="mt-2 divide-y divide-line-subtle">
                          {list.map((item) => (
                            <li key={item.id} className="py-3.5 first:pt-2 last:pb-1">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p
                                    className={`text-[14px] font-semibold leading-snug ${
                                      col.key === 'completed' ? 'text-ink-muted line-through' : 'text-ink'
                                    }`}
                                  >
                                    {item.skill_name}
                                  </p>
                                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                    <Badge tone={PRIORITY_TONE[item.priority]}>{item.priority}</Badge>
                                    {item.stage && (
                                      <Badge tone="slate">{STAGE_LABEL[item.stage] ?? item.stage}</Badge>
                                    )}
                                    {item.estimated_hours ? (
                                      <span className="text-xs text-ink-muted tabular-nums">
                                        {item.estimated_hours}h
                                      </span>
                                    ) : null}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => removeItem(item)}
                                  className="rounded-md p-1 text-ink-faint transition hover:bg-status-neg-soft hover:text-status-neg-ink"
                                  aria-label={`Remove ${item.skill_name}`}
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>

                              {(isCurrent || col.key !== 'completed') && (
                                <div className="mt-2 space-y-1 text-xs leading-relaxed text-ink-muted">
                                  {item.prerequisites && item.prerequisites.length > 0 && (
                                    <p>First: {item.prerequisites.join(', ')}</p>
                                  )}
                                  {item.project && isCurrent && <p>Project: {item.project}</p>}
                                  {item.resources && item.resources.length > 0 && isCurrent && (
                                    <div className="flex flex-wrap gap-x-3 gap-y-1 pt-0.5">
                                      {item.resources.map((resource) => (
                                        <a
                                          key={resource.url}
                                          href={resource.url}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="font-medium text-accent underline underline-offset-2"
                                        >
                                          {resource.title}
                                        </a>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* Local handover actions with explicit destinations */}
                              <div className="mt-3 flex flex-wrap items-center gap-2">
                                {col.key === 'todo' && (
                                  <button
                                    type="button"
                                    className="btn-ghost btn-sm"
                                    onClick={() => moveItem(item, 'in_progress')}
                                  >
                                    Start studying
                                  </button>
                                )}
                                {col.key === 'in_progress' && (
                                  <>
                                    <button
                                      type="button"
                                      className="ts-button ts-button-sm"
                                      onClick={() => moveItem(item, 'completed')}
                                    >
                                      Mark done
                                    </button>
                                    <button
                                      type="button"
                                      className="btn-quiet btn-sm"
                                      onClick={() => moveItem(item, 'todo')}
                                    >
                                      Move to To do
                                    </button>
                                  </>
                                )}
                                {col.key === 'completed' && (
                                  <button
                                    type="button"
                                    className="btn-quiet btn-sm"
                                    onClick={() => moveItem(item, 'in_progress')}
                                  >
                                    Reopen
                                  </button>
                                )}
                              </div>
                            </li>
                          ))}
                        </ol>
                      )}
                    </section>
                  )
                })}
              </div>
            )}
            </div>

            <div className="scope w-full items-center text-xs text-ink-muted">
              {activePlan && (
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                  <div className="flex items-center gap-2.5">
                    <span className="font-semibold text-ink tabular-nums">
                      {completedCount} of {totalCount} done ({liveProgress.toFixed(0)}%)
                    </span>
                    <div className="w-32">
                      <ProgressBar value={liveProgress} tone="emerald" />
                    </div>
                  </div>
                  {activePlan.target_date && (
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <CalendarDays size={13} /> Target {activePlan.target_date}
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="actions">
              <Link to="/plans" className="btn-ghost btn-sm">
                Manage saved plans
              </Link>
            </div>
          </section>

          {/* Toggleable gap recommendations panel */}
          {showRecommendations && (
            <section className="sheet overflow-hidden" aria-label="Recommended skills to add">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
                <div>
                  <h2 className="text-[14.5px] font-semibold text-ink">Recommended skills from gap analysis</h2>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {priorities.data
                      ? `Match score ${priorities.data.coverage_score.toFixed(0)}% for ${priorities.data.role_name}.`
                      : 'Select a target role to see ranked recommendations.'}
                  </p>
                </div>
                <select
                  className="input h-9 w-full text-xs sm:w-auto"
                  value={roles.loading && !roles.data ? '' : selectedRole}
                  disabled={roles.loading && !roles.data}
                  onChange={(event) => setSelectedRole(event.target.value)}
                  aria-label="Target role for recommendations"
                >
                  {roles.loading && !roles.data ? (
                    <option value="">Loading roles…</option>
                  ) : roles.error ? (
                    <option value="">Could not load roles</option>
                  ) : roleOptions.length === 0 ? (
                    <option value="">No roles available</option>
                  ) : (
                    <>
                      <option value="">Select a target role…</option>
                      {roleOptions.map((role) => (
                        <option key={role.role_name} value={role.role_name}>
                          {role.role_name} ({role.listing_count})
                        </option>
                      ))}
                    </>
                  )}
                </select>
              </div>

              {!targetId && selectedRole ? (
                <div className="px-5 py-8 text-center">
                  <p className="text-sm text-ink-muted">
                    Run gap analysis for <strong className="text-ink">{selectedRole}</strong> to view ranked recommendations.
                  </p>
                  <button
                    type="button"
                    className="ts-button ts-button-sm mt-3"
                    disabled={busy}
                    onClick={analyzeSelectedRole}
                  >
                    {busy ? 'Loading…' : `Load gaps for ${selectedRole}`}
                  </button>
                </div>
              ) : priorities.loading && !priorities.data ? (
                <Spinner label="Ranking skills" />
              ) : (
                <div className="divide-y divide-line-subtle">
                  {(['high', 'medium', 'low'] as const).map((level) => {
                    const list = priorities.data?.[level] ?? []
                    if (list.length === 0) return null
                    return (
                      <div key={level}>
                        <div className="flex items-center justify-between bg-canvas px-5 py-2 text-xs font-medium text-ink-muted">
                          <span>
                            {level === 'high' ? 'High priority' : level === 'medium' ? 'Medium priority' : 'Optional'}
                          </span>
                          <span className="tabular-nums">{list.length} skills</span>
                        </div>
                        <ul className="divide-y divide-line-subtle">
                          {list.map((item) => {
                            const alreadyAdded = inPlanNames.has(item.skill_name)
                            return (
                              <li key={item.skill_id} className="flex items-start justify-between gap-4 px-5 py-3">
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-[14px] font-semibold text-ink">{item.skill_name}</span>
                                    {item.gap_level === 'insufficient' && <Badge tone="amber">Strengthen</Badge>}
                                    {ownedNames.has(item.skill_name) && <Badge tone="teal">In profile</Badge>}
                                  </div>
                                  <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
                                    Asked for in {item.requirement_frequency.toFixed(1)}% of listings · {item.explanation}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  disabled={alreadyAdded}
                                  onClick={() => addSkill(item)}
                                  className="btn-ghost btn-sm shrink-0"
                                >
                                  {alreadyAdded ? 'In roadmap' : 'Add to To do'}
                                </button>
                              </li>
                            )
                          })}
                        </ul>
                      </div>
                    )
                  })}
                </div>
              )}

              <div className="border-t border-line-subtle bg-canvas/60 px-5 py-3">
                <Note>{priorities.data?.methodology ?? 'Select a career goal to inspect the ranking method.'}</Note>
              </div>
            </section>
          )}
      </>
    </div>
  )
}
