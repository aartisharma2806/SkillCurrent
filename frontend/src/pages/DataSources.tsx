import { useState } from 'react'
import { Database, Play, Plus, RefreshCcw, ShieldCheck, Upload } from 'lucide-react'
import { get, post } from '../lib/api'
import type { SourcesResponse } from '../lib/types'
import { useAsync } from '../lib/useAsync'
import { useAuth } from '../lib/auth'
import {
  Badge,
  Card,
  CardHeader,
  ErrorNote,
  Note,
  PageHeader,
  ProgressBar,
  Spinner,
  StatCard,
} from '../components/ui'
import { SectionTabs, TREND_TABS } from '../components/SectionTabs'

type Run = {
  id: number
  source_id: number
  adapter: string
  status: string
  started_at: string
  finished_at: string | null
  imported: number
  skipped_duplicates: number
  rejected: number
  skills_extracted: number
  error: string | null
  details: string | null
}

export default function DataSources() {
  const { user } = useAuth()
  const isAdmin = user?.role === 'admin' || user?.role === 'analyst'
  const sources = useAsync<SourcesResponse>(() => get('/sources'), [])
  const adapters = useAsync<{ adapters: string[] }>(() => get('/sources/adapters'), [])
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [newName, setNewName] = useState('')
  const [newAdapter, setNewAdapter] = useState('')
  const [newDescription, setNewDescription] = useState('')

  const [runsFor, setRunsFor] = useState<number | null>(null)
  const runs = useAsync<Run[]>(
    () => (runsFor ? get(`/sources/${runsFor}/runs`) : Promise.resolve([])),
    [runsFor],
  )

  const reprocess = async (id: number) => {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const result = await post<{ source: string; listings: number; skills_extracted: number }>(
        `/sources/${id}/reprocess`,
      )
      setMessage(
        `Re-extracted skills for ${result.listings} listings of “${result.source}” (${result.skills_extracted} skill mentions).`,
      )
      sources.reload()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const refreshInternships = async () => {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const result = await post<{
        active_internships: number
        imported: number
        updated: number
        expired_marked: number
      }>('/internships/refresh')
      setMessage(
        `Internships synced: ${result.active_internships} active (${result.imported} new, ${result.updated} updated, ${result.expired_marked} expired marked).`,
      )
      sources.reload()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const reseed = async () => {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const result = await post<{ summary: { imported: number; skipped_duplicates: number } }>(
        '/jobs/reseed-sample',
      )
      setMessage(
        `Sample dataset reloaded: ${result.summary.imported} new listings, ${result.summary.skipped_duplicates} duplicates skipped.`,
      )
      sources.reload()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const upload = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const response = await fetch('/api/jobs/import', {
        method: 'POST',
        body: form,
        headers: { Authorization: `Bearer ${localStorage.getItem('skillcurrent.token') ?? ''}` },
      })
      const body = await response.json()
      if (!response.ok) throw new Error(typeof body.detail === 'string' ? body.detail : 'Import failed')
      setMessage(
        `Imported ${body.imported} listings, skipped ${body.skipped_duplicates} duplicates, rejected ${body.rejected}. ${body.skills_extracted} skill mentions extracted with ${body.extraction_engine}.`,
      )
      sources.reload()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const createSource = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!newName || !newAdapter) return
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await post('/sources', {
        source_name: newName,
        adapter: newAdapter,
        description: newDescription || null,
      })
      setMessage(`Source “${newName}” created.`)
      setNewName('')
      setNewAdapter('')
      setNewDescription('')
      sources.reload()
      adapters.reload()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const importSource = async (id: number) => {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const result = await post<{
        imported: number
        skipped_duplicates: number
        rejected: number
        skills_extracted: number
        extraction_engine: string
      }>(`/sources/${id}/import`)
      setMessage(
        `Imported ${result.imported} listings, skipped ${result.skipped_duplicates} duplicates, rejected ${result.rejected}. ${result.skills_extracted} skill mentions extracted with ${result.extraction_engine}.`,
      )
      sources.reload()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const quality = sources.data?.quality

  return (
    <div className="animate-in">
      <SectionTabs tabs={TREND_TABS} />
      <PageHeader
        title="Data sources"
        description="Provenance, import status, and extraction quality for every stored job listing."
        actions={
          isAdmin ? (
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-secondary" onClick={refreshInternships} disabled={busy}>
                <RefreshCcw size={15} /> Refresh internships
              </button>
              <button type="button" className="btn-secondary" onClick={reseed} disabled={busy}>
                <RefreshCcw size={15} /> Reload sample data
              </button>
            </div>
          ) : undefined
        }
      />

      <ErrorNote error={error} />
      {message && (
        <div
          role="status"
          className="mb-4 rounded-lg border border-status-pos-border bg-status-pos-soft px-3.5 py-2.5 text-[13px] text-status-pos-ink"
        >
          {message}
        </div>
      )}

      {sources.loading && !sources.data ? (
        <Spinner label="Loading sources" />
      ) : sources.data && quality ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Listings stored"
              value={quality.total_listings.toLocaleString()}
              icon={<Database size={15} />}
            />
            <StatCard
              label="Skill coverage"
              value={`${quality.skill_coverage_pct.toFixed(1)}%`}
              hint={`${quality.listings_without_skills} listings without skills`}
              icon={<ShieldCheck size={15} />}
            />
            <StatCard
              label="Average confidence"
              value={quality.average_confidence.toFixed(3)}
              hint={`${quality.average_skills_per_listing} skills per listing`}
            />
            <StatCard
              label="Duplicates blocked"
              value={quality.duplicates_blocked}
              hint="Rejected by content hash"
            />
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 xl:grid-cols-3">
            <Card className="overflow-hidden xl:col-span-2">
              <CardHeader title="Sources" subtitle="Registered imports and status" />
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] border-collapse">
                  <thead>
                    <tr>
                      <th className="th">Source</th>
                      <th className="th">Type</th>
                      <th className="th">Kind</th>
                      <th className="th text-right">Records</th>
                      <th className="th">Date range</th>
                      <th className="th">Last import</th>
                      <th className="th">Status</th>
                      {isAdmin && <th className="th" />}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-subtle">
                    {sources.data.sources.map((source) => (
                      <tr key={source.id}>
                        <td className="td">
                          <p className="font-semibold text-ink">{source.source_name}</p>
                          <p className="text-xs text-ink-muted">{source.description}</p>
                          {source.adapter && (
                            <p className="text-[11px] text-ink-faint">adapter: {source.adapter}</p>
                          )}
                        </td>
                        <td className="td">
                          <Badge tone={source.data_kind === 'sample' ? 'amber' : 'blue'}>
                            {source.source_type}
                          </Badge>
                        </td>
                        <td className="td">
                          <Badge tone={source.data_kind === 'sample' ? 'amber' : 'green'}>
                            {source.data_kind === 'sample' ? 'sample' : 'imported'}
                          </Badge>
                        </td>
                        <td className="td text-right">{source.record_count.toLocaleString()}</td>
                        <td className="td text-xs text-ink-muted">
                          {source.posted_range.from ?? '—'} → {source.posted_range.to ?? '—'}
                        </td>
                        <td className="td text-xs text-ink-muted">
                          {source.last_imported_at ? new Date(source.last_imported_at).toLocaleString() : '—'}
                        </td>
                        <td className="td">
                          <Badge tone={source.status === 'ready' ? 'green' : 'amber'}>{source.status}</Badge>
                        </td>
                        {isAdmin && (
                          <td className="td space-x-1 whitespace-nowrap text-right">
                            {source.adapter && source.adapter !== 'csv' && source.adapter !== 'sample' && (
                              <button
                                type="button"
                                className="btn-ghost btn-sm"
                                disabled={busy}
                                onClick={() => importSource(source.id)}
                              >
                                <Play size={12} /> Import
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn-ghost btn-sm"
                              disabled={busy}
                              onClick={() => setRunsFor(source.id)}
                            >
                              Logs
                            </button>
                            <button
                              type="button"
                              className="btn-ghost btn-sm"
                              disabled={busy}
                              onClick={() => reprocess(source.id)}
                              aria-label={`Reprocess ${source.source_name}`}
                            >
                              <RefreshCcw size={12} />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="border-t border-line-subtle bg-canvas/50 p-4">
                <Note>
                  SkillCurrent imports only user-uploaded CSV files, starter samples, or configured API sources. It does not scrape job boards.
                </Note>
              </div>
            </Card>

            <div className="space-y-4">
              <Card className="overflow-hidden">
                <CardHeader title="Quality checks" subtitle="Measured on stored listings" />
                <div className="space-y-2.5 px-5 py-4 text-[13px] tabular-nums">
                  {[
                    ['Missing descriptions', quality.missing_descriptions],
                    ['Missing posted dates', quality.missing_posted_dates],
                    ['Missing location', quality.missing_location],
                    ['Missing source URL', quality.missing_source_url],
                    ['Missing role', quality.missing_role ?? 0],
                    ['Missing experience level', quality.missing_experience_level ?? 0],
                    ['Listings without skills', quality.listings_without_skills],
                  ].map(([label, value]) => (
                    <div key={String(label)} className="flex items-center justify-between">
                      <span className="text-ink-secondary">{label}</span>
                      <span
                        className={`font-semibold ${
                          Number(value) === 0 ? 'text-status-pos-ink' : 'text-status-warn-ink'
                        }`}
                      >
                        {value}
                      </span>
                    </div>
                  ))}
                  <div className="border-t border-line-subtle pt-3">
                    <div className="flex items-center justify-between text-xs text-ink-muted">
                      <span>Extraction confidence</span>
                      <span className="font-semibold text-ink">
                        {(quality.average_confidence * 100).toFixed(1)}%
                      </span>
                    </div>
                    <div className="mt-1.5">
                      <ProgressBar value={quality.average_confidence * 100} />
                    </div>
                  </div>
                </div>
              </Card>

              <Card className="overflow-hidden">
                <CardHeader title="Dataset audit" subtitle="Sample composition and freshness" />
                <div className="space-y-2 px-5 py-4 text-[13px] tabular-nums">
                  <div className="flex items-center justify-between">
                    <span className="text-ink-secondary">Data kind</span>
                    <span className="font-semibold capitalize text-ink">{quality.data_kind ?? 'mixed'}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-ink-secondary">Synthetic sample</span>
                    <span className="font-semibold text-status-warn-ink">
                      {quality.sample_listings ?? 0} ({(quality.synthetic_share_pct ?? 0).toFixed(1)}%)
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-ink-secondary">Imported listings</span>
                    <span className="font-semibold text-status-pos-ink">{quality.real_listings ?? 0}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-ink-secondary">Months covered</span>
                    <span className="font-semibold text-ink">{quality.distinct_periods ?? 0}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-ink-secondary">Roles below threshold</span>
                    <span
                      className={`font-semibold ${
                        (quality.insufficient_sample_sizes ?? 0) === 0
                          ? 'text-status-pos-ink'
                          : 'text-status-warn-ink'
                      }`}
                    >
                      {quality.insufficient_sample_sizes ?? 0}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-ink-secondary">Latest listing</span>
                    <span className="font-semibold text-ink">{quality.latest_listing ?? '—'}</span>
                  </div>
                </div>
              </Card>

              <Card className="overflow-hidden">
                <CardHeader title="Source distribution" subtitle="Share of stored records" />
                <div className="space-y-2.5 px-5 py-4">
                  {quality.source_distribution.map((item) => {
                    const share = quality.total_listings ? (item.count / quality.total_listings) * 100 : 0
                    return (
                      <div key={item.name}>
                        <div className="flex items-center justify-between gap-2 text-xs text-ink-secondary tabular-nums">
                          <span className="truncate">{item.name}</span>
                          <span className="shrink-0">
                            {item.count} ({share.toFixed(0)}%)
                          </span>
                        </div>
                        <div className="mt-1">
                          <ProgressBar value={share} tone="navy" height="h-1.5" />
                        </div>
                      </div>
                    )
                  })}
                </div>
              </Card>

              {isAdmin && (
                <Card className="overflow-hidden">
                  <CardHeader title="Import a CSV" subtitle="Admin and analyst only" />
                  <form onSubmit={upload} className="space-y-3 px-5 py-4">
                    <input className="input" name="source_name" defaultValue="CSV Upload (user provided)" required />
                    <input className="input py-1.5" type="file" name="file" accept=".csv" required />
                    <button className="ts-button w-full" disabled={busy}>
                      <Upload size={14} /> {busy ? 'Importing…' : 'Import listings'}
                    </button>
                  </form>
                </Card>
              )}

              {isAdmin && (
                <Card className="overflow-hidden">
                  <CardHeader title="Register API source" subtitle="Admin and analyst only" />
                  <form onSubmit={createSource} className="space-y-3 px-5 py-4">
                    <input
                      className="input"
                      placeholder="Source name"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      required
                    />
                    <select
                      className="input"
                      value={newAdapter}
                      onChange={(e) => setNewAdapter(e.target.value)}
                      required
                    >
                      <option value="">Select adapter</option>
                      {adapters.data?.adapters.map((a) => (
                        <option key={a} value={a}>{a}</option>
                      ))}
                    </select>
                    <input
                      className="input"
                      placeholder="Description (optional)"
                      value={newDescription}
                      onChange={(e) => setNewDescription(e.target.value)}
                    />
                    <button className="btn-secondary w-full" disabled={busy || !newName || !newAdapter}>
                      <Plus size={14} /> {busy ? 'Saving…' : 'Register source'}
                    </button>
                  </form>
                </Card>
              )}
            </div>
          </div>

          {runsFor !== null && (
            <Card className="mt-5 overflow-hidden">
              <CardHeader
                title={`Ingestion logs for source ${runsFor}`}
                subtitle="Most recent first"
                action={
                  <button type="button" className="btn-ghost btn-sm" onClick={() => setRunsFor(null)}>
                    Close logs
                  </button>
                }
              />
              {runs.loading ? (
                <Spinner label="Loading logs" />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] border-collapse">
                    <thead>
                      <tr>
                        <th className="th">Started</th>
                        <th className="th">Adapter</th>
                        <th className="th">Status</th>
                        <th className="th text-right">Imported</th>
                        <th className="th text-right">Skipped</th>
                        <th className="th text-right">Rejected</th>
                        <th className="th text-right">Skills</th>
                        <th className="th">Error</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line-subtle">
                      {(runs.data ?? []).map((run) => (
                        <tr key={run.id}>
                          <td className="td text-xs">{new Date(run.started_at).toLocaleString()}</td>
                          <td className="td text-xs">{run.adapter}</td>
                          <td className="td">
                            <Badge tone={run.status === 'success' ? 'green' : 'amber'}>{run.status}</Badge>
                          </td>
                          <td className="td text-right">{run.imported}</td>
                          <td className="td text-right">{run.skipped_duplicates}</td>
                          <td className="td text-right">{run.rejected}</td>
                          <td className="td text-right">{run.skills_extracted}</td>
                          <td className="td text-xs text-status-neg-ink">{run.error ?? '—'}</td>
                        </tr>
                      ))}
                      {(runs.data ?? []).length === 0 && (
                        <tr>
                          <td className="td py-6 text-center text-ink-muted" colSpan={8}>
                            No ingestion runs recorded yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}
        </>
      ) : null}
    </div>
  )
}
