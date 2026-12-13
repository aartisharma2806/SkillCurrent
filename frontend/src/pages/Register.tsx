import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { LineChart } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { get, query } from '../lib/api'

const EXPERIENCE = [
  { value: 'intern', label: 'Intern / student' },
  { value: 'entry', label: 'Entry level (0-2 years)' },
  { value: 'mid', label: 'Mid level (3-4 years)' },
  { value: 'senior', label: 'Senior (5-7 years)' },
  { value: 'lead', label: 'Lead / manager' },
]

export default function Register() {
  const { user, register } = useAuth()
  const navigate = useNavigate()
  const [roles, setRoles] = useState<string[]>([])
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    experience_level: 'entry',
    preferred_role: '',
    preferred_location: '',
  })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    get<{ roles: string[] }>('/auth/register-options')
      .then((data) => setRoles(data.roles))
      .catch(() => setRoles([]))
  }, [])

  if (user) return <Navigate to="/" replace />

  const update = (key: string, value: string) => setForm((prev) => ({ ...prev, [key]: value }))

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await register({
        ...form,
        preferred_role: form.preferred_role || null,
        preferred_location: form.preferred_location || null,
      })
      navigate('/')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f7f9fc] px-4 py-10">
      <div className="w-full max-w-lg">
        <div className="mb-8 flex items-center justify-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-navy-900 text-white">
            <LineChart size={18} />
          </span>
          <span>
            <span className="block text-sm font-semibold text-navy-900">SkillCurrent</span>
            <span className="block text-[10px] uppercase tracking-widest text-navy-400">Career intelligence</span>
          </span>
        </div>

        <div className="card p-6 sm:p-8">
          <h1 className="text-xl font-semibold tracking-tight text-navy-900">Create your account</h1>
          <p className="mt-1 text-sm text-navy-500">
            Add your skills after sign-up to get a personal career gap analysis.
          </p>

          <form onSubmit={submit} className="mt-6 space-y-4">
            <label className="block">
              <span className="label">Full name</span>
              <input
                className="input"
                required
                minLength={2}
                value={form.name}
                onChange={(event) => update('name', event.target.value)}
                placeholder="Aarti Sharma"
              />
            </label>
            <label className="block">
              <span className="label">Email</span>
              <input
                className="input"
                type="email"
                required
                value={form.email}
                onChange={(event) => update('email', event.target.value)}
                placeholder="you@example.com"
              />
            </label>
            <label className="block">
              <span className="label">Password</span>
              <input
                className="input"
                type="password"
                required
                minLength={8}
                value={form.password}
                onChange={(event) => update('password', event.target.value)}
                placeholder="At least 8 characters, with a number"
              />
            </label>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="label">Experience level</span>
                <select
                  className="input"
                  value={form.experience_level}
                  onChange={(event) => update('experience_level', event.target.value)}
                >
                  {EXPERIENCE.map((level) => (
                    <option key={level.value} value={level.value}>
                      {level.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="label">Preferred role</span>
                <select
                  className="input"
                  value={form.preferred_role}
                  onChange={(event) => update('preferred_role', event.target.value)}
                >
                  <option value="">Choose later</option>
                  {roles.map((role) => (
                    <option key={role} value={role}>
                      {role}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block">
              <span className="label">Preferred location</span>
              <input
                className="input"
                value={form.preferred_location}
                onChange={(event) => update('preferred_location', event.target.value)}
                placeholder="Bengaluru, IN"
              />
            </label>

            {error && (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>
            )}

            <button className="btn-primary w-full" disabled={busy}>
              {busy ? 'Creating account…' : 'Create account'}
            </button>
          </form>

          <p className="mt-6 text-sm text-navy-500">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-teal-700 hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
