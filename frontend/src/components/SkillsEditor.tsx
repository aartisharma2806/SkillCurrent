import { useMemo, useState } from 'react'
import { Plus, Search, Trash2 } from 'lucide-react'
import { del, get, patch, post } from '../lib/api'
import type { SkillCatalogueItem, UserSkill } from '../lib/types'
import { useAsync } from '../lib/useAsync'
import { Badge, ErrorNote, Spinner } from './ui'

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
  const ownedIds = new Set(skills.map((skill) => skill.skill_id))

  const matches = useMemo(() => {
    const items = catalogue.data?.items ?? []
    const term = queryText.trim().toLowerCase()
    if (!term) return items.filter((item) => !ownedIds.has(item.id)).slice(0, 8)
    return items
      .filter(
        (item) =>
          !ownedIds.has(item.id) &&
          (item.canonical_name.toLowerCase().includes(term) ||
            item.aliases.some((alias) => alias.includes(term))),
      )
      .slice(0, 8)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalogue.data, queryText, skills])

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

  return (
    <div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-[180px] flex-1">
          <span className="label">Add a skill</span>
          <div className="relative">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-navy-300" />
            <input
              className="input pl-8"
              value={queryText}
              onChange={(event) => setQueryText(event.target.value)}
              placeholder="Search the skill catalogue"
            />
          </div>
        </label>
        <label className="min-w-[130px]">
          <span className="label">Proficiency</span>
          <select className="input" value={proficiency} onChange={(event) => setProficiency(event.target.value)}>
            {PROFICIENCIES.map((level) => (
              <option key={level} value={level} className="capitalize">
                {level}
              </option>
            ))}
          </select>
        </label>
      </div>

      {queryText && (
        <div className="mt-2 overflow-hidden rounded-lg border border-navy-100">
          {catalogue.loading ? (
            <Spinner label="Loading catalogue" />
          ) : matches.length === 0 ? (
            <p className="px-3 py-2 text-xs text-navy-400">No matching skill. Try another name or alias.</p>
          ) : (
            matches.map((item) => (
              <button
                key={item.id}
                disabled={busy}
                onClick={() => add(item.id)}
                className="flex w-full items-center justify-between gap-2 border-b border-navy-50 px-3 py-2 text-left last:border-0 hover:bg-navy-50/70"
              >
                <span>
                  <span className="text-sm font-medium text-navy-800">{item.canonical_name}</span>
                  <span className="ml-2 text-[11px] text-navy-400">{item.category}</span>
                </span>
                <Plus size={14} className="text-teal-600" />
              </button>
            ))
          )}
        </div>
      )}

      <ErrorNote error={error} />

      <div className="mt-3 space-y-1.5">
        {skills.length === 0 && (
          <p className="rounded-lg border border-dashed border-navy-200 px-3 py-6 text-center text-xs text-navy-400">
            No skills yet. Add the skills you already have to get an accurate gap analysis.
          </p>
        )}
        {skills.map((skill) => (
          <div key={skill.skill_id} className="flex items-center gap-2 rounded-lg border border-navy-100 px-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-navy-800">{skill.skill_name}</p>
              <p className="text-[11px] text-navy-400">{skill.category}</p>
            </div>
            <select
              className="input h-8 w-[130px] py-0 text-xs capitalize"
              value={skill.proficiency}
              onChange={(event) => update(skill.skill_id, event.target.value)}
            >
              {PROFICIENCIES.map((level) => (
                <option key={level} value={level} className="capitalize">
                  {level}
                </option>
              ))}
            </select>
            <button
              onClick={() => remove(skill.skill_id)}
              className="rounded-md p-1.5 text-navy-300 hover:bg-rose-50 hover:text-rose-600"
              aria-label={`Remove ${skill.skill_name}`}
            >
              <Trash2 size={14} />
            </button>
          </div>
        ))}
      </div>

      {skills.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1">
          <Badge tone="teal">{skills.length} skills in profile</Badge>
          <Badge>
            {skills.filter((skill) => ['advanced', 'expert'].includes(skill.proficiency)).length} strong
          </Badge>
        </div>
      )}
    </div>
  )
}
