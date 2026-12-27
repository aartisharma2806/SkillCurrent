import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowUpDown,
  Bookmark,
  BookmarkCheck,
  BriefcaseBusiness,
  Building2,
  CalendarClock,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  GraduationCap,
  Laptop,
  MapPin,
  RefreshCw,
  Search,
  Sparkles,
  Wallet,
} from 'lucide-react'
import { del, get, patch, post, query } from '../lib/api'
import type { ApplicationStatus, Internship, InternshipDetail, InternshipFilters } from '../lib/types'
import { useAsync } from '../lib/useAsync'
import { useAuth } from '../lib/auth'
import { Badge, EmptyState, ErrorNote, Note, PageHeader, Spinner } from '../components/ui'
import { Modal } from '../components/Modal'
import { AnimatedCard } from '../components/AnimatedCard'

const STATUS_OPTIONS: { value: ApplicationStatus; label: string }[] = [
  { value: 'saved', label: 'Saved' },
  { value: 'planning', label: 'Planning to apply' },
  { value: 'applied', label: 'Applied' },
  { value: 'interviewing', label: 'Interviewing' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'rejected', label: 'Rejected' },
]

function CompanyLogo({ name, logo }: { name: string | null; logo: string | null }) {
  const [broken, setBroken] = useState(false)
  const initials = (name ?? 'CO')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0] ?? '')
    .join('')
    .toUpperCase()
  if (logo && !broken) {
    return (
      <img
        src={logo}
        alt=""
        loading="lazy"
        onError={() => setBroken(true)}
        className="h-9 w-9 shrink-0 rounded-lg border border-line bg-white object-contain p-1"
      />
    )
  }
  return (
    <span
      aria-hidden="true"
      className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line bg-subtle text-[11px] font-bold text-ink"
    >
      {initials || 'IN'}
    </span>
  )
}

function daysUntil(iso: string | null): number | null {
  if (!iso) return null
  const target = new Date(`${iso}T00:00:00`)
  const now = new Date()
  now.setHours(0, 0, 0, 0)
  return Math.round((target.getTime() - now.getTime()) / 86_400_000)
}

function workModeLabel(mode: string): string {
  if (mode === 'remote') return 'Remote'
  if (mode === 'hybrid') return 'Hybrid'
  if (mode === 'on-site') return 'On-site'
  return 'Mode unlisted'
}

