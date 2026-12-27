import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowUpRight,
  ArrowUpDown,
  Bookmark,
  BookmarkCheck,
  BriefcaseBusiness,
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Laptop,
  MapPin,
  Search,
  Upload,
} from 'lucide-react'
import { del, get, post, query } from '../lib/api'
import type { Job, JobDetail, SavedJobItem } from '../lib/types'
import { useAsync } from '../lib/useAsync'
import { useAuth } from '../lib/auth'
import { Badge, EmptyState, ErrorNote, Note, PageHeader, Spinner } from '../components/ui'
import { Modal } from '../components/Modal'
import { AnimatedCard } from '../components/AnimatedCard'

type Filters = { roles: string[]; locations: string[]; experience_levels: string[] }

export default function JobListings() {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const [search, setSearch] = useState(searchParams.get('search') ?? '')
  const [role, setRole] = useState('')
  const [location, setLocation] = useState('')
  const [experience, setExperience] = useState('')
  const [sort, setSort] = useState('latest')
  const [showMore, setShowMore] = useState(false)
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<number | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [importMessage, setImportMessage] = useState<string | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const value = searchParams.get('search')
    if (value !== null && value !== search) {
      setSearch(value)
      setPage(1)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  const filters = useAsync<Filters>(() => get('/jobs/filters'), [])
  const savedJobs = useAsync<{ total: number; items: SavedJobItem[] }>(() => get('/saved-jobs'), [])
  const savedIds = useMemo(
    () => new Set((savedJobs.data?.items ?? []).map((s) => s.id)),
    [savedJobs.data],
  )
  const [savingJobId, setSavingJobId] = useState<number | null>(null)
  const toggleSaveJob = async (jobId: number, e: React.MouseEvent) => {
    e.stopPropagation()
    setSavingJobId(jobId)
    try {
      if (savedIds.has(jobId)) {
        await del(`/jobs/${jobId}/save`)
      } else {
        await post(`/jobs/${jobId}/save`, { status: 'saved' })
      }
      savedJobs.reload()
    } catch {
      // Keep UI state consistent; reload will resync.
    } finally {
      setSavingJobId(null)
    }
  }
  const params = query({ search, role, location, experience_level: experience, page, page_size: 12, sort })
  const { data, loading, error, reload } = useAsync<{ total: number; items: Job[]; page: number; page_size: number }>(
    () => get(`/jobs${params}`),
    [search, role, location, experience, page, sort],
  )

  const detail = useAsync<JobDetail | null>(
    () => (selected ? get(`/jobs/${selected}`) : Promise.resolve(null)),
    [selected],
  )

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1
  const hasFilters = Boolean(role || location || experience || search)
  const activeFilterCount = useMemo(
    () => [role, location, experience].filter(Boolean).length,
    [role, location, experience],
  )

  const upload = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setImportError(null)
    setImportMessage(null)
    try {
      const response = await fetch('/api/jobs/import', {
        method: 'POST',
        body: form,
        headers: { Authorization: `Bearer ${localStorage.getItem('skillcurrent.token') ?? ''}` },
      })
      const body = await response.json()
      if (!response.ok) throw new Error(typeof body.detail === 'string' ? body.detail : 'Import failed')
      setImportMessage(
        `Imported ${body.imported} listings, skipped ${body.skipped_duplicates} duplicates, rejected ${body.rejected}. ` +
          `Extracted ${body.skills_extracted} skill mentions with ${body.engine ?? body.extraction_engine}.`,
      )
      reload()
      filters.reload()
    } catch (err) {
      setImportError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="animate-in space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Opportunity type"
          className="inline-flex rounded-xl border border-line bg-subtle/60 p-1"
        >
          <span
            role="tab"
            aria-selected="true"
            className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3.5 py-1.5 text-[13px] font-semibold text-ink shadow-sm"
          >
            <BriefcaseBusiness size={14} className="text-accent" aria-hidden="true" /> Jobs
          </span>
          <Link
            to="/internships"
            className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[13px] font-medium text-ink-muted transition-colors hover:text-ink"
          >
            <Laptop size={14} aria-hidden="true" /> Internships
          </Link>
          <Link
            to="/saved"
            className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[13px] font-medium text-ink-muted transition-colors hover:text-ink"
          >
            <Bookmark size={14} aria-hidden="true" /> Saved tracker
          </Link>
        </div>
      </div>

      <PageHeader
        title="Explore jobs"
        description="Inspect stored job listings and the exact skills extracted from each description."
        actions={
          user?.role !== 'student' ? (
            <button type="button" className="btn-secondary" onClick={() => setImportOpen(true)}>
              <Upload size={15} /> Import CSV
            </button>
          ) : undefined
        }
      />

      {/* Shared filter bar */}
      <div className="sheet mb-5 p-4">
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
          <input
            className="input h-10 pl-9"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(1)
              setSearchParams(event.target.value ? { search: event.target.value } : {})
            }}
            placeholder="Search by job title, company, or skill"
            aria-label="Filter job listings"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <select
            className="input h-9 w-auto min-w-[155px] text-[13px]"
            value={role}
            onChange={(event) => {
              setRole(event.target.value)
              setPage(1)
            }}
            aria-label="Filter by role"
          >
            <option value="">All roles</option>
            {filters.data?.roles.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
          <select
            className="input h-9 w-auto min-w-[155px] text-[13px]"
            value={location}
            onChange={(event) => {
              setLocation(event.target.value)
              setPage(1)
            }}
            aria-label="Filter by location"
          >
            <option value="">All locations</option>
            {filters.data?.locations.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>

          <button
            type="button"
            className="btn-ghost btn-sm h-9 px-3 text-[13px]"
            onClick={() => setShowMore((open) => !open)}
            aria-expanded={showMore}
          >
            More filters
            {activeFilterCount > 0 && <span className="font-semibold text-accent">({activeFilterCount})</span>}
            <ChevronDown size={13} className={showMore ? 'rotate-180 transition-transform' : 'transition-transform'} />
          </button>

          {hasFilters && (
            <button
              type="button"
              className="btn-quiet btn-sm text-[13px]"
              onClick={() => {
                setRole('')
                setLocation('')
                setExperience('')
                setSearch('')
                setSearchParams({})
                setPage(1)
              }}
            >
              Clear filters
            </button>
          )}

          <span className="ml-auto text-xs text-ink-muted tabular-nums">
            {data ? `${data.total.toLocaleString()} listings` : 'Loading…'}
          </span>
        </div>

        {showMore && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line-subtle pt-3">
            <select
              className="input h-9 w-auto min-w-[170px] text-[13px] capitalize"
              value={experience}
              onChange={(event) => {
                setExperience(event.target.value)
                setPage(1)
              }}
              aria-label="Filter by experience level"
            >
              <option value="">All experience levels</option>
              {filters.data?.experience_levels.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
            <button
              type="button"
              className="btn-ghost btn-sm h-9 px-3 text-[13px]"
              onClick={() => setSort(sort === 'latest' ? 'oldest' : 'latest')}
            >
              <ArrowUpDown size={13} /> {sort === 'latest' ? 'Newest first' : 'Oldest first'}
            </button>
          </div>
        )}
      </div>

      <ErrorNote error={error} onRetry={reload} />

      {loading && !data ? (
        <Spinner label="Loading listings" />
      ) : data && data.items.length === 0 ? (
        <div className="sheet">
          <EmptyState title="No jobs match these filters" description="Try another role, location, or search term." />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            {data?.items.map((job, idx) => (
              <AnimatedCard
                key={`${page}-${sort}-${job.id}`}
                index={idx}
                onClick={() => setSelected(job.id)}
                ariaLabel={`Inspect ${job.title} at ${job.company ?? 'company not stated'}`}
                className="h-full"
              >
                <div className="flex-1 pb-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-1 text-[15px] font-semibold leading-snug text-ink transition-colors group-hover:text-accent">
                        {job.title}
                      </p>
                      <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
                        <span className="inline-flex items-center gap-1">
                          <Building2 size={12} aria-hidden="true" /> {job.company ?? 'Company not stated'}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin size={12} aria-hidden="true" /> {job.location ?? 'Location not stated'}
                        </span>
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Badge tone={job.is_sample ? 'amber' : 'blue'}>
                        {job.is_sample ? 'Sample' : 'Imported'}
                      </Badge>
                      {job.experience_level && <Badge>{job.experience_level}</Badge>}
                      <button
                        type="button"
                        disabled={savingJobId === job.id}
                        onClick={(e) => void toggleSaveJob(job.id, e)}
                        aria-label={savedIds.has(job.id) ? 'Remove saved job' : 'Save job'}
                        title={savedIds.has(job.id) ? 'Saved — click to remove' : 'Save job'}
                        className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg border transition-colors ${
                          savedIds.has(job.id)
                            ? 'border-accent-border bg-accent-soft text-accent'
                            : 'border-line bg-subtle/60 text-ink-muted hover:border-line-strong hover:text-ink'
                        }`}
                      >
                        {savedIds.has(job.id) ? (
                          <BookmarkCheck size={14} aria-hidden="true" />
                        ) : (
                          <Bookmark size={14} aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="mt-3.5 flex flex-wrap gap-1.5">
                    {job.skills.slice(0, 6).map((skill) => (
                      <span
                        key={skill}
                        className="chip transition-colors group-hover:border-accent-border/70 group-hover:bg-accent-soft/60 group-hover:text-ink"
                      >
                        {skill}
                      </span>
                    ))}
                    {job.skills.length === 0 && (
                      <span className="text-xs text-ink-muted">No skills extracted from this text.</span>
                    )}
                    {job.skills.length > 6 && (
                      <span className="chip tabular-nums">+{job.skills.length - 6} more</span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-line-subtle pt-3 text-xs text-ink-muted">
                  <span className="tabular-nums">
                    {job.posted_at ? `Posted ${job.posted_at}` : 'Date not stated'}
                    {' · '}
                    {job.skills.length} {job.skills.length === 1 ? 'skill' : 'skills'}
                  </span>
                  <span className="inline-flex items-center gap-0.5 font-semibold text-accent">
                    Inspect
                    <ArrowUpRight
                      size={13}
                      aria-hidden="true"
                      className="transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                    />
                  </span>
                </div>
              </AnimatedCard>
            ))}
          </div>

          {data && data.total > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted tabular-nums">
              <span>Page {data.page} of {totalPages}</span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  disabled={page <= 1}
                  onClick={() => setPage((value) => value - 1)}
                >
                  <ChevronLeft size={14} /> Previous
                </button>
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((value) => value + 1)}
                >
                  Next <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Job detail modal */}
      <Modal
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={detail.data?.title ?? 'Job details'}
        subtitle={
          detail.data ? (
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1">
                <Building2 size={12} /> {detail.data.company ?? 'Company not stated'}
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin size={12} /> {detail.data.location ?? 'Location not stated'}
              </span>
              <span className="tabular-nums">{detail.data.posted_at ?? 'Date not stated'}</span>
            </span>
          ) : undefined
        }
        headerExtra={
          detail.data ? (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <Badge tone={detail.data.is_sample ? 'amber' : 'blue'}>
                {detail.data.is_sample ? 'Synthetic sample' : 'Imported'}
              </Badge>
              {detail.data.experience_level && <Badge>{detail.data.experience_level}</Badge>}
              {detail.data.employment_type && <Badge>{detail.data.employment_type}</Badge>}
            </div>
          ) : undefined
        }
        footer={
          detail.data?.source_url ? (
            <a
              href={detail.data.source_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline underline-offset-2"
            >
              <ExternalLink size={13} /> Open original listing
            </a>
          ) : undefined
        }
        size="lg"
      >
        {detail.loading && !detail.data ? (
          <Spinner label="Loading listing" />
        ) : detail.data ? (
          <>
            <p className="mb-2 text-xs font-semibold text-ink">
              Extracted skills ({detail.data.extracted.length})
            </p>
            <div className="flex flex-wrap gap-1.5">
              {detail.data.extracted.map((item) => (
                <span
                  key={item.skill_id}
                  className="inline-flex items-center gap-1.5 rounded-md border border-accent-border bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent tabular-nums"
                  title={`Matched “${item.original_phrase}” via ${item.method}`}
                >
                  <span>{item.skill_name}</span>
                  <span className="text-[11px] opacity-75">{(item.confidence * 100).toFixed(0)}%</span>
                </span>
              ))}
              {detail.data.extracted.length === 0 && (
                <p className="text-xs text-ink-muted">No taxonomy skills were found in this description.</p>
              )}
            </div>

            <p className="mb-2 mt-6 text-xs font-semibold text-ink">Job description</p>
            <p className="whitespace-pre-line text-sm leading-relaxed text-ink-secondary">
              {detail.data.description}
            </p>

            <p className="mt-5 border-t border-line-subtle pt-3 text-xs text-ink-muted">
              Source: {detail.data.source_name ?? 'SkillCurrent sample dataset'}
              {detail.data.is_sample ? ' (labelled synthetic sample)' : ''}
            </p>
          </>
        ) : (
          <EmptyState title="Could not load this job" description={detail.error ?? undefined} />
        )}
      </Modal>

      {/* Accessible CSV import modal (admin/analyst) */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import job listings from CSV"
        subtitle="Required columns: title and description. Optional: company, location, posted_at, experience_level, employment_type, source_url."
      >
        <form onSubmit={upload} className="space-y-4">
          <label className="block">
            <span className="label">Source name</span>
            <input className="input" name="source_name" defaultValue="CSV Upload (user provided)" required />
          </label>
          <label className="block">
            <span className="label">CSV file</span>
            <input className="input py-1.5" type="file" name="file" accept=".csv" required />
          </label>
          {importMessage && (
            <p className="rounded-lg border border-status-pos-border bg-status-pos-soft px-3 py-2 text-[13px] text-status-pos-ink">
              {importMessage}
            </p>
          )}
          {importError && (
            <p className="rounded-lg border border-status-neg-border bg-status-neg-soft px-3 py-2 text-[13px] text-status-neg-ink">
              {importError}
            </p>
          )}
          <Note>
            Only import data you are permitted to use: your own exports, licensed datasets, or permitted APIs.
          </Note>
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" className="btn-ghost" onClick={() => setImportOpen(false)}>Close</button>
            <button className="ts-button" disabled={busy}>
              {busy ? 'Importing…' : 'Import and extract skills'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
