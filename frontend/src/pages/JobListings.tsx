import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  ArrowUpDown,
  Building2,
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
import { Badge, Card, CardHeader, EmptyState, ErrorNote, Note, PageHeader, Spinner } from '../components/ui'

type Filters = { roles: string[]; locations: string[]; experience_levels: string[] }

export default function JobListings() {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const [search, setSearch] = useState(searchParams.get('search') ?? '')
  const [role, setRole] = useState('')
  const [location, setLocation] = useState('')
  const [experience, setExperience] = useState('')
  const [sort, setSort] = useState('latest')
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
          `Extracted ${body.skills_extracted} skill mentions with ${body.extraction_engine}.`,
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
        title="Job listings explorer"
        description="Search the stored listings, open a full description and inspect the skills that the NLP pipeline extracted from it."
        actions={
          user?.role !== 'student' ? (
            <button className="btn-ghost" onClick={() => setImportOpen(true)}>
              <Upload size={15} /> Import CSV
            </button>
          ) : undefined
        }
      />

      <Card className="mb-4">
        <div className="flex flex-wrap items-end gap-3 px-4 py-3">
          <label className="min-w-[220px] flex-[2]">
            <span className="label">Search</span>
            <div className="relative">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-navy-300" />
              <input
                className="input pl-9"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value)
                  setPage(1)
                  setSearchParams(event.target.value ? { search: event.target.value } : {})
                }}
                placeholder="Title, company or description text"
              />
            </div>
          </label>
          <label className="min-w-[150px] flex-1">
            <span className="label">Role</span>
            <select className="input" value={role} onChange={(event) => { setRole(event.target.value); setPage(1) }}>
              <option value="">All roles</option>
              {filters.data?.roles.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="min-w-[150px] flex-1">
            <span className="label">Location</span>
            <select className="input" value={location} onChange={(event) => { setLocation(event.target.value); setPage(1) }}>
              <option value="">All locations</option>
              {filters.data?.locations.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="min-w-[130px] flex-1">
            <span className="label">Experience</span>
            <select className="input" value={experience} onChange={(event) => { setExperience(event.target.value); setPage(1) }}>
              <option value="">All levels</option>
              {filters.data?.experience_levels.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </label>
          <button
            className="btn-ghost"
            onClick={() => setSort(sort === 'latest' ? 'oldest' : 'latest')}
            title="Change sort order"
          >
            <ArrowUpDown size={15} /> {sort === 'latest' ? 'Latest first' : 'Oldest first'}
          </button>
        </div>
      </Card>

      <ErrorNote error={error} onRetry={reload} />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        <div className="xl:col-span-3">
          <Card>
            <CardHeader
              title={`${data?.total ?? 0} listings`}
              subtitle="Skills shown are extracted canonical names, not raw text"
            />
            {loading && !data ? (
              <Spinner label="Loading listings" />
            ) : data && data.items.length === 0 ? (
              <EmptyState title="No listings match these filters" description="Try another role, location or search term." />
            ) : (
              <div className="divide-y divide-navy-50">
                {data?.items.map((job) => (
                  <button
                    key={job.id}
                    onClick={() => setSelected(job.id)}
                    className={`w-full px-4 py-3 text-left transition-colors hover:bg-navy-50/60 ${
                      selected === job.id ? 'bg-teal-50/40' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-navy-900">{job.title}</p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-navy-500">
                          <span className="inline-flex items-center gap-1">
                            <Building2 size={12} /> {job.company ?? 'Unknown company'}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin size={12} /> {job.location ?? 'Not stated'}
                          </span>
                          <span>{job.posted_at ?? 'No date'}</span>
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        {job.is_sample ? <Badge tone="amber">sample</Badge> : <Badge tone="blue">real</Badge>}
                        {job.experience_level && <Badge>{job.experience_level}</Badge>}
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {job.skills.slice(0, 6).map((skill) => (
                        <span key={skill} className="chip">{skill}</span>
                      ))}
                      {job.skills.length > 6 && <span className="chip">+{job.skills.length - 6}</span>}
                    </div>
                  </button>
                ))}
              </div>
            )}
            {data && data.total > 0 && (
              <div className="flex items-center justify-between border-t border-navy-100 px-4 py-2.5 text-xs text-navy-500">
                <span>
                  Page {data.page} of {totalPages}
                </span>
                <div className="flex gap-1">
                  <button className="btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>
                    <ChevronLeft size={14} /> Prev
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
          </Card>
        </div>

        <div className="xl:col-span-2">
          <Card className="sticky top-20">
            {!selected ? (
              <EmptyState title="Select a listing" description="Open any listing to read the description and see the extracted skills with confidence scores." />
            ) : detail.loading && !detail.data ? (
              <Spinner label="Loading listing" />
            ) : detail.data ? (
              <>
                <div className="flex items-start justify-between gap-3 border-b border-navy-100 px-4 py-3">
                  <div>
                    <h2 className="text-sm font-semibold text-navy-900">{detail.data.title}</h2>
                    <p className="mt-0.5 text-xs text-navy-500">
                      {detail.data.company} · {detail.data.location} · {detail.data.posted_at}
                    </p>
                    <p className="mt-1 text-[11px] text-navy-400">
                      Source: {detail.data.source_name} · {detail.data.employment_type ?? 'Type not stated'}
                    </p>
                  </div>
                  <button className="rounded-md p-1 text-navy-400 hover:bg-navy-50" onClick={() => setSelected(null)} aria-label="Close">
                    <X size={16} />
                  </button>
                </div>
                <div className="max-h-[52vh] overflow-y-auto px-4 py-3">
                  <p className="whitespace-pre-line text-xs leading-relaxed text-navy-600">{detail.data.description}</p>
                </div>
                <div className="border-t border-navy-100 px-4 py-3">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-navy-400">
                    Extracted skills ({detail.data.extracted.length})
                  </p>
                  <div className="space-y-1.5">
                    {detail.data.extracted.map((item) => (
                      <div key={item.skill_id} className="flex items-center justify-between gap-2 rounded-md bg-navy-50/70 px-2.5 py-1.5">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-navy-800">{item.skill_name}</p>
                          <p className="truncate text-[10px] text-navy-400">
                            “{item.original_phrase}” · {item.method.replace('_', ' ')}
                          </p>
                        </div>
                        <span className="shrink-0 text-[11px] font-semibold text-teal-700">
                          {(item.confidence * 100).toFixed(0)}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
                {detail.data.source_url && (
                  <a
                    href={detail.data.source_url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1.5 border-t border-navy-100 px-4 py-2.5 text-xs font-medium text-teal-700 hover:underline"
                  >
                    <ExternalLink size={13} /> View original source
                  </a>
                )}
              </>
            ) : (
              <EmptyState title="Could not load this listing" description={detail.error ?? undefined} />
            )}
          </Card>
        </div>
      </div>

      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/40 px-4" onClick={() => setImportOpen(false)}>
          <div className="w-full max-w-lg animate-in rounded-xl bg-white p-5 shadow-raised" onClick={(event) => event.stopPropagation()}>
            <div className="mb-3 flex items-start justify-between">
              <div>
                <h2 className="text-sm font-semibold text-navy-900">Import job listings from CSV</h2>
                <p className="mt-1 text-xs text-navy-500">
                  Required columns: <code>title</code> and <code>description</code>. Optional: company, location,
                  posted_at, experience_level, employment_type, source_url.
                </p>
              </div>
              <button className="rounded-md p-1 text-navy-400 hover:bg-navy-50" onClick={() => setImportOpen(false)}>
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
              {importMessage && <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">{importMessage}</p>}
              {importError && <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{importError}</p>}
              <Note>
                Only import data that you are allowed to use: your own exports, licensed datasets or a permitted
                public API. The platform does not scrape job boards.
              </Note>
              <div className="flex justify-end gap-2">
                <button type="button" className="btn-ghost" onClick={() => setImportOpen(false)}>Close</button>
                <button className="btn-primary" disabled={busy}>{busy ? 'Importing…' : 'Import and extract skills'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