export default function Internships() {
  const { user } = useAuth()
  const isAdmin = user?.role === 'admin' || user?.role === 'analyst'
  const [searchParams, setSearchParams] = useSearchParams()

  const [search, setSearch] = useState(searchParams.get('search') ?? '')
  const [category, setCategory] = useState('')
  const [workMode, setWorkMode] = useState('')
  const [location, setLocation] = useState('')
  const [paid, setPaid] = useState('')
  const [skill, setSkill] = useState('')
  const [eligibility, setEligibility] = useState('')
  const [duration, setDuration] = useState('')
  const [deadlineBefore, setDeadlineBefore] = useState('')
  const [stipendMin, setStipendMin] = useState('')
  const [sort, setSort] = useState('latest')
  const [showMore, setShowMore] = useState(false)
  const [page, setPage] = useState(1)

  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [notesDraft, setNotesDraft] = useState('')
  const [actionError, setActionError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [savingId, setSavingId] = useState<number | null>(null)

  const filters = useAsync<InternshipFilters>(() => get('/internships/filters'), [])
  const qs = query({
    search,
    category,
    work_mode: workMode,
    location,
    paid,
    skill,
    eligibility,
    duration,
    deadline_before: deadlineBefore,
    stipend_min: stipendMin ? Number(stipendMin) : undefined,
    sort,
    page,
    page_size: 12,
  })
  const { data, loading, error, reload } = useAsync<{
    total: number
    items: Internship[]
    page: number
    page_size: number
  }>(() => get(`/internships${qs}`), [qs])

  const detail = useAsync<InternshipDetail | null>(
    () => (selectedId ? get(`/internships/${selectedId}`) : Promise.resolve(null)),
    [selectedId],
  )

  const activeFilterCount = useMemo(
    () =>
      [category, workMode, location, paid, skill, eligibility, duration, deadlineBefore, stipendMin].filter(
        Boolean,
      ).length,
    [category, workMode, location, paid, skill, eligibility, duration, deadlineBefore, stipendMin],
  )
  const hasFilters = Boolean(search || activeFilterCount > 0)
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1

  const openDetail = (item: Internship) => {
    setSelectedId(item.id)
    setNotesDraft(item.saved_notes ?? '')
    setActionError(null)
  }

  const toggleSave = async (item: Internship, e?: React.MouseEvent) => {
    e?.stopPropagation()
    setSavingId(item.id)
    setActionError(null)
    try {
      if (item.saved_status) {
        await del(`/internships/${item.id}/save`)
        setNotice(`Removed “${item.title}” from saved tracker.`)
      } else {
        await post(`/internships/${item.id}/save`, { status: 'saved' })
        setNotice(`Saved “${item.title}” to your tracker.`)
      }
      reload()
      if (selectedId === item.id) detail.reload()
    } catch (err) {
      setActionError((err as Error).message)
    } finally {
      setSavingId(null)
    }
  }

  const updateStatus = async (item: Internship, status: ApplicationStatus, notes?: string) => {
    setSavingId(item.id)
    setActionError(null)
    try {
      if (!item.saved_status) {
        await post(`/internships/${item.id}/save`, { status, notes })
      } else {
        await patch(`/internships/${item.id}/tracking`, { status, notes })
      }
      setNotice(`Updated “${item.title}” to ${STATUS_OPTIONS.find((o) => o.value === status)?.label ?? status}.`)
      reload()
      if (selectedId === item.id) detail.reload()
    } catch (err) {
      setActionError((err as Error).message)
    } finally {
      setSavingId(null)
    }
  }

  const triggerRefresh = async () => {
    setRefreshing(true)
    setActionError(null)
    setNotice(null)
    try {
      const res = await post<{
        active_internships: number
        imported: number
        updated: number
        expired_marked: number
        sources: { source: string; status: string; fetched: number; error?: string }[]
      }>('/internships/refresh')
      const failed = res.sources.filter((s) => s.status === 'error')
      setNotice(
        `Synced verified feeds: ${res.active_internships} active internships (${res.imported} new, ${res.updated} updated, ${res.expired_marked} expired marked).` +
          (failed.length ? ` Failed sources: ${failed.map((f) => f.source).join(', ')}.` : ''),
      )
      reload()
      filters.reload()
    } catch (err) {
      setActionError((err as Error).message)
    } finally {
      setRefreshing(false)
    }
  }

  const clearAll = () => {
    setSearch('')
    setCategory('')
    setWorkMode('')
    setLocation('')
    setPaid('')
    setSkill('')
    setEligibility('')
    setDuration('')
    setDeadlineBefore('')
    setStipendMin('')
    setSearchParams({})
    setPage(1)
  }

  return (
    <div className="animate-in space-y-5">
      {/* Unified opportunity switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Opportunity type"
          className="inline-flex rounded-xl border border-line bg-subtle/60 p-1"
        >
          <Link
            to="/jobs"
            className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[13px] font-medium text-ink-muted transition-colors hover:text-ink"
          >
            <BriefcaseBusiness size={14} aria-hidden="true" /> Jobs
          </Link>
          <span
            role="tab"
            aria-selected="true"
            className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3.5 py-1.5 text-[13px] font-semibold text-ink shadow-sm"
          >
            <Laptop size={14} className="text-accent" aria-hidden="true" /> Internships
          </span>
          <Link
            to="/saved"
            className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[13px] font-medium text-ink-muted transition-colors hover:text-ink"
          >
            <Bookmark size={14} aria-hidden="true" /> Saved tracker
          </Link>
        </div>

        {filters.data?.last_verified_at && (
          <p className="text-xs text-ink-muted tabular-nums">
            {filters.data.active_internships} active · {filters.data.internship_sources} public API sources · verified{' '}
            {new Date(filters.data.last_verified_at).toLocaleDateString()}
          </p>
        )}
      </div>

      <PageHeader
        title="Internships"
        description="Real, verified internships aggregated strictly from official public career board APIs (Greenhouse, Ashby, Lever, Jobicy, and Arbeitnow). Dead links and expired deadlines are filtered out automatically."
        actions={
          isAdmin ? (
            <button
              type="button"
              className="btn-secondary"
              disabled={refreshing}
              onClick={triggerRefresh}
            >
              <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} aria-hidden="true" />
              {refreshing ? 'Syncing feeds…' : 'Refresh live feeds'}
            </button>
          ) : undefined
        }
      />

      <ErrorNote error={actionError || error} onRetry={reload} />
      {notice && (
        <div
          role="status"
          className="rounded-lg border border-status-pos-border bg-status-pos-soft px-3.5 py-2.5 text-[13px] text-status-pos-ink"
        >
          {notice}
        </div>
      )}

      {/* Quick category chips */}
      {filters.data && filters.data.categories.length > 0 && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by category">
          <button
            type="button"
            onClick={() => {
              setCategory('')
              setPage(1)
            }}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
              category === ''
                ? 'border-accent-border bg-accent-soft text-accent'
                : 'border-line bg-surface/60 text-ink-muted hover:border-line-strong hover:text-ink'
            }`}
          >
            All categories
          </button>
          {filters.data.categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setCategory(category === cat ? '' : cat)
                setPage(1)
              }}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                category === cat
                  ? 'border-accent-border bg-accent-soft text-accent'
                  : 'border-line bg-surface/60 text-ink-muted hover:border-line-strong hover:text-ink'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {/* Search & filters sheet */}
      <div className="sheet p-4">
        <div className="relative">
          <Search
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint"
            aria-hidden="true"
          />
          <input
            className="input h-10 pl-9"
            value={search}
            onChange={(event) => {
              const v = event.target.value
              setSearch(v)
              setPage(1)
              setSearchParams(v ? { search: v } : {})
            }}
            placeholder="Search internships by title, company, or skill"
            aria-label="Search internships"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <select
            className="input h-9 w-full text-[13px] sm:w-auto sm:min-w-[140px]"
            value={workMode}
            onChange={(e) => {
              setWorkMode(e.target.value)
              setPage(1)
            }}
            aria-label="Work mode"
          >
            <option value="">All work modes</option>
            <option value="remote">Remote</option>
            <option value="hybrid">Hybrid</option>
            <option value="on-site">On-site</option>
          </select>

          <select
            className="input h-9 w-full text-[13px] sm:w-auto sm:min-w-[140px]"
            value={paid}
            onChange={(e) => {
              setPaid(e.target.value)
              setPage(1)
            }}
            aria-label="Compensation"
          >
            <option value="">Any compensation</option>
            <option value="true">Paid (stated)</option>
            <option value="false">Unpaid (stated)</option>
            <option value="unknown">Undisclosed</option>
          </select>

          <select
            className="input h-9 w-full text-[13px] sm:w-auto sm:min-w-[145px]"
            value={skill}
            onChange={(e) => {
              setSkill(e.target.value)
              setPage(1)
            }}
            aria-label="Required skill"
          >
            <option value="">All skills</option>
            {filters.data?.skills.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <select
            className="input h-9 w-full text-[13px] sm:w-auto sm:min-w-[140px]"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value)
              setPage(1)
            }}
            aria-label="Sort internships"
          >
            <option value="latest">Newest posted</option>
            <option value="deadline">Deadline soonest</option>
            <option value="match">Best skill match</option>
            <option value="oldest">Oldest posted</option>
          </select>

          <button
            type="button"
            className="btn-ghost btn-sm h-9 px-3 text-[13px]"
            onClick={() => setShowMore((open) => !open)}
            aria-expanded={showMore}
          >
            <ArrowUpDown size={13} aria-hidden="true" />
            More filters
            {activeFilterCount > 0 && <span className="font-semibold text-accent">({activeFilterCount})</span>}
            <ChevronDown
              size={13}
              className={showMore ? 'rotate-180 transition-transform' : 'transition-transform'}
              aria-hidden="true"
            />
          </button>

          {hasFilters && (
            <button type="button" className="btn-quiet btn-sm text-[13px]" onClick={clearAll}>
              Clear filters
            </button>
          )}

          <span className="w-full text-xs text-ink-muted tabular-nums sm:ml-auto sm:w-auto">
            {data ? `${data.total.toLocaleString()} active` : 'Loading…'}
          </span>
        </div>

        {showMore && (
          <div className="mt-3 grid grid-cols-1 gap-3 border-t border-line-subtle pt-3 sm:grid-cols-2 lg:grid-cols-5">
            <label className="block">
              <span className="label">Location</span>
              <input
                className="input h-9 text-[13px]"
                value={location}
                onChange={(e) => {
                  setLocation(e.target.value)
                  setPage(1)
                }}
                placeholder="Berlin, Remote, CA…"
              />
            </label>
            <label className="block">
              <span className="label">Min stipend</span>
              <input
                type="number"
                min={0}
                className="input h-9 text-[13px]"
                value={stipendMin}
                onChange={(e) => {
                  setStipendMin(e.target.value)
                  setPage(1)
                }}
                placeholder="e.g. 20"
              />
            </label>
            <label className="block">
              <span className="label">Duration</span>
              <input
                className="input h-9 text-[13px]"
                value={duration}
                onChange={(e) => {
                  setDuration(e.target.value)
                  setPage(1)
                }}
                placeholder="12 weeks, 6 months…"
              />
            </label>
            <label className="block">
              <span className="label">Eligibility</span>
              <input
                className="input h-9 text-[13px]"
                value={eligibility}
                onChange={(e) => {
                  setEligibility(e.target.value)
                  setPage(1)
                }}
                placeholder="PhD, Bachelor's…"
              />
            </label>
            <label className="block">
              <span className="label">Deadline before</span>
              <input
                type="date"
                className="input h-9 text-[13px]"
                value={deadlineBefore}
                onChange={(e) => {
                  setDeadlineBefore(e.target.value)
                  setPage(1)
                }}
              />
            </label>
          </div>
        )}
      </div>

      {loading && !data ? (
        <Spinner label="Loading real internships" />
      ) : data && data.items.length === 0 ? (
        <div className="sheet">
          <EmptyState
            icon={<Laptop size={20} aria-hidden="true" />}
            title={
              hasFilters
                ? 'No active internships match these filters'
                : 'No live internships synced yet'
            }
            description={
              hasFilters
                ? 'Try clearing one or more filters to browse all verified active internships.'
                : 'SkillCurrent never displays fabricated internships. An administrator can sync verified public APIs (Arbeitnow, Jobicy, and Greenhouse boards) from here or Data sources.'
            }
            action={
              hasFilters ? (
                <button type="button" className="btn-secondary" onClick={clearAll}>
                  Clear filters
                </button>
              ) : isAdmin ? (
                <button type="button" className="ts-button" onClick={triggerRefresh} disabled={refreshing}>
                  <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
                  {refreshing ? 'Syncing…' : 'Sync live internships'}
                </button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            {data?.items.map((item, idx) => {
              const dl = daysUntil(item.deadline)
              const closingSoon = dl !== null && dl >= 0 && dl <= 14
              return (
                <AnimatedCard
                  key={`${page}-${sort}-${item.id}`}
                  index={idx}
                  onClick={() => openDetail(item)}
                  ariaLabel={`Inspect ${item.title} at ${item.company ?? 'employer'}`}
                  className="h-full"
                >
                  <div className="flex-1 pb-4">
                    <div className="flex items-start gap-3">
                      <CompanyLogo name={item.company} logo={item.company_logo} />
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-[15px] font-semibold leading-snug text-ink transition-colors group-hover:text-accent">
                          {item.title}
                        </p>
                        <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-ink-muted">
                          <span className="inline-flex items-center gap-1">
                            <Building2 size={12} aria-hidden="true" />
                            {item.company ?? 'Employer unlisted'}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin size={12} aria-hidden="true" />
                            {item.location ?? 'Location unlisted'}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => toggleSave(item, e)}
                        disabled={savingId === item.id}
                        aria-label={item.saved_status ? 'Remove bookmark' : 'Save internship'}
                        title={item.saved_status ? 'Saved — click to remove' : 'Save internship'}
                        className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg border transition-colors ${
                          item.saved_status
                            ? 'border-accent-border bg-accent-soft text-accent'
                            : 'border-line bg-subtle/60 text-ink-muted hover:border-line-strong hover:text-ink'
                        }`}
                      >
                        {item.saved_status ? (
                          <BookmarkCheck size={16} aria-hidden="true" />
                        ) : (
                          <Bookmark size={16} aria-hidden="true" />
                        )}
                      </button>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <Badge tone="teal">{item.category}</Badge>
                      <Badge tone={item.work_mode === 'remote' ? 'green' : 'slate'}>
                        {workModeLabel(item.work_mode)}
                      </Badge>
                      {item.is_paid === true && (
                        <Badge tone="green">
                          <Wallet size={11} aria-hidden="true" />
                          {item.stipend_text ?? 'Paid'}
                        </Badge>
                      )}
                      {item.is_paid === false && <Badge tone="amber">Unpaid</Badge>}
                      {item.duration && <Badge>{item.duration}</Badge>}
                      {item.saved_status && (
                        <Badge tone="blue">
                          {STATUS_OPTIONS.find((o) => o.value === item.saved_status)?.label ?? item.saved_status}
                        </Badge>
                      )}
                      {closingSoon && (
                        <Badge tone="red">
                          <CalendarClock size={11} aria-hidden="true" />
                          {dl === 0 ? 'Closes today' : `${dl}d left`}
                        </Badge>
                      )}
                    </div>

                    {item.match_reason && (
                      <p className="mt-2.5 flex items-start gap-1.5 rounded-lg border border-accent-border/60 bg-accent-soft/45 px-2.5 py-1.5 text-[11.5px] leading-snug text-ink">
                        <Sparkles size={12} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
                        <span>{item.match_reason}</span>
                      </p>
                    )}

                    {item.skills.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {item.skills.slice(0, 5).map((s) => (
                          <span
                            key={s}
                            className={`chip ${
                              item.matched_skills.includes(s)
                                ? '!border-accent-border !bg-accent-soft !text-accent'
                                : ''
                            }`}
                          >
                            {s}
                          </span>
                        ))}
                        {item.skills.length > 5 && (
                          <span className="chip tabular-nums">+{item.skills.length - 5}</span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-3 text-xs text-ink-muted">
                    <span className="min-w-0 truncate tabular-nums">
                      {item.source_name
                        .replace(' Internships API', '')
                        .replace(' Public Career Boards', '')}
                      {' · Verified '}
                      {new Date(item.last_verified_at).toLocaleDateString()}
                      {item.deadline ? ` · Closes ${item.deadline}` : ''}
                    </span>
                    <a
                      href={item.application_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex shrink-0 items-center gap-1 font-semibold text-accent hover:underline underline-offset-2"
                    >
                      Apply <ExternalLink size={12} aria-hidden="true" />
                    </a>
                  </div>
                </AnimatedCard>
              )
            })}
          </div>

          {data && data.total > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted tabular-nums">
              <span>
                Page {data.page} of {totalPages}
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  <ChevronLeft size={14} aria-hidden="true" /> Previous
                </button>
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next <ChevronRight size={14} aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      <Note>
        Every internship displays only verified fields from official public career board APIs (Greenhouse, Ashby, Lever, Jobicy, and Arbeitnow). Unstated stipends, deadlines, and eligibility rules remain blank rather than estimated. AICTE’s portal disallows automated /api/ access in robots.txt, so it is not scraped. Always verify final details on the official employer application link.
      </Note>

      {/* Internship Detail & Tracker Modal */}
      <Modal
        open={selectedId !== null}
        onClose={() => setSelectedId(null)}
        title={detail.data?.title ?? 'Internship details'}
        subtitle={
          detail.data ? (
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1">
                <Building2 size={12} /> {detail.data.company ?? 'Employer unlisted'}
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin size={12} /> {detail.data.location ?? 'Location unlisted'}
              </span>
              <span>{workModeLabel(detail.data.work_mode)}</span>
            </span>
          ) : undefined
        }
        footer={
          detail.data ? (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-ink-muted tabular-nums">
                Source: {detail.data.source_name} · verified{' '}
                {new Date(detail.data.last_verified_at).toLocaleDateString()}
              </span>
              <a
                href={detail.data.application_url}
                target="_blank"
                rel="noopener noreferrer"
                className="ts-button ts-button-sm"
              >
                Open official application <ExternalLink size={13} aria-hidden="true" />
              </a>
            </div>
          ) : undefined
        }
        size="lg"
      >
        {detail.loading && !detail.data ? (
          <Spinner label="Loading internship details" />
        ) : detail.data ? (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-line bg-canvas/50 p-3.5 text-xs sm:grid-cols-4">
              <div>
                <p className="text-ink-muted">Compensation</p>
                <p className="mt-1 font-semibold text-ink">
                  {detail.data.stipend_text ??
                    (detail.data.is_paid === true
                      ? 'Paid (amount unlisted)'
                      : detail.data.is_paid === false
                        ? 'Unpaid'
                        : 'Undisclosed')}
                </p>
              </div>
              <div>
                <p className="text-ink-muted">Duration / term</p>
                <p className="mt-1 font-semibold text-ink">
                  {[detail.data.duration, detail.data.start_date].filter(Boolean).join(' · ') || 'Not stated'}
                </p>
              </div>
              <div>
                <p className="text-ink-muted">Deadline</p>
                <p className="mt-1 font-semibold text-ink tabular-nums">
                  {detail.data.deadline ?? 'Not stated'}
                </p>
              </div>
              <div>
                <p className="text-ink-muted">Eligibility</p>
                <p className="mt-1 font-semibold text-ink">{detail.data.eligibility ?? 'See listing'}</p>
              </div>
            </div>

            {/* Personal application tracker */}
            <div className="rounded-xl border border-line p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                  <GraduationCap size={14} className="text-accent" aria-hidden="true" />
                  Track application
                </p>
                {detail.data.saved_status && (
                  <button
                    type="button"
                    onClick={() => toggleSave(detail.data!)}
                    className="text-xs font-medium text-status-neg-ink hover:underline"
                  >
                    Remove from tracker
                  </button>
                )}
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[180px_minmax(0,1fr)]">
                <select
                  className="input h-9 text-[13px]"
                  value={detail.data.saved_status ?? ''}
                  onChange={(e) => {
                    const next = e.target.value as ApplicationStatus
                    if (next) void updateStatus(detail.data!, next, notesDraft)
                  }}
                  aria-label="Application status"
                >
                  <option value="">Not saved</option>
                  {STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <input
                    className="input h-9 flex-1 text-[13px]"
                    value={notesDraft}
                    onChange={(e) => setNotesDraft(e.target.value)}
                    placeholder="Personal notes (referral, interview date, prep…)"
                  />
                  <button
                    type="button"
                    className="btn-secondary h-9 shrink-0 px-3 text-xs"
                    disabled={savingId === detail.data.id}
                    onClick={() =>
                      void updateStatus(
                        detail.data!,
                        detail.data!.saved_status ?? 'saved',
                        notesDraft,
                      )
                    }
                  >
                    Save note
                  </button>
                </div>
              </div>
            </div>

            {detail.data.skills.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-semibold text-ink">
                  Extracted skills ({detail.data.skills.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {detail.data.skills.map((s) => (
                    <span
                      key={s}
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${
                        detail.data!.matched_skills.includes(s)
                          ? 'border-accent-border bg-accent-soft text-accent'
                          : 'border-line bg-subtle text-ink-secondary'
                      }`}
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div>
              <p className="mb-2 text-xs font-semibold text-ink">Description</p>
              <p className="max-h-[340px] overflow-y-auto whitespace-pre-line text-sm leading-relaxed text-ink-secondary">
                {detail.data.description}
              </p>
            </div>
          </div>
        ) : (
          <EmptyState title="Could not load internship details" description={detail.error ?? undefined} />
        )}
      </Modal>
    </div>
  )
}
