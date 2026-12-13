import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff, Lock, Mail, User } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { get } from '../lib/api'
import { AuthShell } from '../components/AuthShell'

const EXPERIENCE = [
  { value: 'intern', label: 'Intern / student' },
  { value: 'entry', label: 'Entry level (0-2 years)' },
  { value: 'mid', label: 'Mid level (3-4 years)' },
  { value: 'senior', label: 'Senior (5-7 years)' },
  { value: 'lead', label: 'Lead / manager' },
]

function passwordValid(value: string) {
  return value.length >= 8 && /\d/.test(value)
}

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
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    get<{ roles: string[] }>('/auth/register-options')
      .then((data) => setRoles(data.roles))
      .catch(() => setRoles([]))
  }, [])

  if (user) return <Navigate to="/dashboard" replace />

  const update = (key: string, value: string) => setForm((prev) => ({ ...prev, [key]: value }))

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!passwordValid(form.password)) {
      setError('Password must be at least 8 characters and include a number.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await register({
        ...form,
        preferred_role: form.preferred_role || null,
        preferred_location: form.preferred_location || null,
      })
      navigate('/dashboard')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="Add your skills after sign-up to get a personal career gap analysis."
      footer={
        <p className="mt-6 text-sm text-navy-500">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-brand-400 hover:underline">
            Sign in
          </Link>
        </p>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <label className="block">
          <span className="label">Full name</span>
          <div className="relative">
            <User size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-navy-300" />
            <input
              className="input pl-9"
              required
              minLength={2}
              value={form.name}
              onChange={(event) => update('name', event.target.value)}
              placeholder="Aarti Sharma"
            />
          </div>
        </label>
        <label className="block">
          <span className="label">Email</span>
          <div className="relative">
            <Mail size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-navy-300" />
            <input
              className="input pl-9"
              type="email"
              required
              value={form.email}
              onChange={(event) => update('email', event.target.value)}
              placeholder="you@example.com"
            />
          </div>
        </label>
        <label className="block">
          <span className="label">Password</span>
          <div className="relative">
            <Lock size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-navy-300" />
            <input
              className="input pl-9 pr-10"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={8}
              value={form.password}
              onChange={(event) => update('password', event.target.value)}
              placeholder="At least 8 characters, with a number"
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-navy-400 hover:bg-[#111D32]/5 hover:text-white"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
          <p className="mt-1 text-[11px] text-navy-400">Must be at least 8 characters and include a number.</p>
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
          <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">{error}</p>
        )}

        <button className="btn-primary w-full" disabled={busy}>
          {busy ? 'Creating account…' : 'Create account'}
          {!busy && <ArrowRight size={15} />}
        </button>
      </form>

      <p className="mt-6 text-xs text-navy-400">
        <Link to="/" className="hover:text-white hover:underline">
          ← Back to home
        </Link>
      </p>
    </AuthShell>
  )
}