import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Mail } from 'lucide-react'
import { AuthShell } from '../components/AuthShell'
import { useAuth } from '../lib/auth'
import { maskEmail } from '../lib/emailMask'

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

export default function ForgotPassword() {
  const { requestPasswordReset } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const normalized = email.trim().toLowerCase()
    setBusy(true)
    setError(null)
    try {
      await requestPasswordReset(normalized)
      setSentTo(normalized)
    } catch (err) {
      setError((err as Error).message || 'Could not send password reset code.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter your account email and we will send a separate password-reset code."
      footer={
        <p className="text-center text-sm text-[#94A3B8]">
          Remembered your password?{' '}
          <Link to="/login" className="font-semibold text-[#67E8F9] hover:text-white hover:underline underline-offset-2">
            Back to sign in
          </Link>
        </p>
      }
    >
      {sentTo ? (
        <div className="space-y-5">
          <p
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-[#16C7D5]/35 bg-[#16C7D5]/10 px-4 py-3 text-[13px] leading-relaxed text-[#CFFAFE]"
          >
            <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[#16C7D5]" aria-hidden="true" />
            <span>
              If an account exists for <strong>{maskEmail(sentTo)}</strong>, we sent a 6-digit password reset code. This is separate from signup verification.
            </span>
          </p>
          <button
            type="button"
            onClick={() => navigate('/reset-password', { state: { email: sentTo } })}
            className="auth-submit-btn group w-full"
          >
            <span className="relative z-10 inline-flex items-center justify-center gap-2">
              Enter reset code
              <ArrowRight size={16} aria-hidden="true" />
            </span>
            <span aria-hidden="true" className="auth-bottom-gradient" />
            <span aria-hidden="true" className="auth-bottom-blur" />
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">Account email</span>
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
              {busy ? 'Sending code…' : 'Send reset code'}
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
