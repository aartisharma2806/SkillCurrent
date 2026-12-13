import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { GitCompareArrows, Users } from 'lucide-react'
import { get, query } from '../lib/api'
import type { Comparison, RoleOverview } from '../lib/types'
import { useAsync } from '../lib/useAsync'
import { Badge, Card, CardHeader, EmptyState, ErrorNote, Note, PageHeader, ProgressBar, Spinner } from '../components/ui'
import { axisProps } from '../lib/charts'
import { CAREER_TABS, SectionTabs } from '../components/SectionTabs'

export default function TargetRoles() {
  const roles = useAsync<{ roles: RoleOverview[] }>(() => get('/roles'), [])
  const [selected, setSelected] = useState<string[]>([])
  const [compare, setCompare] = useState<Comparison | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (selected.length === 0 && roles.data?.roles.length && !compare) {
      setSelected(roles.data.roles.slice(0, 2).map((role) => role.role_name))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roles.data])

  const toggle = (name: string) => {
    setSelected((current) =>
      current.includes(name) ? current.filter((item) => item !== name) : current.length >= 4 ? current : [...current, name],
    )
  }

  const runCompare = async () => {
    setBusy(true)
    setError(null)
    try {
      setCompare(await get<Comparison>(`/roles/compare${query({ roles: selected.join(',') })}`))
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const compareChart = useMemo(() => {
    if (!compare) return []
    return compare.shared_skills.slice(0, 8).map((skill) => {
      const row: Record<string, string | number> = { name: skill.skill_name }
      Object.entries(skill.frequencies).forEach(([role, value]) => {
        row[role] = value
      })
      return row
    })
  }, [compare])

  return (
    <div className="animate-in">
      <SectionTabs tabs={CAREER_TABS} />
      <PageHeader
        title="Explore Target Roles"
        description="See what each role asks for. Compare up to four roles to find shared and role-specific skills."
        actions={
          <button className="btn-accent" onClick={runCompare} disabled={busy || selected.length < 2}>
            <GitCompareArrows size={15} /> {busy ? 'Comparing…' : `Compare ${selected.length} roles`}
          </button>
        }
      />

      <ErrorNote error={error} onRetry={runCompare} />

      {roles.loading && !roles.data ? (
        <Spinner label="Loading roles" />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-navy-400">Select roles:</span>
            {roles.data?.roles.map((role) => {
              const active = selected.includes(role.role_name)
              return (
                <button
                  key={role.role_name}
                  onClick={() => toggle(role.role_name)}
                  className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'border-teal-500 bg-teal-50 text-teal-300'
                      : 'border-white/15 bg-[#111D32] text-navy-500 hover:border-white/20'
                  }`}
                >
                  {role.role_name}
                </button>
              )
            })}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {roles.data?.roles.map((role) => (
              <Card key={role.role_name} className="flex flex-col">
                <div className="flex items-start justify-between gap-2 border-b border-navy-100 px-4 py-3">
                  <div>
                    <h2 className="text-sm font-semibold text-white">{role.role_name}</h2>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-navy-400">
                      <Users size={12} /> {role.listing_count} listings
                    </p>
                  </div>
                  <Link to="/career" className="text-[11px] font-semibold text-teal-300 hover:underline">
                    Gap analysis
                  </Link>
                </div>
                <div className="space-y-1.5 px-4 py-3">
                  {role.top_skills.slice(0, 6).map((skill) => (
                    <div key={skill.skill_id} className="flex items-center gap-2">
                      <span className="w-28 truncate text-xs text-navy-200">{skill.skill_name}</span>
                      <div className="flex-1">
                        <ProgressBar value={skill.frequency} height="h-1.5" />
                      </div>
                      <span className="w-9 text-right text-[11px] text-navy-500">{skill.frequency.toFixed(0)}%</span>
                    </div>
                  ))}
                </div>
                <div className="mt-auto flex flex-wrap gap-1 border-t border-navy-100 px-4 py-2.5">
                  {role.experience_levels.slice(0, 4).map((level) => (
                    <span key={level.name} className="chip">
                      {level.name}: {level.count}
                    </span>
                  ))}
                </div>
              </Card>
            ))}
          </div>

          <div className="mt-6">
            {!compare ? (
              <Card>
                <EmptyState
                  title="Compare roles"
                  description="Select at least two roles above, then press Compare. You will see shared requirements, role-specific skills and experience mix."
                />
              </Card>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  <Card>
                    <CardHeader title="Shared requirements" subtitle="Skills in the top list of every selected role" />
                    <div className="max-h-72 overflow-y-auto">
                      <table className="w-full">
                        <thead className="sticky top-0 bg-[#111D32]">
                          <tr>
                            <th className="th">Skill</th>
                            {compare.roles.map((role) => (
                              <th key={role.role_name} className="th text-right">{role.role_name}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/10">
                          {compare.shared_skills.map((skill) => (
                            <tr key={skill.skill_name}>
                              <td className="td font-medium text-white">{skill.skill_name}</td>
                              {compare.roles.map((role) => (
                                <td key={role.role_name} className="td text-right text-xs">
                                  {skill.frequencies[role.role_name]?.toFixed(1) ?? '—'}%
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {compare.shared_skills.length === 0 && (
                        <p className="px-4 py-8 text-center text-xs text-navy-400">
                          No requirement appears in all selected top lists.
                        </p>
                      )}
                    </div>
                  </Card>

                  <Card>
                    <CardHeader title="Demand comparison" subtitle="Requirement frequency for shared skills" />
                    <div className="h-80 px-2 py-3">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={compareChart} margin={{ top: 0, right: 8, left: -18, bottom: 40 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#1d2f47" vertical={false} />
                          <XAxis
                            dataKey="name"
                            tick={{ fill: '#9fb0d0', fontSize: 9 }}
                            axisLine={{ stroke: '#22354d' }}
                            tickLine={false}
                            interval={0}
                            angle={-25}
                            textAnchor="end"
                          />
                          <YAxis unit="%" {...axisProps} />
                          <Tooltip formatter={(value: number) => `${Number(value).toFixed(1)}%`} />
                          {compare.roles.map((role, index) => (
                            <Bar
                              key={role.role_name}
                              dataKey={role.role_name}
                              fill={['#3B82F6', '#16C7D5', '#60A5FA', '#fbbf24'][index % 4]}
                              radius={[3, 3, 0, 0]}
                              barSize={12}
                            />
                          ))}
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </Card>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                  {Object.entries(compare.unique_skills).map(([role, skills]) => (
                    <Card key={role}>
                      <CardHeader title={`Only in ${role}`} subtitle="Not in the top list of the other selected roles" />
                      <div className="flex flex-wrap gap-1.5 px-4 py-3">
                        {skills.length === 0 && <p className="text-xs text-navy-400">Nothing unique.</p>}
                        {skills.map((skill) => (
                          <span key={skill.skill_name} className="chip">
                            {skill.skill_name} · {skill.frequency.toFixed(0)}%
                          </span>
                        ))}
                      </div>
                    </Card>
                  ))}
                </div>

                <div className="mt-4">
                  <Note>{compare.methodology}</Note>
                </div>

                <div className="mt-4 overflow-x-auto">
                  <Card>
                    <CardHeader title="Role summary" subtitle="Sample size and experience mix per role" />
                    <table className="w-full min-w-[520px]">
                      <thead>
                        <tr>
                          <th className="th">Role</th>
                          <th className="th text-right">Listings</th>
                          <th className="th">Experience mix</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/10">
                        {compare.roles.map((role) => (
                          <tr key={role.role_name}>
                            <td className="td font-medium text-white">{role.role_name}</td>
                            <td className="td text-right">{role.listing_count}</td>
                            <td className="td">
                              <div className="flex flex-wrap gap-1">
                                {role.experience_levels.map((level) => (
                                  <Badge key={level.name}>
                                    {level.name} {level.count}
                                  </Badge>
                                ))}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </Card>
                </div>
              </>
            )}
          </div>
        </>
      )}
    </div>
  )
}
