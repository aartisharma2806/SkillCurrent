import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Mail, RefreshCw } from 'lucide-react'
import { AuthShell } from '../components/AuthShell'
import { OtpInput } from '../components/OtpInput'
import { useAuth } from '../lib/auth'
import { getPendingEmail, setPendingEmail } from '../lib/authStorage'
import { maskEmail } from '../lib/emailMask'

const COOLDOWN_SECONDS = 60
const COOLDOWN_KEY = 'skillcurrent.otp_cooldown_until'

function getRemainingCooldown(): number {
  try {
    const until = Number(sessionStorage.getItem(COOLDOWN_KEY) ?? '0')
    if (!Number.isFinite(until)) return 0
    return Math.max(0, Math.ceil((until - Date.now()) / 1000))
  } catch {
    return 0
  }
}

function startCooldownStorage(seconds = COOLDOWN_SECONDS) {
  try {
    sessionStorage.setItem(COOLDOWN_KEY, String(Date.now() + seconds * 1000))
  } catch {
    // Ignore storage errors.
  }
}

export default function VerifyEmail() {
  const { user, verifyOtp, resendSignupOtp } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const state = location.state as { email?: string; from?: { pathname?: string }; justSent?: boolean } | null

  const initialEmail = (state?.email || getPendingEmail()).trim().toLowerCase()
  const redirectTo = state?.from?.pathname || '/dashboard'

  const [email, setEmail] = useState(initialEmail)
  const [editingEmail, setEditingEmail] = useState(!initialEmail)
  const [otp, setOtp] = useState('')
  const [cooldown, setCooldown] = useState(() => {
    const existing = getRemainingCooldown()
    if (existing > 0) return existing
    if (state?.justSent) {
      startCooldownStorage()
      return COOLDOWN_SECONDS
    }
    return 0
  })
  const [busy, setBusy] = useState(false)
  const [resending, setResending] = useState(false)
  const [success, setSuccess] = useState<string | null>(
    state?.justSent && initialEmail
      ? `We sent a 6-digit verification code to ${maskEmail(initialEmail)}.`
      : null,
  )
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (cooldown <= 0) return
    const id = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(id)
  }, [cooldown])

  if (user && user.email_verified !== false) {
    return <Navigate to={redirectTo} replace />
  }

  const submitVerify = async (codeOverride?: string) => {
    const targetEmail = email.trim().toLowerCase()
    const code = (codeOverride ?? otp).replace(/\D/g, '')
    if (!targetEmail) {
      setEditingEmail(true)
      setError('Enter the email address you registered with.')
      return
    }
    if (code.length !== 6) {
      setError('Enter all 6 digits from your verification email.')
      return
    }
    setBusy(true)
    setError(null)
    setSuccess(null)
    try {
      setPendingEmail(targetEmail)
      await verifyOtp(targetEmail, code)
      setSuccess('Email verified. Redirecting to your dashboard…')
      navigate(redirectTo, { replace: true })
    } catch (err) {
      setError((err as Error).message || 'Invalid or expired verification code.')
    } finally {
      setBusy(false)
    }
  }

  const handleResend = async () => {
    const targetEmail = email.trim().toLowerCase()
    if (!targetEmail) {
      setEditingEmail(true)
      setError('Enter your email address first.')
      return
    }
    if (cooldown > 0) return
    setResending(true)
    setError(null)
    setSuccess(null)
    try {
      setPendingEmail(targetEmail)
      await resendSignupOtp(targetEmail)
      startCooldownStorage()
      setCooldown(COOLDOWN_SECONDS)
      setOtp('')
      setEditingEmail(false)
      setSuccess(`A new 6-digit verification code was sent to ${maskEmail(targetEmail)}.`)
    } catch (err) {
      setError((err as Error).message || 'Could not resend verification code.')
    } finally {
      setResending(false)
    }
  }

  return (
    <AuthShell
      title="Verify your email"
      subtitle="Enter the 6-digit verification code sent to your email."
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#94A3B8]">
          <button
            type="button"
            onClick={() => {
              setEditingEmail((v) => !v)
              setError(null)
            }}
            className="font-medium text-[#CBD5E1] hover:text-white hover:underline underline-offset-2"
          >
            {editingEmail ? 'Hide email field' : 'Use a different email'}
          </button>
          <Link to="/login" className="font-medium text-[#67E8F9] hover:text-white hover:underline underline-offset-2">
            Back to sign in
          </Link>
        </div>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void submitVerify()
        }}
        className="space-y-5"
      >
        {!editingEmail && email ? (
          <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.1] bg-[#0B1426] px-3.5 py-2.5 text-[13px]">
            <Mail size={15} className="shrink-0 text-[#16C7D5]" aria-hidden="true" />
            <span className="text-[#94A3B8]">Sent to</span>
            <span className="truncate font-semibold text-white">{maskEmail(email)}</span>
          </div>
        ) : (
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">Registered email</span>
            <div className="auth-glow-field rounded-xl p-[1px]">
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
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                />
              </div>
            </div>
          </label>
        )}

        <div>
          <span className="mb-2 block text-xs font-medium text-[#CBD5E1]">6-digit code</span>
          <OtpInput
            value={otp}
            onChange={(val) => {
              setOtp(val)
              if (error) setError(null)
            }}
            onComplete={(val) => {
              if (!busy) void submitVerify(val)
            }}
            disabled={busy}
          />
          <p className="mt-2 text-[11.5px] text-[#7C8DA6]">
            Tip: you can paste the full 6-digit code directly into the first box.
          </p>
        </div>

        {success && (
          <p
            role="status"
            className="flex items-start gap-2 rounded-xl border border-[#16C7D5]/35 bg-[#16C7D5]/10 px-3.5 py-2.5 text-[13px] text-[#CFFAFE]"
          >
            <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[#16C7D5]" aria-hidden="true" />
            <span>{success}</span>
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

        <button type="submit" disabled={busy || otp.length !== 6} className="auth-submit-btn group w-full">
          <span className="relative z-10 inline-flex items-center justify-center gap-2">
            {busy ? 'Verifying…' : 'Verify email'}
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

        <div className="flex items-center justify-center gap-2 text-xs text-[#94A3B8]">
          <span>Didn’t receive a code?</span>
          <button
            type="button"
            disabled={resending || cooldown > 0}
            onClick={() => void handleResend()}
            className="inline-flex items-center gap-1 font-semibold text-[#67E8F9] transition hover:text-white disabled:cursor-not-allowed disabled:text-[#64748B]"
          >
            <RefreshCw size={12} className={resending ? 'animate-spin' : ''} aria-hidden="true" />
            {resending
              ? 'Sending…'
              : cooldown > 0
                ? `Resend OTP in ${cooldown}s`
                : 'Resend OTP'}
          </button>
        </div>
      </form>
    </AuthShell>
  )
}
