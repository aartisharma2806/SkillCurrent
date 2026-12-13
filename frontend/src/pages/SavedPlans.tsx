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

const PRIORITY_TONE: Record<string, 'red' | 'amber' | 'slate'> = { high: 'red', medium: 'amber', low: 'slate' }
const STATUS_TONE: Record<string, 'slate' | 'blue' | 'green' | 'amber'> = {
  todo: 'slate',
  in_progress: 'blue',
  completed: 'green',
  active: 'amber',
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
      setError((err as Error).message)
    }
  }

  const removeItem = async (plan: Plan, item: PlanItem) => {
    setError(null)
    try {
      await del<Plan>(`/learning-plans/${plan.id}/items/${item.id}`)
      plans.reload()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const updatePlan = async (plan: Plan, changes: Record<string, unknown>) => {
    setError(null)
    try {
      await patch<Plan>(`/learning-plans/${plan.id}`, changes)
      plans.reload()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const removePlan = async (plan: Plan) => {
    setError(null)
    try {
      await del(`/learning-plans/${plan.id}`)
      plans.reload()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  return (
    <div className="animate-in">
      <PageHeader
        title="Saved learning plans"
        description="Every plan is stored in the database with its items, priorities, statuses and target dates."
        actions={
          <Link to="/planner" className="btn-accent">
            Open planner
          </Link>
        }
      />

      <ErrorNote error={error} />

      {plans.loading && !plans.data ? (
        <Spinner label="Loading plans" />
      ) : !plans.data?.length ? (
        <Card>
          <EmptyState
            title="No learning plans yet"
            description="Create a plan in the Learning Planner. You can keep one plan per target role."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {plans.data.map((plan) => (
            <Card key={plan.id}>
              <CardHeader
                title={plan.title}
                subtitle={`${plan.role_name ?? 'General'} · ${plan.items.length} ${plan.items.length === 1 ? 'skill' : 'skills'} · created ${new Date(plan.created_at).toLocaleDateString()}`}
                action={
                  <div className="flex items-center gap-1">
                    <select
                      className="input h-8 w-auto text-xs"
                      value={plan.status}
                      onChange={(event) => updatePlan(plan, { status: event.target.value })}
                    >
                      <option value="active">active</option>
                      <option value="completed">completed</option>
                      <option value="archived">archived</option>
                    </select>
                    <button
                      onClick={() => removePlan(plan)}
                      className="rounded-md p-1.5 text-navy-300 hover:bg-rose-50 hover:text-rose-600"
                      aria-label="Delete plan"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                }
              />
              <div className="flex items-center gap-3 border-b border-navy-100 px-4 py-2.5">
                <div className="flex-1">
                  <ProgressBar value={plan.progress_pct} tone="emerald" />
                </div>
                <span className="text-xs font-semibold text-navy-800">{plan.progress_pct.toFixed(0)}%</span>
                <Badge tone={STATUS_TONE[plan.status]}>{plan.status}</Badge>
              </div>
              <div className="flex flex-wrap items-center gap-2 px-4 py-2 text-[11px] text-navy-500">
                <CalendarDays size={12} />
                <input
                  type="date"
                  className="input h-7 w-auto py-0 text-[11px]"
                  value={plan.target_date ?? ''}
                  onChange={(event) => updatePlan(plan, { target_date: event.target.value || null })}
                />
                {plan.items.filter((item) => item.status === 'completed').length} of {plan.items.length} completed
              </div>
              <div className="max-h-80 divide-y divide-navy-50 overflow-y-auto">
                {plan.items.map((item) => (
                  <div key={item.id} className="flex items-center gap-2 px-4 py-2">
                    <button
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
                      className="text-navy-400 hover:text-teal-600"
                      title="Cycle status"
                    >
                      {item.status === 'completed' ? (
                        <CheckCircle2 size={16} className="text-emerald-500" />
                      ) : item.status === 'in_progress' ? (
                        <PlayCircle size={16} className="text-sky-500" />
                      ) : (
                        <Circle size={16} />
                      )}
                    </button>
                                        <div className="min-w-0 flex-1">
                      <p className={`truncate text-xs ${item.status === 'completed' ? 'text-navy-400 line-through' : 'font-medium text-navy-800'}`}>
                        {item.skill_name}
                      </p>
                      <p className="text-[10px] text-navy-400">
                        {item.category}
                        {item.stage ? ` · ${item.stage}` : ''}
                        {item.estimated_hours ? ` · ${item.estimated_hours}h` : ''}
                      </p>
                    </div>
                    <select
                      className="input h-7 w-[92px] py-0 text-[11px]"
                      value={item.priority}
                      onChange={(event) => updateItem(plan, item, { priority: event.target.value })}
                    >
                      <option value="high">high</option>
                      <option value="medium">medium</option>
                      <option value="low">low</option>
                    </select>
                    <Badge tone={PRIORITY_TONE[item.priority]}>{item.priority}</Badge>
                    <button
                      onClick={() => removeItem(plan, item)}
                      className="rounded p-1 text-navy-300 hover:text-rose-600"
                      aria-label="Remove item"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
                {plan.items.length === 0 && (
                  <p className="px-4 py-6 text-center text-xs text-navy-400">This plan is empty.</p>
                )}
              </div>
              {plan.status !== 'archived' && (
                <button
                  className="flex w-full items-center justify-center gap-1.5 border-t border-navy-100 py-2 text-[11px] font-medium text-navy-500 hover:bg-navy-50"
                  onClick={() => updatePlan(plan, { status: 'archived' })}
                >
                  <Archive size={12} /> Archive plan
                </button>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
