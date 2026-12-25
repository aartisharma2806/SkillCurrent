import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Eye, EyeOff, Lock, Mail } from 'lucide-react'
import { AuthShell } from '../components/AuthShell'
import { OtpInput } from '../components/OtpInput'
import { useAuth } from '../lib/auth'
import { getResetEmail } from '../lib/authStorage'
import { maskEmail } from '../lib/emailMask'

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

export default function ResetPassword() {
  const { verifyRecoveryOtp, updatePassword, hasRecoverySession } = useAuth()
  const location = useLocation()
  const state = location.state as { email?: string } | null

  const [email, setEmail] = useState((state?.email || getResetEmail()).trim().toLowerCase())
  const [otp, setOtp] = useState('')
  const [verified, setVerified] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    // Support Supabase recovery magic-link redirect returning an active session.
    void hasRecoverySession().then((active) => {
      if (active) setVerified(true)
    })
  }, [hasRecoverySession])

  const submitRecoveryOtp = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!email.trim()) {
      setError('Enter the email address for your account.')
      return
    }
    if (otp.length !== 6) {
      setError('Enter the 6-digit password reset code.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await verifyRecoveryOtp(email.trim(), otp)
      setVerified(true)
    } catch (err) {
      setError((err as Error).message || 'Invalid or expired password reset code.')
    } finally {
      setBusy(false)
    }
  }

  const submitNewPassword = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!passwordValid(newPassword)) {
      setError('Password must be at least 8 characters and include a letter and a number.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await updatePassword(newPassword)
      setDone(true)
    } catch (err) {
      setError((err as Error).message || 'Could not update password.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title={done ? 'Password updated' : verified ? 'Set a new password' : 'Verify reset code'}
      subtitle={
        done
          ? 'Your password has been changed. Sign in with your new password.'
          : verified
            ? 'Choose a strong password for your SkillCurrent account.'
            : 'Enter the 6-digit password reset code sent to your email.'
      }
      footer={
        <p className="text-center text-sm text-[#94A3B8]">
          <Link to="/login" className="font-semibold text-[#67E8F9] hover:text-white hover:underline underline-offset-2">
            Back to sign in
          </Link>
        </p>
      }
    >
      {done ? (
        <div className="space-y-5">
          <p
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-[#16C7D5]/35 bg-[#16C7D5]/10 px-4 py-3 text-[13px] text-[#CFFAFE]"
          >
            <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[#16C7D5]" aria-hidden="true" />
            <span>Your password was updated securely and previous sessions were cleared.</span>
          </p>
          <Link to="/login" className="auth-submit-btn w-full">
            Sign in with new password
          </Link>
        </div>
      ) : !verified ? (
        <form onSubmit={submitRecoveryOtp} className="space-y-5">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
              {email ? `Email (${maskEmail(email)})` : 'Account email'}
            </span>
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
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                />
              </div>
            </GlowField>
          </label>

          <div>
            <span className="mb-2 block text-xs font-medium text-[#CBD5E1]">Password reset code</span>
            <OtpInput value={otp} onChange={setOtp} disabled={busy} />
          </div>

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
              {busy ? 'Verifying…' : 'Continue'}
              {!busy && <ArrowRight size={16} aria-hidden="true" />}
            </span>
            <span aria-hidden="true" className="auth-bottom-gradient" />
            <span aria-hidden="true" className="auth-bottom-blur" />
          </button>

          <p className="text-center text-xs text-[#94A3B8]">
            Need a new reset code?{' '}
            <Link to="/forgot-password" className="font-medium text-[#67E8F9] hover:text-white hover:underline underline-offset-2">
              Request again
            </Link>
          </p>
        </form>
      ) : (
        <form onSubmit={submitNewPassword} className="space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">New password</span>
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
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  placeholder="8+ characters, letter & number"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#94A3B8] transition hover:bg-white/10 hover:text-white"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </GlowField>
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">Confirm new password</span>
            <GlowField>
              <div className="relative">
                <Lock
                  size={15}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B]"
                  aria-hidden="true"
                />
                <input
                  className="auth-input pl-10 pr-4"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Re-enter password"
                />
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
              {busy ? 'Updating…' : 'Update password'}
              {!busy && <ArrowRight size={16} aria-hidden="true" />}
            </span>
            <span aria-hidden="true" className="auth-bottom-gradient" />
            <span aria-hidden="true" className="auth-bottom-blur" />
          </button>
        </form>
      )}
    </AuthShell>
  )
}
