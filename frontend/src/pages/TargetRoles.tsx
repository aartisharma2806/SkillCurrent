import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { GitCompareArrows, Users } from 'lucide-react'
import { get, query } from '../lib/api'
import type { Comparison, RoleOverview } from '../lib/types'
import { useAsync } from '../lib/useAsync'
import { Badge, Card, CardHeader, EmptyState, ErrorNote, Note, PageHeader, ProgressBar, Spinner } from '../components/ui'
import { axisProps, gridProps } from '../lib/charts'
import { CAREER_TABS, SectionTabs } from '../components/SectionTabs'
import { AnimatedCard } from '../components/AnimatedCard'

const COMPARE_COLORS = ['#0B6B6B', '#3E4C5E', '#858E9B', '#B86D0B']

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
      current.includes(name)
        ? current.filter((item) => item !== name)
        : current.length >= 4
          ? current
          : [...current, name],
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
        title="Target roles"
        description="Inspect top skill requirements per role and compare up to four roles side by side."
        actions={
          <button
            type="button"
            className="ts-button"
            onClick={runCompare}
            disabled={busy || selected.length < 2}
          >
            <GitCompareArrows size={15} /> {busy ? 'Comparing…' : `Compare ${selected.length} roles`}
          </button>
        }
      />

      <ErrorNote error={error} onRetry={runCompare} />

      {roles.loading && !roles.data ? (
        <Spinner label="Loading roles" />
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <span className="mr-1 text-xs font-medium text-ink-muted">Select 2–4 roles:</span>
            {roles.data?.roles.map((role) => {
              const active = selected.includes(role.role_name)
              return (
                <button
                  key={role.role_name}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggle(role.role_name)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'border-ink bg-ink text-white'
                      : 'border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink'
                  }`}
                >
                  {role.role_name}
                </button>
              )
            })}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {roles.data?.roles.map((role, idx) => (
              <AnimatedCard key={role.role_name} as="div" index={idx} className="h-full !p-0">
                <div className="flex items-start justify-between gap-2 border-b border-line-subtle px-5 py-3.5">
                  <div>
                    <h2 className="text-[14.5px] font-semibold text-ink transition-colors group-hover:text-accent">
                      {role.role_name}
                    </h2>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-ink-muted tabular-nums">
                      <Users size={12} /> {role.listing_count} listings
                    </p>
                  </div>
                  <Link
                    to="/career"
                    className="text-xs font-semibold text-accent hover:underline underline-offset-2"
                  >
                    Gap check
                  </Link>
                </div>
                <div className="flex-1 space-y-2 px-5 py-4">
                  {role.top_skills.slice(0, 6).map((skill) => (
                    <div
                      key={skill.skill_id}
                      className="grid grid-cols-[minmax(84px,118px)_minmax(0,1fr)_36px] items-center gap-2.5"
                    >
                      <span className="truncate text-[13px] text-ink">{skill.skill_name}</span>
                      <ProgressBar value={skill.frequency} height="h-1.5" />
                      <span className="text-right text-xs text-ink-muted tabular-nums">
                        {skill.frequency.toFixed(0)}%
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-auto flex flex-wrap gap-1.5 border-t border-line-subtle bg-canvas/50 px-5 py-2.5">
                  {role.experience_levels.slice(0, 4).map((level) => (
                    <span key={level.name} className="chip tabular-nums">
                      {level.name}: {level.count}
                    </span>
                  ))}
                </div>
              </AnimatedCard>
            ))}
          </div>

          <div className="mt-6">
            {!compare ? (
              <Card>
                <EmptyState
                  title="Compare selected roles"
                  description="Pick between two and four roles above and select Compare to see shared skills, role-specific requirements, and experience mixes."
                />
              </Card>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  <Card className="overflow-hidden">
                    <CardHeader title="Shared requirements" subtitle="Skills appearing across all selected roles" />
                    <div className="max-h-80 overflow-x-auto overflow-y-auto">
                      <table className="w-full min-w-[420px] border-collapse">
                        <thead className="sticky top-0 border-b border-line bg-surface">
                          <tr>
                            <th className="th">Skill</th>
                            {compare.roles.map((role) => (
                              <th key={role.role_name} className="th text-right">{role.role_name}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line-subtle">
                          {compare.shared_skills.map((skill) => (
                            <tr key={skill.skill_name}>
                              <td className="td font-semibold text-ink">{skill.skill_name}</td>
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
                        <p className="px-5 py-8 text-center text-xs text-ink-muted">
                          No requirement appears in every selected role’s top list.
                        </p>
                      )}
                    </div>
                  </Card>

                  <Card className="overflow-hidden">
                    <CardHeader title="Demand comparison" subtitle="Requirement share across selected roles" />
                    <div className="h-80 px-2 py-3">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={compareChart} margin={{ top: 4, right: 10, left: -16, bottom: 42 }}>
                          <CartesianGrid {...gridProps} vertical={false} />
                          <XAxis
                            dataKey="name"
                            tick={{ fill: '#47505C', fontSize: 10 }}
                            axisLine={{ stroke: '#DFE3E8' }}
                            tickLine={false}
                            interval={0}
                            angle={-24}
                            textAnchor="end"
                          />
                          <YAxis unit="%" {...axisProps} />
                          <Tooltip formatter={(value: number) => `${Number(value).toFixed(1)}%`} />
                          {compare.roles.map((role, index) => (
                            <Bar
                              key={role.role_name}
                              dataKey={role.role_name}
                              fill={COMPARE_COLORS[index % COMPARE_COLORS.length]}
                              radius={[3, 3, 0, 0]}
                              barSize={12}
                            />
                          ))}
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </Card>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {Object.entries(compare.unique_skills).map(([role, skills]) => (
                    <Card key={role} className="overflow-hidden">
                      <CardHeader title={`Unique to ${role}`} subtitle="Absent from the other selected roles’ top lists" />
                      <div className="flex flex-wrap gap-1.5 px-5 py-4">
                        {skills.length === 0 && <p className="text-xs text-ink-muted">No unique skills.</p>}
                        {skills.map((skill) => (
                          <span key={skill.skill_name} className="chip tabular-nums">
                            {skill.skill_name} · {skill.frequency.toFixed(0)}%
                          </span>
                        ))}
                      </div>
                    </Card>
                  ))}
                </div>

                <Note>{compare.methodology}</Note>

                <Card className="overflow-hidden">
                  <CardHeader title="Role summary" subtitle="Sample size and experience mix" />
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[520px] border-collapse">
                      <thead>
                        <tr>
                          <th className="th">Role</th>
                          <th className="th text-right">Listings</th>
                          <th className="th">Experience mix</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line-subtle">
                        {compare.roles.map((role) => (
                          <tr key={role.role_name}>
                            <td className="td font-semibold text-ink">{role.role_name}</td>
                            <td className="td text-right">{role.listing_count}</td>
                            <td className="td">
                              <div className="flex flex-wrap gap-1.5">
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
                  </div>
                </Card>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
