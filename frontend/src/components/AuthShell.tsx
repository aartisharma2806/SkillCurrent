import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Brand } from './Brand'
import { TechOrbitDisplay } from './TechOrbitDisplay'

/**
 * Split dark-mode authentication shell modeled on @arunachalam's
 * `modern-animated-sign-in` (21st.dev):
 * - Left: Ripple + TechOrbitDisplay revolving SkillCurrent skills
 * - Right: AuthTabs (Sign in / Create account) + smooth dark form pane
 */
export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string
  subtitle: string
  children: ReactNode
  footer?: ReactNode
}) {
  const location = useLocation()
  const isLogin = location.pathname === '/login'
  const isRegister = location.pathname === '/register'
  const showTabs = isLogin || isRegister

  return (
    <div className="min-h-screen bg-[#07111F] text-white lg:grid lg:grid-cols-[1.05fr_0.95fr]">
      {/* Left: Ripple + Orbiting Skill Ecosystem */}
      <aside className="relative hidden border-r border-white/[0.08] lg:block">
        <div className="absolute left-7 top-6 z-20">
          <Brand size="md" invert />
        </div>
        <TechOrbitDisplay />
      </aside>

      {/* Right: AuthTabs + Form */}
      <div className="relative flex min-h-screen flex-col bg-[#07111F] px-5 py-6 sm:px-10 lg:px-14">
        {/* Subtle right-panel radial depth */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_50%_at_50%_0%,rgba(8,126,131,0.16),transparent_65%)]"
        />

        <header className="relative z-10 flex items-center justify-between gap-4">
          <div className="lg:hidden">
            <Brand size="md" invert />
          </div>
          <Link
            to="/"
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-[#CBD5E1] transition hover:border-white/25 hover:bg-white/[0.08] hover:text-white"
          >
            <ArrowLeft size={13} aria-hidden="true" /> Home
          </Link>
        </header>

        <main className="relative z-10 mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center py-8 sm:py-10">
          {showTabs && (
            <nav
              aria-label="Authentication mode"
              className="mb-7 grid grid-cols-2 rounded-xl border border-white/[0.08] bg-[#0B1426] p-1"
            >
              <Link
                to="/login"
                className={`rounded-lg py-2 text-center text-[13px] font-semibold transition-all duration-200 ${
                  isLogin
                    ? 'bg-[#122238] text-white shadow-[0_1px_0_rgba(255,255,255,0.1)_inset,0_6px_16px_-8px_rgba(0,0,0,0.65)] ring-1 ring-[#16C7D5]/30'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
                aria-current={isLogin ? 'page' : undefined}
              >
                Sign in
              </Link>
              <Link
                to="/register"
                className={`rounded-lg py-2 text-center text-[13px] font-semibold transition-all duration-200 ${
                  isRegister
                    ? 'bg-[#122238] text-white shadow-[0_1px_0_rgba(255,255,255,0.1)_inset,0_6px_16px_-8px_rgba(0,0,0,0.65)] ring-1 ring-[#16C7D5]/30'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
                aria-current={isRegister ? 'page' : undefined}
              >
                Create account
              </Link>
            </nav>
          )}

          <div className="animate-in">
            <h1 className="ts-title text-[28px] leading-[1.14] tracking-[-0.025em] text-white sm:text-[31px]">
              {title}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#94A3B8]">{subtitle}</p>

            <div className="mt-7">{children}</div>

            {footer && <div className="mt-6 border-t border-white/[0.08] pt-5">{footer}</div>}
          </div>
        </main>
      </div>
    </div>
  )
}
