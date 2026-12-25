import { useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react'
import { ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'
import { AuthShell } from '../components/AuthShell'

/** Input wrapper with cursor-tracking cyan border glow from modern-animated-sign-in. */
function GlowField({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current
    if (!el || e.pointerType !== 'mouse') return
    const rect = el.getBoundingClientRect()
    el.style.setProperty('--gx', `${e.clientX - rect.left}px`)
    el.style.setProperty('--gy', `${e.clientY - rect.top}px`)
  }
  return (
    <div ref={ref} onPointerMove={handleMove} className="auth-glow-field rounded-xl p-[1px]">
      {children}
    </div>
  )
}

export default function Login() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const redirectState = location.state as { from?: { pathname?: string } } | null
  const redirectTo = redirectState?.from?.pathname || '/dashboard'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [needsVerification, setNeedsVerification] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (user && user.email_verified !== false) return <Navigate to={redirectTo} replace />

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setNeedsVerification(false)
    const normalized = email.trim()
    try {
      await login(normalized, password)
      navigate(redirectTo, { replace: true })
    } catch (err) {
      const apiErr = err as ApiError
      setError(apiErr.message || 'Sign in failed. Please try again.')
      if (apiErr.status === 403 && /verify/i.test(apiErr.message)) {
        setNeedsVerification(true)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title="Sign in to SkillCurrent"
      subtitle="Pick up where you left off: your skills, your gaps, and your learning roadmap."
      footer={
        <p className="text-center text-sm text-[#94A3B8]">
          New to SkillCurrent?{' '}
          <Link to="/register" className="font-semibold text-[#67E8F9] hover:text-white hover:underline underline-offset-2">
            Create an account
          </Link>
        </p>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">Email</span>
          <GlowField>
            <div className="relative">
              <Mail
                size={15}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B]"
                aria-hidden="true"
              />
              <input
                className="auth-input pl-10 pr-4"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
              />
            </div>
          </GlowField>
        </label>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#CBD5E1]">Password</span>
            <Link
              to="/forgot-password"
              className="text-xs font-medium text-[#67E8F9] hover:text-white hover:underline underline-offset-2"
            >
              Forgot password?
            </Link>
          </div>
          <GlowField>
            <div className="relative">
              <Lock
                size={15}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B]"
                aria-hidden="true"
              />
              <input
                className="auth-input pl-10 pr-11"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Enter your password"
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#94A3B8] transition hover:bg-white/10 hover:text-white"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </GlowField>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-400/35 bg-rose-500/[0.12] px-3.5 py-2.5 text-[13px] text-rose-200"
          >
            <p>{error}</p>
            {needsVerification && (
              <Link
                to="/verify-email"
                state={{ email: email.trim().toLowerCase(), from: redirectState?.from }}
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#67E8F9] hover:text-white hover:underline underline-offset-2"
              >
                Enter verification code or resend OTP
                <ArrowRight size={13} aria-hidden="true" />
              </Link>
            )}
          </div>
        )}

        <button type="submit" disabled={busy} className="auth-submit-btn group w-full">
          <span className="relative z-10 inline-flex items-center justify-center gap-2">
            {busy ? 'Signing in…' : 'Sign in'}
            {!busy && (
              <ArrowRight
                size={16}
                className="transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            )}
          </span>
          <span aria-hidden="true" className="auth-bottom-gradient" />
          <span aria-hidden="true" className="auth-bottom-blur" />
        </button>
      </form>
    </AuthShell>
  )
}
