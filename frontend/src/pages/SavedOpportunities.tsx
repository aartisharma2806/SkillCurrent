import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Bookmark,
  BriefcaseBusiness,
  Building2,
  CalendarClock,
  ExternalLink,
  Laptop,
  MapPin,
  Trash2,
} from 'lucide-react'
import { del, get, patch } from '../lib/api'
import type { ApplicationStatus, Internship, SavedJobItem } from '../lib/types'
import { useAsync } from '../lib/useAsync'
import { Badge, Card, EmptyState, ErrorNote, PageHeader, Spinner } from '../components/ui'

const STATUS_OPTIONS: { value: ApplicationStatus; label: string; tone: 'slate' | 'blue' | 'teal' | 'green' | 'amber' | 'red' }[] = [
  { value: 'saved', label: 'Saved', tone: 'slate' },
  { value: 'planning', label: 'Planning to apply', tone: 'blue' },
  { value: 'applied', label: 'Applied', tone: 'teal' },
  { value: 'interviewing', label: 'Interviewing', tone: 'amber' },
  { value: 'accepted', label: 'Accepted', tone: 'green' },
  { value: 'rejected', label: 'Rejected', tone: 'red' },
]

export default function SavedOpportunities() {
  const [tab, setTab] = useState<'internships' | 'jobs'>('internships')
  const [statusFilter, setStatusFilter] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [editingNotes, setEditingNotes] = useState<Record<string, string>>({})

  const internships = useAsync<{ total: number; items: Internship[] }>(() => get('/internships/saved'), [])
  const jobs = useAsync<{ total: number; items: SavedJobItem[] }>(() => get('/saved-jobs'), [])

  const activeInternItems = useMemo(() => {
    const items = internships.data?.items ?? []
    return statusFilter ? items.filter((i) => i.saved_status === statusFilter) : items
  }, [internships.data, statusFilter])

  const activeJobItems = useMemo(() => {
    const items = jobs.data?.items ?? []
    return statusFilter ? items.filter((i) => i.saved_status === statusFilter) : items
  }, [jobs.data, statusFilter])

  const counts = useMemo(() => {
    const base: Record<string, number> = {}
    const list = tab === 'internships' ? internships.data?.items ?? [] : jobs.data?.items ?? []
    list.forEach((item) => {
      const k = item.saved_status ?? 'saved'
      base[k] = (base[k] ?? 0) + 1
    })
    return base
  }, [tab, internships.data, jobs.data])

  const updateIntern = async (id: number, changes: { status?: ApplicationStatus; notes?: string }) => {
    setBusyKey(`i-${id}`)
    setError(null)
    try {
      await patch(`/internships/${id}/tracking`, changes)
      internships.reload()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusyKey(null)
    }
  }

  const removeIntern = async (id: number) => {
    setBusyKey(`i-${id}`)
    setError(null)
    try {
      await del(`/internships/${id}/save`)
      internships.reload()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusyKey(null)
    }
  }

  const updateJob = async (id: number, changes: { status?: ApplicationStatus; notes?: string }) => {
    setBusyKey(`j-${id}`)
    setError(null)
    try {
      await patch(`/jobs/${id}/tracking`, changes)
      jobs.reload()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusyKey(null)
    }
  }

  const removeJob = async (id: number) => {
    setBusyKey(`j-${id}`)
    setError(null)
    try {
      await del(`/jobs/${id}/save`)
      jobs.reload()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusyKey(null)
    }
  }

  return (
    <div className="animate-in space-y-5">
      <PageHeader
        title="Saved tracker"
        description="Track bookmarked internships and job listings privately inside your account — statuses, deadlines, and notes never leak to other users."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to="/internships" className="btn-secondary">
              <Laptop size={14} aria-hidden="true" /> Browse internships
            </Link>
            <Link to="/jobs" className="btn-secondary">
              <BriefcaseBusiness size={14} aria-hidden="true" /> Explore jobs
            </Link>
          </div>
        }
      />

      <ErrorNote error={error || internships.error || jobs.error} />

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Saved category" className="inline-flex rounded-xl border border-line bg-subtle/60 p-1">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'internships'}
            onClick={() => setTab('internships')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition-colors tabular-nums ${
              tab === 'internships'
                ? 'border border-line-strong bg-surface text-ink shadow-sm'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Laptop size={14} aria-hidden="true" /> Internships ({internships.data?.total ?? 0})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'jobs'}
            onClick={() => setTab('jobs')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition-colors tabular-nums ${
              tab === 'jobs'
                ? 'border border-line-strong bg-surface text-ink shadow-sm'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <BriefcaseBusiness size={14} aria-hidden="true" /> Jobs ({jobs.data?.total ?? 0})
          </button>
        </div>

        {/* Status pipeline filter */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setStatusFilter('')}
            className={`rounded-full border px-2.5 py-1 text-xs font-medium ${
              statusFilter === ''
                ? 'border-accent-border bg-accent-soft text-accent'
                : 'border-line bg-surface/60 text-ink-muted hover:text-ink'
            }`}
          >
            All
          </button>
          {STATUS_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setStatusFilter(statusFilter === opt.value ? '' : opt.value)}
              className={`rounded-full border px-2.5 py-1 text-xs font-medium tabular-nums ${
                statusFilter === opt.value
                  ? 'border-accent-border bg-accent-soft text-accent'
                  : 'border-line bg-surface/60 text-ink-muted hover:text-ink'
              }`}
            >
              {opt.label} ({counts[opt.value] ?? 0})
            </button>
          ))}
        </div>
      </div>

      {tab === 'internships' ? (
        internships.loading && !internships.data ? (
          <Spinner label="Loading saved internships" />
        ) : activeInternItems.length === 0 ? (
          <Card>
            <EmptyState
              icon={<Bookmark size={20} aria-hidden="true" />}
              title={statusFilter ? 'No saved internships in this status' : 'No saved internships yet'}
              description="Bookmark internships from the Internships page to track deadlines, notes, and application stages here."
              action={
                <Link to="/internships" className="ts-button">
                  Browse internships
                </Link>
              }
            />
          </Card>
        ) : (
          <div className="space-y-3">
            {activeInternItems.map((item) => {
              const key = `i-${item.id}`
              const noteVal = editingNotes[key] ?? item.saved_notes ?? ''
              const stMeta = STATUS_OPTIONS.find((o) => o.value === item.saved_status)
              return (
                <Card key={item.id} className="p-4 sm:p-5">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[15px] font-semibold text-ink">{item.title}</p>
                        {stMeta && <Badge tone={stMeta.tone}>{stMeta.label}</Badge>}
                        {item.status === 'expired' && <Badge tone="red">Expired</Badge>}
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
                        <span className="inline-flex items-center gap-1">
                          <Building2 size={12} aria-hidden="true" /> {item.company ?? 'Employer unlisted'}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin size={12} aria-hidden="true" /> {item.location ?? 'Location unlisted'}
                        </span>
                        {item.deadline && (
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <CalendarClock size={12} aria-hidden="true" /> Deadline {item.deadline}
                          </span>
                        )}
                      </p>
                      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                        <input
                          className="input h-9 flex-1 text-[13px]"
                          value={noteVal}
                          onChange={(e) => setEditingNotes((prev) => ({ ...prev, [key]: e.target.value }))}
                          placeholder="Add notes (referral, interview date, follow-up…)"
                        />
                        <button
                          type="button"
                          className="btn-secondary h-9 shrink-0 px-3 text-xs"
                          disabled={busyKey === key}
                          onClick={() => void updateIntern(item.id, { notes: noteVal })}
                        >
                          Save note
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                      <select
                        className="input h-9 w-auto min-w-[150px] text-[13px]"
                        value={item.saved_status ?? 'saved'}
                        disabled={busyKey === key}
                        onChange={(e) =>
                          void updateIntern(item.id, { status: e.target.value as ApplicationStatus })
                        }
                        aria-label={`Application status for ${item.title}`}
                      >
                        {STATUS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                      <a
                        href={item.application_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-ghost h-9 px-3 text-xs"
                      >
                        Apply <ExternalLink size={12} aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        onClick={() => void removeIntern(item.id)}
                        disabled={busyKey === key}
                        aria-label={`Remove ${item.title}`}
                        className="grid h-9 w-9 place-items-center rounded-lg border border-line text-ink-muted transition hover:border-status-neg-border hover:bg-status-neg-soft hover:text-status-neg-ink"
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </Card>
              )
            })}
          </div>
        )
      ) : jobs.loading && !jobs.data ? (
        <Spinner label="Loading saved jobs" />
      ) : activeJobItems.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Bookmark size={20} aria-hidden="true" />}
            title={statusFilter ? 'No saved jobs in this status' : 'No saved jobs yet'}
            description="Bookmark job listings from Explore jobs to track them alongside your internships."
            action={
              <Link to="/jobs" className="ts-button">
                Explore jobs
              </Link>
            }
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {activeJobItems.map((item) => {
            const key = `j-${item.id}`
            const noteVal = editingNotes[key] ?? item.saved_notes ?? ''
            const stMeta = STATUS_OPTIONS.find((o) => o.value === item.saved_status)
            return (
              <Card key={item.id} className="p-4 sm:p-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[15px] font-semibold text-ink">{item.title}</p>
                      {stMeta && <Badge tone={stMeta.tone}>{stMeta.label}</Badge>}
                      <Badge tone={item.is_sample ? 'amber' : 'blue'}>
                        {item.is_sample ? 'Sample' : 'Imported'}
                      </Badge>
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
                      <span className="inline-flex items-center gap-1">
                        <Building2 size={12} aria-hidden="true" /> {item.company ?? 'Company not stated'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin size={12} aria-hidden="true" /> {item.location ?? 'Location not stated'}
                      </span>
                    </p>
                    <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                      <input
                        className="input h-9 flex-1 text-[13px]"
                        value={noteVal}
                        onChange={(e) => setEditingNotes((prev) => ({ ...prev, [key]: e.target.value }))}
                        placeholder="Add notes…"
                      />
                      <button
                        type="button"
                        className="btn-secondary h-9 shrink-0 px-3 text-xs"
                        disabled={busyKey === key}
                        onClick={() => void updateJob(item.id, { notes: noteVal })}
                      >
                        Save note
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                    <select
                      className="input h-9 w-auto min-w-[150px] text-[13px]"
                      value={item.saved_status}
                      disabled={busyKey === key}
                      onChange={(e) =>
                        void updateJob(item.id, { status: e.target.value as ApplicationStatus })
                      }
                      aria-label={`Application status for ${item.title}`}
                    >
                      {STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                    {item.source_url && (
                      <a
                        href={item.source_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-ghost h-9 px-3 text-xs"
                      >
                        Listing <ExternalLink size={12} aria-hidden="true" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => void removeJob(item.id)}
                      disabled={busyKey === key}
                      aria-label={`Remove ${item.title}`}
                      className="grid h-9 w-9 place-items-center rounded-lg border border-line text-ink-muted transition hover:border-status-neg-border hover:bg-status-neg-soft hover:text-status-neg-ink"
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
