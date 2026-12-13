import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ArrowRight, LineChart, Lock, Mail, ShieldCheck, Sparkles, TrendingUp } from 'lucide-react'
import { useAuth } from '../lib/auth'

export default function Login() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to="/" replace />

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await login(email, password)
      navigate('/')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-16">
        <div className="mx-auto w-full max-w-sm">
          <Link to="/login" className="mb-10 flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-navy-900 text-white">
              <LineChart size={18} />
            </span>
            <span>
              <span className="block text-sm font-semibold text-navy-900">SkillCurrent</span>
              <span className="block text-[10px] uppercase tracking-widest text-navy-400">
                Career intelligence
              </span>
            </span>
          </Link>

          <h1 className="text-2xl font-semibold tracking-tight text-navy-900">Sign in</h1>
          <p className="mt-1 text-sm text-navy-500">
            Understand skills. Discover demand. Build your future.
          </p>

          <form onSubmit={submit} className="mt-7 space-y-4">
            <label className="block">
              <span className="label">Email</span>
              <div className="relative">
                <Mail size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-navy-300" />
                <input
                  className="input pl-9"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                />
              </div>
            </label>
            <label className="block">
              <span className="label">Password</span>
              <div className="relative">
                <Lock size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-navy-300" />
                <input
                  className="input pl-9"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Your password"
                />
              </div>
            </label>

            {error && (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>
            )}

            <button className="btn-primary w-full" disabled={busy}>
              {busy ? 'Signing in…' : 'Sign in'}
              {!busy && <ArrowRight size={15} />}
            </button>
          </form>

          <p className="mt-6 text-sm text-navy-500">
            New to SkillCurrent?{' '}
            <Link to="/register" className="font-semibold text-teal-700 hover:underline">
              Create an account
            </Link>
          </p>

        </div>
      </div>

      <div className="relative hidden overflow-hidden bg-navy-950 px-12 py-16 text-white lg:flex lg:flex-col lg:justify-center">
        <div className="absolute -right-24 top-10 h-72 w-72 rounded-full bg-teal-500/10 blur-3xl" />
        <div className="absolute bottom-0 left-0 h-72 w-72 rounded-full bg-sky-500/10 blur-3xl" />
        <div className="relative max-w-md">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-300">Skill demand intelligence</p>
          <h2 className="mt-4 text-3xl font-semibold leading-tight tracking-tight">
            Evidence-backed guidance from real job listing data.
          </h2>
          <ul className="mt-8 space-y-4 text-sm text-navy-200">
            <li className="flex gap-3">
              <Sparkles size={17} className="mt-0.5 shrink-0 text-teal-300" />
              NLP extraction turns job descriptions into a normalised skill catalogue.
            </li>
            <li className="flex gap-3">
              <TrendingUp size={17} className="mt-0.5 shrink-0 text-teal-300" />
              Demand, growth and co-occurrence are computed from the listings you store.
            </li>
            <li className="flex gap-3">
              <ShieldCheck size={17} className="mt-0.5 shrink-0 text-teal-300" />
              Every result shows its sample size, sources and limits.
            </li>
          </ul>
        </div>
      </div>
    </div>
  )
}
