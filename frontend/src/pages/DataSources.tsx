import { useState } from 'react'
import { Database, FileSpreadsheet, Play, Plus, RefreshCcw, ShieldCheck, Upload } from 'lucide-react'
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
  const runs = useAsync<Run[]>(() => (runsFor ? get(`/sources/${runsFor}/runs`) : Promise.resolve([])), [runsFor])

  const reprocess = async (id: number) => {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const result = await post<{ source: string; listings: number; skills_extracted: number }>(`/sources/${id}/reprocess`)
      setMessage(`Re-extracted skills for ${result.listings} listings of “${result.source}” (${result.skills_extracted} skill mentions).`)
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
      const result = await post<{ summary: { imported: number; skipped_duplicates: number } }>('/jobs/reseed-sample')
      setMessage(`Sample dataset reloaded: ${result.summary.imported} new listings, ${result.summary.skipped_duplicates} duplicates skipped.`)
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
      await post('/sources', { source_name: newName, adapter: newAdapter, description: newDescription || null })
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
      const result = await post<{ imported: number; skipped_duplicates: number; rejected: number; skills_extracted: number; extraction_engine: string }>(`/sources/${id}/import`)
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
        title="Data Sources"
        description="Provenance for every listing: which source it came from, when it was imported and how well extraction performed."
        actions={
          isAdmin ? (
            <button className="btn-ghost" onClick={reseed} disabled={busy}>
              <RefreshCcw size={15} /> Reload sample data
            </button>
          ) : undefined
        }
      />

      <ErrorNote error={error} />
      {message && (
        <div className="mb-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
          {message}
        </div>
      )}

      {sources.loading && !sources.data ? (
        <Spinner label="Loading sources" />
      ) : sources.data && quality ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Listings stored" value={quality.total_listings.toLocaleString()} icon={<Database size={16} />} />
            <StatCard
              label="Skill coverage"
              value={`${quality.skill_coverage_pct.toFixed(1)}%`}
              hint={`${quality.listings_without_skills} listings without skills`}
              tone="teal"
              icon={<ShieldCheck size={16} />}
            />
            <StatCard
              label="Average confidence"
              value={quality.average_confidence.toFixed(3)}
              hint={`${quality.average_skills_per_listing} skills per listing`}
              tone="green"
            />
            <StatCard
              label="Duplicates blocked"
              value={quality.duplicates_blocked}
              hint="Rejected on import by content hash"
              tone="amber"
            />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardHeader title="Sources" subtitle="Imports and their status" />
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px]">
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
                  <tbody className="divide-y divide-white/10">
                    {sources.data.sources.map((source) => (
                      <tr key={source.id}>
                        <td className="td">
                          <p className="font-medium text-white">{source.source_name}</p>
                          <p className="text-[11px] text-navy-400">{source.description}</p>
                          {source.adapter && <p className="text-[10px] text-navy-300">adapter: {source.adapter}</p>}
                        </td>
                        <td className="td text-xs">
                          <Badge tone={source.data_kind === 'sample' ? 'amber' : 'blue'}>{source.source_type}</Badge>
                        </td>
                        <td className="td text-xs">
                          <Badge tone={source.data_kind === 'sample' ? 'amber' : 'green'}>
                            {source.data_kind === 'sample' ? 'sample' : 'real'}
                          </Badge>
                        </td>
                        <td className="td text-right">{source.record_count.toLocaleString()}</td>
                        <td className="td text-[11px] text-navy-500">
                          {source.posted_range.from ?? '—'} → {source.posted_range.to ?? '—'}
                        </td>
                        <td className="td text-[11px] text-navy-500">
                          {source.last_imported_at ? new Date(source.last_imported_at).toLocaleString() : '—'}
                        </td>
                        <td className="td">
                          <Badge tone={source.status === 'ready' ? 'green' : 'amber'}>{source.status}</Badge>
                        </td>
                        {isAdmin && (
                          <td className="td text-right space-x-1">
                            {source.adapter && source.adapter !== 'csv' && source.adapter !== 'sample' && (
                              <button className="btn-ghost btn-sm" disabled={busy} onClick={() => importSource(source.id)}>
                                <Play size={12} /> Import
                              </button>
                            )}
                            <button className="btn-ghost btn-sm" disabled={busy} onClick={() => setRunsFor(source.id)}>
                              Logs
                            </button>
                            <button className="btn-ghost btn-sm" disabled={busy} onClick={() => reprocess(source.id)}>
                              <RefreshCcw size={12} />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="border-t border-navy-100 px-4 py-2.5">
                <Note>
                  The platform imports only CSV files that a user uploads, or data from a licensed source or a
                  permitted API. It does not scrape job boards.
                </Note>
              </div>
            </Card>

            <div className="space-y-4">
              <Card>
                <CardHeader title="Data quality checks" subtitle="Computed from the stored listings" />
                <div className="space-y-2 px-4 py-3 text-xs">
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
                      <span className="text-navy-500">{label}</span>
                      <span className={`font-semibold ${Number(value) === 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
                        {value}
                      </span>
                    </div>
                  ))}
                  <div className="pt-2">
                    <div className="flex items-center justify-between text-[11px] text-navy-500">
                      <span>Extraction confidence</span>
                      <span className="font-semibold text-white">
                        {(quality.average_confidence * 100).toFixed(1)}%
                      </span>
                    </div>
                    <div className="mt-1">
                      <ProgressBar value={quality.average_confidence * 100} />
                    </div>
                  </div>
                </div>
              </Card>

              <Card>
                <CardHeader title="Data quality audit" subtitle="Computed from stored listings" />
                <div className="space-y-2 px-4 py-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-navy-500">Data kind</span>
                    <span className="font-semibold text-white">{quality.data_kind ?? 'mixed'}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-navy-500">Synthetic listings</span>
                    <span className="font-semibold text-amber-400">
                      {quality.sample_listings ?? 0} ({(quality.synthetic_share_pct ?? 0).toFixed(1)}%)
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-navy-500">Real listings</span>
                    <span className="font-semibold text-emerald-400">{quality.real_listings ?? 0}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-navy-500">Distinct periods (months)</span>
                    <span className={`font-semibold ${(quality.distinct_periods ?? 0) >= 2 ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {quality.distinct_periods ?? 0}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-navy-500">Historical data available</span>
                    <span className={`font-semibold ${quality.historical_data_available ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {quality.historical_data_available ? 'Yes' : 'No'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-navy-500">Roles with insufficient sample</span>
                    <span className={`font-semibold ${(quality.insufficient_sample_sizes ?? 0) === 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {quality.insufficient_sample_sizes ?? 0}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-navy-500">Latest listing</span>
                    <span className="font-semibold text-white">{quality.latest_listing ?? '—'}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-navy-500">Last import</span>
                    <span className="font-semibold text-white">
                      {quality.last_update ? new Date(quality.last_update).toLocaleString() : '—'}
                    </span>
                  </div>
                  <div className="pt-2">
                    <Note>
                      Synthetic listings are labelled and must not be read as market-wide evidence. Percentages
                      need at least 5 listings per role to be stable.
                    </Note>
                  </div>
                </div>
              </Card>

              <Card>
                <CardHeader title="Source distribution" subtitle="Listings per source" />
                <div className="space-y-2 px-4 py-3">
                  {quality.source_distribution.map((item) => {
                    const share = quality.total_listings ? (item.count / quality.total_listings) * 100 : 0
                    return (
                      <div key={item.name}>
                        <div className="flex items-center justify-between text-[11px] text-navy-500">
                          <span className="truncate">{item.name}</span>
                          <span>{item.count} ({share.toFixed(0)}%)</span>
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
                <Card>
                  <CardHeader title="Import a CSV" subtitle="Analyst and admin only" />
                  <form onSubmit={upload} className="space-y-2 px-4 py-3">
                    <input className="input" name="source_name" defaultValue="CSV Upload (user provided)" required />
                    <input className="input" type="file" name="file" accept=".csv" required />
                    <button className="btn-primary w-full" disabled={busy}>
                      <Upload size={14} /> {busy ? 'Importing…' : 'Import listings'}
                    </button>
                  </form>
                </Card>
              )}

              {isAdmin && (
                <Card>
                  <CardHeader title="Register an API source" subtitle="Analyst and admin only" />
                  <form onSubmit={createSource} className="space-y-2 px-4 py-3">
                    <input className="input" placeholder="Source name" value={newName} onChange={(e) => setNewName(e.target.value)} required />
                    <select className="input" value={newAdapter} onChange={(e) => setNewAdapter(e.target.value)} required>
                      <option value="">Select adapter</option>
                      {adapters.data?.adapters.map((a) => (
                        <option key={a} value={a}>{a}</option>
                      ))}
                    </select>
                    <input className="input" placeholder="Description (optional)" value={newDescription} onChange={(e) => setNewDescription(e.target.value)} />
                    <button className="btn-primary w-full" disabled={busy || !newName || !newAdapter}>
                      <Plus size={14} /> {busy ? 'Saving…' : 'Register source'}
                    </button>
                  </form>
                </Card>
              )}
            </div>
          </div>

          {runsFor !== null && (
            <Card className="mt-4">
              <CardHeader title={`Ingestion logs for source ${runsFor}`} subtitle="Most recent first" />
              {runs.loading ? (
                <Spinner label="Loading logs" />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px]">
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
                    <tbody className="divide-y divide-white/10">
                      {(runs.data ?? []).map((run) => (
                        <tr key={run.id}>
                          <td className="td text-[11px]">{new Date(run.started_at).toLocaleString()}</td>
                          <td className="td text-xs">{run.adapter}</td>
                          <td className="td">
                            <Badge tone={run.status === 'success' ? 'green' : 'amber'}>{run.status}</Badge>
                          </td>
                          <td className="td text-right">{run.imported}</td>
                          <td className="td text-right">{run.skipped_duplicates}</td>
                          <td className="td text-right">{run.rejected}</td>
                          <td className="td text-right">{run.skills_extracted}</td>
                          <td className="td text-[11px] text-rose-400">{run.error ?? '—'}</td>
                        </tr>
                      ))}
                      {(runs.data ?? []).length === 0 && (
                        <tr>
                          <td className="td text-xs text-navy-400" colSpan={8}>No ingestion runs recorded yet.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="border-t border-navy-100 px-4 py-2.5">
                <button className="btn-ghost btn-sm" onClick={() => setRunsFor(null)}>Close logs</button>
              </div>
            </Card>
          )}
        </>
      ) : null}
    </div>
  )
}
