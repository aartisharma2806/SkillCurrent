import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff, KeyRound, Lock, Mail, User } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { get } from '../lib/api'
import { AuthShell } from '../components/AuthShell'

const EXPERIENCE = [
  { value: 'intern', label: 'Intern / student' },
  { value: 'entry', label: 'Entry level (0–2 years)' },
  { value: 'mid', label: 'Mid level (3–4 years)' },
  { value: 'senior', label: 'Senior (5–7 years)' },
  { value: 'lead', label: 'Lead / manager' },
]

function passwordValid(value: string) {
  return value.length >= 8 && /[A-Za-z]/.test(value) && /\d/.test(value)
}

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

export default function Register() {
  const { user, register, sendOtp, verifyOtp } = useAuth()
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
  const [otpEmail, setOtpEmail] = useState<string | null>(null)
  const [otpCode, setOtpCode] = useState('')
  const [info, setInfo] = useState<string | null>(null)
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
      setError('Password must be at least 8 characters and include a letter and a number.')
      return
    }
    setBusy(true)
    setError(null)
    setInfo(null)
    try {
      const result = await register({
        ...form,
        email: form.email.trim(),
        preferred_role: form.preferred_role || null,
        preferred_location: form.preferred_location || null,
      })
      if (result.requiresOtp) {
        setOtpEmail(result.email)
        setInfo(
          result.otpSent
            ? `We sent a verification code to ${result.email}.`
            : 'Request a verification code below to confirm your email.',
        )
        return
      }
      navigate('/dashboard')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const handleVerifyOtp = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!otpEmail) return
    setBusy(true)
    setError(null)
    setInfo(null)
    try {
      await verifyOtp(otpEmail, otpCode.trim())
      navigate('/dashboard')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const handleResendOtp = async () => {
    if (!otpEmail) return
    setBusy(true)
    setError(null)
    setInfo(null)
    try {
      await sendOtp(otpEmail)
      setInfo(`A new verification code was sent to ${otpEmail}.`)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (otpEmail) {
    return (
      <AuthShell
        title="Verify your email"
        subtitle={`Enter the one-time code sent to ${otpEmail} to activate your SkillCurrent account.`}
        footer={
          <p className="text-center text-sm text-[#94A3B8]">
            Already verified?{' '}
            <Link to="/login" className="font-semibold text-[#67E8F9] hover:text-white hover:underline underline-offset-2">
              Sign in
            </Link>
          </p>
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
              {busy ? 'Verifying…' : 'Verify & continue'}
              {!busy && <ArrowRight size={16} aria-hidden="true" />}
            </span>
            <span aria-hidden="true" className="auth-bottom-gradient" />
            <span aria-hidden="true" className="auth-bottom-blur" />
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={handleResendOtp}
            className="w-full text-center text-xs font-medium text-[#94A3B8] transition hover:text-[#67E8F9] disabled:opacity-50"
          >
            Resend code
          </button>
        </form>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      title="Create account"
      subtitle="Add your skills after sign-up to compare them against job listings."
      footer={
        <p className="text-center text-sm text-[#94A3B8]">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-[#67E8F9] hover:text-white hover:underline underline-offset-2">
            Sign in
          </Link>
        </p>
      }
    >
      <form onSubmit={submit} className="space-y-3.5">
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">Full name</span>
          <GlowField>
            <div className="relative">
              <User
                size={15}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B]"
                aria-hidden="true"
              />
              <input
                className="auth-input pl-10 pr-4"
                required
                minLength={2}
                value={form.name}
                onChange={(event) => update('name', event.target.value)}
                placeholder="Aarti Sharma"
              />
            </div>
          </GlowField>
        </label>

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
                value={form.email}
                onChange={(event) => update('email', event.target.value)}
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
                minLength={8}
                value={form.password}
                onChange={(event) => update('password', event.target.value)}
                placeholder="8+ characters, letter & number"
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
          <p className="mt-1 text-[11.5px] text-[#7C8DA6]">Use at least 8 characters including a letter and a number.</p>
        </label>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">Experience</span>
            <GlowField>
              <select
                className="auth-input px-3"
                value={form.experience_level}
                onChange={(event) => update('experience_level', event.target.value)}
              >
                {EXPERIENCE.map((level) => (
                  <option key={level.value} value={level.value} className="bg-[#0B1426] text-white">
                    {level.label}
                  </option>
                ))}
              </select>
            </GlowField>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">Target role</span>
            <GlowField>
              <select
                className="auth-input px-3"
                value={form.preferred_role}
                onChange={(event) => update('preferred_role', event.target.value)}
              >
                <option value="" className="bg-[#0B1426] text-white">Choose later</option>
                {roles.map((role) => (
                  <option key={role} value={role} className="bg-[#0B1426] text-white">
                    {role}
                  </option>
                ))}
              </select>
            </GlowField>
          </label>
        </div>

        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">Preferred location</span>
          <GlowField>
            <input
              className="auth-input px-3.5"
              value={form.preferred_location}
              onChange={(event) => update('preferred_location', event.target.value)}
              placeholder="Bengaluru, IN"
            />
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
            {busy ? 'Creating account…' : 'Create account'}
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
