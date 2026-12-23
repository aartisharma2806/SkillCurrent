import { useRef, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff, KeyRound, Lock, Mail } from 'lucide-react'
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
  const { user, login, sendOtp, verifyOtp } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [otpMode, setOtpMode] = useState(false)
  const [otpCode, setOtpCode] = useState('')
  const [info, setInfo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to="/dashboard" replace />

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setInfo(null)
    const normalized = email.trim()
    try {
      await login(normalized, password)
      navigate('/dashboard')
    } catch (err) {
      const apiErr = err as ApiError
      setError(apiErr.message || 'Sign in failed. Please try again.')
      if (apiErr.status === 403 && /verify/i.test(apiErr.message)) {
        setOtpMode(true)
      }
    } finally {
      setBusy(false)
    }
  }

  const handleSendOtp = async () => {
    const normalized = email.trim()
    if (!normalized) {
      setError('Enter your email address first.')
      return
    }
    setBusy(true)
    setError(null)
    setInfo(null)
    try {
      await sendOtp(normalized)
      setInfo(`Verification code sent to ${normalized}.`)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const handleVerifyOtp = async (event: React.FormEvent) => {
    event.preventDefault()
    const normalized = email.trim()
    setBusy(true)
    setError(null)
    setInfo(null)
    try {
      await verifyOtp(normalized, otpCode.trim())
      navigate('/dashboard')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (otpMode) {
    return (
      <AuthShell
        title="Verify your email"
        subtitle={`Enter the verification code sent to ${email.trim() || 'your inbox'} to finish signing in.`}
        footer={
          <button
            type="button"
            onClick={() => {
              setOtpMode(false)
              setError(null)
              setInfo(null)
            }}
            className="mx-auto block text-sm font-medium text-[#67E8F9] hover:text-white hover:underline underline-offset-2"
          >
            Back to sign in
          </button>
        }
      >
        <form onSubmit={handleVerifyOtp} className="space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">Verification code</span>
            <GlowField>
              <div className="relative">
                <KeyRound
                  size={15}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B]"
                  aria-hidden="true"
                />
                <input
                  className="auth-input pl-10 pr-4 tracking-[0.22em] tabular-nums"
                  type="text"
                  inputMode="numeric"
                  required
                  minLength={4}
                  maxLength={12}
                  value={otpCode}
                  onChange={(event) => setOtpCode(event.target.value)}
                  placeholder="123456"
                />
              </div>
            </GlowField>
          </label>

          {info && (
            <p className="rounded-xl border border-[#16C7D5]/35 bg-[#16C7D5]/10 px-3.5 py-2.5 text-[13px] text-[#CFFAFE]">
              {info}
            </p>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-rose-400/35 bg-rose-500/[0.12] px-3.5 py-2.5 text-[13px] text-rose-200"
            >
              {error}
            </p>
          )}

          <button type="submit" disabled={busy} className="auth-submit-btn group w-full">
            <span className="relative z-10 inline-flex items-center justify-center gap-2">
              {busy ? 'Verifying…' : 'Verify & sign in'}
              {!busy && <ArrowRight size={16} aria-hidden="true" />}
            </span>
            <span aria-hidden="true" className="auth-bottom-gradient" />
            <span aria-hidden="true" className="auth-bottom-blur" />
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={handleSendOtp}
            className="w-full text-center text-xs font-medium text-[#94A3B8] transition hover:text-[#67E8F9] disabled:opacity-50"
          >
            Send a new code
          </button>
        </form>
      </AuthShell>
    )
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

        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">Password</span>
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
        </label>

        {error && (
          <p
            role="alert"
            className="rounded-xl border border-rose-400/35 bg-rose-500/[0.12] px-3.5 py-2.5 text-[13px] text-rose-200"
          >
            {error}
          </p>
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
