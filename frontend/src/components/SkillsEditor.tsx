import { useMemo, useState } from 'react'
import { Plus, Search, Trash2 } from 'lucide-react'
import { del, get, patch, post } from '../lib/api'
import type { SkillCatalogueItem, UserSkill } from '../lib/types'
import { useAsync } from '../lib/useAsync'
import { ErrorNote, Spinner } from './ui'

const PROFICIENCIES = ['beginner', 'intermediate', 'advanced', 'expert']

export function SkillsEditor({
  skills,
  onChange,
}: {
  skills: UserSkill[]
  onChange: (skills: UserSkill[]) => void
}) {
  const [queryText, setQueryText] = useState('')
  const [proficiency, setProficiency] = useState('intermediate')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const catalogue = useAsync<{ items: SkillCatalogueItem[] }>(() => get('/skills?limit=500'), [])
  const ownedIds = useMemo(() => new Set(skills.map((skill) => skill.skill_id)), [skills])

  const matches = useMemo(() => {
    const items = catalogue.data?.items ?? []
    const term = queryText.trim().toLowerCase()
    if (!term) return []
    return items
      .filter(
        (item) =>
          !ownedIds.has(item.id) &&
          (item.canonical_name.toLowerCase().includes(term) ||
            item.aliases.some((alias) => alias.toLowerCase().includes(term))),
      )
      .slice(0, 8)
  }, [catalogue.data, queryText, ownedIds])

  const add = async (skillId: number) => {
    setBusy(true)
    setError(null)
    try {
      const result = await post<UserSkill[]>('/profile/skills', { skill_id: skillId, proficiency })
      onChange(result)
      setQueryText('')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const update = async (skillId: number, value: string) => {
    setError(null)
    try {
      const result = await patch<UserSkill[]>(`/profile/skills/${skillId}`, {
        skill_id: skillId,
        proficiency: value,
      })
      onChange(result)
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const remove = async (skillId: number) => {
    setError(null)
    try {
      const result = await del<UserSkill[]>(`/profile/skills/${skillId}`)
      onChange(result)
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const strongCount = skills.filter((skill) => skill.proficiency === 'advanced' || skill.proficiency === 'expert').length

  return (
    <div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-[180px] flex-1">
          <span className="label">Add a skill</span>
          <div className="relative">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
            <input
              className="input pl-8"
              value={queryText}
              onChange={(event) => setQueryText(event.target.value)}
              placeholder="Search Python, React, SQL…"
            />
          </div>
        </label>
        <label className="w-[138px]">
          <span className="label">Level</span>
          <select
            className="input capitalize"
            value={proficiency}
            onChange={(event) => setProficiency(event.target.value)}
          >
            {PROFICIENCIES.map((level) => (
              <option key={level} value={level} className="capitalize">
                {level}
              </option>
            ))}
          </select>
        </label>
      </div>

      {queryText.trim() && (
        <div className="mt-2 overflow-hidden rounded-lg border border-line bg-surface shadow-raised">
          {catalogue.loading ? (
            <Spinner label="Searching catalogue" />
          ) : matches.length === 0 ? (
            <p className="px-3.5 py-2.5 text-xs text-ink-muted">No matching skill found. Try another name or alias.</p>
          ) : (
            <ul className="divide-y divide-line-subtle">
              {matches.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => add(item.id)}
                    className="flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left transition-colors hover:bg-subtle disabled:opacity-50"
                  >
                    <span className="min-w-0 truncate">
                      <span className="text-sm font-medium text-ink">{item.canonical_name}</span>
                      <span className="ml-2 text-xs text-ink-muted">{item.category}</span>
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-accent">
                      <Plus size={14} /> Add
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="mt-3">
        <ErrorNote error={error} />
      </div>

      <div className="mt-2 divide-y divide-line-subtle overflow-hidden rounded-lg border border-line bg-surface">
        {skills.length === 0 ? (
          <p className="px-4 py-7 text-center text-[13px] text-ink-muted">
            No skills added yet. Search above to list the skills you already know.
          </p>
        ) : (
          skills.map((skill) => (
            <div key={skill.skill_id} className="flex items-center gap-2.5 px-3.5 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink">{skill.skill_name}</p>
                <p className="truncate text-xs text-ink-muted">{skill.category}</p>
              </div>
              <select
                className="input h-8 w-[124px] py-0 text-xs capitalize"
                value={skill.proficiency}
                onChange={(event) => update(skill.skill_id, event.target.value)}
                aria-label={`Proficiency for ${skill.skill_name}`}
              >
                {PROFICIENCIES.map((level) => (
                  <option key={level} value={level} className="capitalize">
                    {level}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => remove(skill.skill_id)}
                className="rounded-md p-1.5 text-ink-faint transition hover:bg-status-neg-soft hover:text-status-neg-ink"
                aria-label={`Remove ${skill.skill_name}`}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))
        )}
      </div>

      {skills.length > 0 && (
        <p className="mt-2.5 text-xs text-ink-muted tabular-nums">
          {skills.length} {skills.length === 1 ? 'skill' : 'skills'} saved · {strongCount} advanced or expert
        </p>
      )}
    </div>
  )
}
