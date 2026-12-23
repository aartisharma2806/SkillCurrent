import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Archive, CalendarDays, CheckCircle2, Circle, PlayCircle, Trash2 } from 'lucide-react'
import { del, get, patch } from '../lib/api'
import type { Plan, PlanItem } from '../lib/types'
import { useAsync } from '../lib/useAsync'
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
const STATUS_TONE: Record<string, 'slate' | 'blue' | 'green' | 'amber' | 'teal'> = {
  todo: 'slate',
  in_progress: 'blue',
  completed: 'green',
  active: 'teal',
  archived: 'slate',
}

export default function SavedPlans() {
  const plans = useAsync<Plan[]>(() => get('/learning-plans'), [])
  const [error, setError] = useState<string | null>(null)

  const updateItem = async (plan: Plan, item: PlanItem, changes: Record<string, unknown>) => {
    setError(null)
    try {
      await patch<Plan>(`/learning-plans/${plan.id}/items/${item.id}`, changes)
      plans.reload()
    } catch (err) {
      setError(`Could not update ${item.skill_name}: ${(err as Error).message}`)
    }
  }

  const removeItem = async (plan: Plan, item: PlanItem) => {
    setError(null)
    try {
      await del<Plan>(`/learning-plans/${plan.id}/items/${item.id}`)
      plans.reload()
    } catch (err) {
      setError(`Could not remove ${item.skill_name}: ${(err as Error).message}`)
    }
  }

  const updatePlan = async (plan: Plan, changes: Record<string, unknown>) => {
    setError(null)
    try {
      await patch<Plan>(`/learning-plans/${plan.id}`, changes)
      plans.reload()
    } catch (err) {
      setError(`Could not update “${plan.title}”: ${(err as Error).message}`)
    }
  }

  const removePlan = async (plan: Plan) => {
    setError(null)
    try {
      await del(`/learning-plans/${plan.id}`)
      plans.reload()
    } catch (err) {
      setError(`Could not delete “${plan.title}”: ${(err as Error).message}`)
    }
  }

  return (
    <div className="animate-in">
      <PageHeader
        title="Saved plans"
        description="All learning plans with their item states, priorities, and target dates."
        actions={
          <Link to="/planner" className="ts-button">
            Open roadmap
          </Link>
        }
      />

      <ErrorNote error={error} />

      {plans.loading && !plans.data ? (
        <Spinner label="Loading saved plans" />
      ) : !plans.data?.length ? (
        <Card>
          <EmptyState
            title="No learning plans saved"
            description="Create a roadmap from your ranked gaps in the Learning roadmap view. You can maintain one plan per target role."
            action={
              <Link to="/planner" className="ts-button">
                Open roadmap
              </Link>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {plans.data.map((plan) => (
            <Card key={plan.id} className="overflow-hidden">
              <CardHeader
                title={plan.title}
                subtitle={`${plan.role_name ?? 'General'} · ${plan.items.length} ${plan.items.length === 1 ? 'skill' : 'skills'} · created ${new Date(plan.created_at).toLocaleDateString()}`}
                action={
                  <div className="flex items-center gap-1.5">
                    <select
                      className="input h-8 w-auto py-0 text-xs capitalize"
                      value={plan.status}
                      onChange={(event) => updatePlan(plan, { status: event.target.value })}
                      aria-label={`Status for ${plan.title}`}
                    >
                      <option value="active">Active</option>
                      <option value="completed">Completed</option>
                      <option value="archived">Archived</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => removePlan(plan)}
                      className="rounded-md p-1.5 text-ink-faint transition hover:bg-status-neg-soft hover:text-status-neg-ink"
                      aria-label={`Delete ${plan.title}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                }
              />
              <div className="flex items-center gap-3 border-b border-line-subtle px-5 py-3">
                <div className="flex-1">
                  <ProgressBar value={plan.progress_pct} tone="emerald" />
                </div>
                <span className="text-xs font-semibold text-ink tabular-nums">
                  {plan.progress_pct.toFixed(0)}%
                </span>
                <Badge tone={STATUS_TONE[plan.status] ?? 'slate'}>{plan.status}</Badge>
              </div>
              <div className="flex flex-wrap items-center gap-2 border-b border-line-subtle bg-canvas/50 px-5 py-2.5 text-xs text-ink-muted tabular-nums">
                <CalendarDays size={13} />
                <input
                  type="date"
                  className="input h-7 w-auto py-0 text-xs"
                  value={plan.target_date ?? ''}
                  onChange={(event) => updatePlan(plan, { target_date: event.target.value || null })}
                  aria-label={`Target date for ${plan.title}`}
                />
                <span>
                  {plan.items.filter((item) => item.status === 'completed').length} of {plan.items.length} done
                </span>
              </div>
              <div className="max-h-80 divide-y divide-line-subtle overflow-y-auto">
                {plan.items.map((item) => (
                  <div key={item.id} className="flex items-center gap-2.5 px-5 py-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateItem(plan, item, {
                          status:
                            item.status === 'completed'
                              ? 'todo'
                              : item.status === 'todo'
                                ? 'in_progress'
                                : 'completed',
                        })
                      }
                      className="shrink-0 text-ink-faint transition hover:text-accent"
                      title="Cycle status: to do → in progress → completed"
                      aria-label={`Change status for ${item.skill_name}`}
                    >
                      {item.status === 'completed' ? (
                        <CheckCircle2 size={16} className="text-status-pos" />
                      ) : item.status === 'in_progress' ? (
                        <PlayCircle size={16} className="text-accent" />
                      ) : (
                        <Circle size={16} />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`truncate text-[13.5px] ${
                          item.status === 'completed'
                            ? 'text-ink-muted line-through'
                            : 'font-medium text-ink'
                        }`}
                      >
                        {item.skill_name}
                      </p>
                      <p className="text-xs text-ink-muted tabular-nums">
                        {item.category}
                        {item.stage ? ` · ${item.stage}` : ''}
                        {item.estimated_hours ? ` · ${item.estimated_hours}h` : ''}
                      </p>
                    </div>
                    <select
                      className="input h-7 w-[88px] py-0 text-xs capitalize"
                      value={item.priority}
                      onChange={(event) => updateItem(plan, item, { priority: event.target.value })}
                      aria-label={`Priority for ${item.skill_name}`}
                    >
                      <option value="high">high</option>
                      <option value="medium">medium</option>
                      <option value="low">low</option>
                    </select>
                    <Badge tone={PRIORITY_TONE[item.priority]}>{item.priority}</Badge>
                    <button
                      type="button"
                      onClick={() => removeItem(plan, item)}
                      className="rounded p-1 text-ink-faint transition hover:bg-status-neg-soft hover:text-status-neg-ink"
                      aria-label={`Remove ${item.skill_name}`}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
                {plan.items.length === 0 && (
                  <p className="px-5 py-8 text-center text-xs text-ink-muted">This plan has no skills yet.</p>
                )}
              </div>
              {plan.status !== 'archived' && (
                <button
                  type="button"
                  className="flex w-full items-center justify-center gap-1.5 border-t border-line-subtle py-2.5 text-xs font-medium text-ink-muted transition-colors hover:bg-canvas hover:text-ink"
                  onClick={() => updatePlan(plan, { status: 'archived' })}
                >
                  <Archive size={13} /> Archive plan
                </button>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
