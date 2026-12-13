import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  ArrowUpDown,
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  MapPin,
  Search,
  Upload,
  X,
} from 'lucide-react'
import { get, query } from '../lib/api'
import type { Job, JobDetail } from '../lib/types'
import { useAsync } from '../lib/useAsync'
import { useAuth } from '../lib/auth'
import { Badge, EmptyState, ErrorNote, Note, PageHeader, Spinner } from '../components/ui'
import { Modal } from '../components/Modal'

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
    <div className="animate-in">
      <PageHeader
        title="Explore Jobs"
        description="Read real job listings and the skills each one asks for. Skills are pulled from the job text."
        actions={
          user?.role !== 'student' ? (
            <button className="btn-ghost" onClick={() => setImportOpen(true)}>
              <Upload size={15} /> Import CSV
            </button>
          ) : undefined
        }
      />

      {/* search + simple filters */}
      <div className="card mb-4 p-4">
        <div className="relative">
          <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-navy-300" />
          <input
            className="input h-11 pl-10 text-sm"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(1)
              setSearchParams(event.target.value ? { search: event.target.value } : {})
            }}
            placeholder="Search by job title, company or skill"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <select
            className="input h-9 w-auto min-w-[150px] text-xs capitalize"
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
            className="input h-9 w-auto min-w-[150px] text-xs"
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
            className="btn-ghost btn-sm"
            onClick={() => setShowMore((open) => !open)}
            aria-expanded={showMore}
          >
            More filters
            {activeFilterCount > 0 && <span className="text-teal-300">({activeFilterCount})</span>}
            <ChevronDown size={13} className={showMore ? 'rotate-180 transition-transform' : 'transition-transform'} />
          </button>

          {(role || location || experience || search) && (
            <button
              className="text-xs font-medium text-navy-500 hover:text-white hover:underline"
              onClick={() => {
                setRole('')
                setLocation('')
                setExperience('')
                setSearch('')
                setSearchParams({})
                setPage(1)
              }}
            >
              Clear all
            </button>
          )}

          <span className="ml-auto text-xs text-navy-400">
            {data ? `${data.total.toLocaleString()} listings` : 'Loading…'}
          </span>
        </div>

        {showMore && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-navy-100 pt-3">
            <select
              className="input h-9 w-auto min-w-[150px] text-xs capitalize"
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
              className="btn-ghost btn-sm"
              onClick={() => setSort(sort === 'latest' ? 'oldest' : 'latest')}
            >
              <ArrowUpDown size={13} /> {sort === 'latest' ? 'Newest first' : 'Oldest first'}
            </button>
          </div>
        )}
      </div>

      <ErrorNote error={error} onRetry={reload} />

      {loading && !data ? (
        <Spinner label="Loading jobs" />
      ) : data && data.items.length === 0 ? (
        <div className="card">
          <EmptyState title="No jobs match these filters" description="Try another role, location or search word." />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {data?.items.map((job) => (
              <button
                key={job.id}
                onClick={() => setSelected(job.id)}
                className="card w-full p-4 text-left transition-colors hover:border-teal-200 hover:bg-teal-50/20"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">{job.title}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-navy-500">
                      <span className="inline-flex items-center gap-1">
                        <Building2 size={12} /> {job.company ?? 'Company not stated'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin size={12} /> {job.location ?? 'Location not stated'}
                      </span>
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    {job.is_sample ? <Badge tone="amber">sample</Badge> : <Badge tone="blue">real</Badge>}
                    {job.experience_level && <Badge>{job.experience_level}</Badge>}
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-1">
                  {job.skills.slice(0, 6).map((skill) => (
                    <span key={skill} className="chip">{skill}</span>
                  ))}
                  {job.skills.length === 0 && <span className="text-[11px] text-navy-400">No skills found in this listing.</span>}
                  {job.skills.length > 6 && <span className="chip">+{job.skills.length - 6} more</span>}
                </div>

                <div className="mt-3 flex items-center justify-between text-[11px] text-navy-400">
                  <span>{job.posted_at ? `Posted ${job.posted_at}` : 'Date not stated'}</span>
                  <span className="font-semibold text-teal-300">View details →</span>
                </div>
              </button>
            ))}
          </div>

          {data && data.total > 0 && (
            <div className="mt-4 flex items-center justify-between text-xs text-navy-500">
              <span>Page {data.page} of {totalPages}</span>
              <div className="flex gap-1">
                <button className="btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>
                  <ChevronLeft size={14} /> Previous
                </button>
                <button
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

      {/* job detail */}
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
              <span>{detail.data.posted_at ?? 'Date not stated'}</span>
            </span>
          ) : undefined
        }
        headerExtra={
          detail.data ? (
            <div className="mt-2 flex flex-wrap gap-1">
              {detail.data.is_sample && <Badge tone="amber">sample listing</Badge>}
              {detail.data.experience_level && <Badge>{detail.data.experience_level}</Badge>}
              {detail.data.employment_type && <Badge tone="blue">{detail.data.employment_type}</Badge>}
            </div>
          ) : undefined
        }
        footer={
          detail.data?.source_url ? (
            <a
              href={detail.data.source_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-300 hover:underline"
            >
              <ExternalLink size={13} /> View the original job post
            </a>
          ) : undefined
        }
        size="lg"
      >
        {detail.loading && !detail.data ? (
          <Spinner label="Loading job" />
        ) : detail.data ? (
          <>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-navy-400">
              Skills this job asks for ({detail.data.extracted.length})
            </p>
            <div className="flex flex-wrap gap-1.5">
              {detail.data.extracted.map((item) => (
                <span
                  key={item.skill_id}
                  className="inline-flex items-center gap-1 rounded-md border border-teal-100 bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-800"
                  title={`Found as “${item.original_phrase}” · ${(item.confidence * 100).toFixed(0)}% confidence`}
                >
                  {item.skill_name}
                </span>
              ))}
              {detail.data.extracted.length === 0 && (
                <p className="text-xs text-navy-400">No skills were found in this listing.</p>
              )}
            </div>

            <p className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wide text-navy-400">Job description</p>
            <p className="whitespace-pre-line text-sm leading-relaxed text-navy-200">{detail.data.description}</p>

            <p className="mt-4 text-[11px] text-navy-400">
              Source: {detail.data.source_name ?? 'SkillCurrent sample dataset'}
              {detail.data.is_sample ? ' (synthetic sample)' : ''}
            </p>
          </>
        ) : (
          <EmptyState title="Could not load this job" description={detail.error ?? undefined} />
        )}
      </Modal>

      {/* import dialog (admin) */}
      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1426]/40 px-4" onClick={() => setImportOpen(false)}>
          <div className="w-full max-w-lg animate-in rounded-xl bg-[#111D32] p-5 shadow-raised" onClick={(event) => event.stopPropagation()}>
            <div className="mb-3 flex items-start justify-between">
              <div>
                <h2 className="text-sm font-semibold text-white">Import job listings from CSV</h2>
                <p className="mt-1 text-xs text-navy-500">
                  Required columns: <code>title</code> and <code>description</code>. Optional: company,
                  location, posted_at, experience_level, employment_type, source_url.
                </p>
              </div>
              <button className="rounded-md p-1 text-navy-400 hover:bg-[#111D32]/5" onClick={() => setImportOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={upload} className="space-y-3">
              <label className="block">
                <span className="label">Source name</span>
                <input className="input" name="source_name" defaultValue="CSV Upload (user provided)" required />
              </label>
              <label className="block">
                <span className="label">CSV file</span>
                <input className="input" type="file" name="file" accept=".csv" required />
              </label>
              {importMessage && <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">{importMessage}</p>}
              {importError && <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">{importError}</p>}
              <Note>
                Only import data that you are allowed to use: your own exports, licensed datasets or a
                permitted public API.
              </Note>
              <div className="flex justify-end gap-2">
                <button type="button" className="btn-ghost" onClick={() => setImportOpen(false)}>Close</button>
                <button className="btn-primary" disabled={busy}>{busy ? 'Importing…' : 'Import and find skills'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
