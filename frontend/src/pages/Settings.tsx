import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { get, patch, post } from '../lib/api'
import type { RoleOverview, UserSkill } from '../lib/types'
import { useAsync } from '../lib/useAsync'
import { useAuth } from '../lib/auth'
import { SkillsEditor } from '../components/SkillsEditor'
import { Badge, Card, CardHeader, ErrorNote, PageHeader, Spinner } from '../components/ui'

const EXPERIENCE = ['intern', 'entry', 'mid', 'senior', 'lead']

export default function SettingsPage() {
  const { user, setUser, logout } = useAuth()
  const profile = useAsync<UserSkill[]>(() => get('/profile/skills'), [])
  const roles = useAsync<{ roles: RoleOverview[] }>(() => get('/roles'), [])
  const [skills, setSkills] = useState<UserSkill[]>([])
  const [form, setForm] = useState({
    name: '',
    experience_level: 'entry',
    education: '',
    preferred_role: '',
    preferred_location: '',
    career_goals: '',
  })
  const [passwords, setPasswords] = useState({ current_password: '', new_password: '' })
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (profile.data) setSkills(profile.data)
  }, [profile.data])

  useEffect(() => {
    if (user) {
      setForm({
        name: user.name,
        experience_level: user.experience_level,
        education: user.education ?? '',
        preferred_role: user.preferred_role ?? '',
        preferred_location: user.preferred_location ?? '',
        career_goals: user.career_goals ?? '',
      })
    }
  }, [user])

  const saveProfile = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const updated = await patch<typeof user>('/auth/me', {
        ...form,
        preferred_role: form.preferred_role || null,
        preferred_location: form.preferred_location || null,
        education: form.education || null,
        career_goals: form.career_goals || null,
      })
      setUser(updated)
      setMessage('Profile saved.')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const changePassword = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await post('/auth/password', passwords)
      setPasswords({ current_password: '', new_password: '' })
      setMessage('Password updated.')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="animate-in">
      <PageHeader
        title="Profile & settings"
        description="Your profile and saved skills power every gap analysis and roadmap recommendation."
        actions={
          <Link to="/sources" className="btn-secondary">
            Data sources
          </Link>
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

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Card className="overflow-hidden">
          <CardHeader
            title="Profile preferences"
            subtitle="Saved to your account"
            action={<Badge tone="teal">{user?.role}</Badge>}
          />
          <form onSubmit={saveProfile} className="space-y-4 p-5">
            <label className="block">
              <span className="label">Full name</span>
              <input
                className="input"
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                required
              />
            </label>
            <label className="block">
              <span className="label">Email</span>
              <input className="input" value={user?.email ?? ''} disabled />
            </label>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <label className="block">
                <span className="label">Experience level</span>
                <select
                  className="input capitalize"
                  value={form.experience_level}
                  onChange={(event) => setForm({ ...form, experience_level: event.target.value })}
                >
                  {EXPERIENCE.map((level) => (
                    <option key={level} value={level} className="capitalize">
                      {level}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="label">Education</span>
                <input
                  className="input"
                  value={form.education}
                  onChange={(event) => setForm({ ...form, education: event.target.value })}
                  placeholder="B.Tech Computer Science"
                />
              </label>
            </div>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <label className="block">
                <span className="label">Preferred role</span>
                <select
                  className="input"
                  value={form.preferred_role}
                  onChange={(event) => setForm({ ...form, preferred_role: event.target.value })}
                >
                  <option value="">Not set</option>
                  {roles.data?.roles.map((role) => (
                    <option key={role.role_name} value={role.role_name}>
                      {role.role_name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="label">Preferred location</span>
                <input
                  className="input"
                  value={form.preferred_location}
                  onChange={(event) => setForm({ ...form, preferred_location: event.target.value })}
                  placeholder="Bengaluru, IN"
                />
              </label>
            </div>
            <label className="block">
              <span className="label">Career goals</span>
              <textarea
                className="input min-h-[84px] py-2"
                value={form.career_goals}
                onChange={(event) => setForm({ ...form, career_goals: event.target.value })}
                placeholder="What role or area do you want to reach next?"
              />
            </label>
            <button className="ts-button" disabled={busy}>
              {busy ? 'Saving…' : 'Save profile'}
            </button>
          </form>
        </Card>

        <div className="space-y-5">
          <Card className="overflow-hidden">
            <CardHeader title="My skills" subtitle="Add, adjust proficiency, or remove saved skills" />
            <div className="p-5">
              {profile.loading && skills.length === 0 ? (
                <Spinner label="Loading skills" />
              ) : (
                <SkillsEditor skills={skills} onChange={setSkills} />
              )}
            </div>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader title="Password & session" subtitle="At least 8 characters including a number" />
            <form onSubmit={changePassword} className="space-y-4 p-5">
              <label className="block">
                <span className="label">Current password</span>
                <input
                  className="input"
                  type="password"
                  value={passwords.current_password}
                  onChange={(event) => setPasswords({ ...passwords, current_password: event.target.value })}
                  required
                />
              </label>
              <label className="block">
                <span className="label">New password</span>
                <input
                  className="input"
                  type="password"
                  value={passwords.new_password}
                  onChange={(event) => setPasswords({ ...passwords, new_password: event.target.value })}
                  required
                  minLength={8}
                />
              </label>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button className="btn-secondary" disabled={busy}>
                  Update password
                </button>
                <button
                  type="button"
                  className="text-xs font-semibold text-status-neg-ink hover:underline underline-offset-2"
                  onClick={logout}
                >
                  Sign out
                </button>
              </div>
            </form>
          </Card>
        </div>
      </div>
    </div>
  )
}
