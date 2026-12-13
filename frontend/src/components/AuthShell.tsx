import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ShieldCheck, Sparkles, TrendingUp } from 'lucide-react'
import { Brand } from './Brand'
import { SkillConstellation } from './Visuals'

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
  return (
    <div className="min-h-screen bg-[#0B1426] lg:grid lg:grid-cols-[1.02fr_0.98fr]">
      <main className="flex min-h-screen flex-col px-5 py-7 sm:px-10 lg:px-14">
        <div className="flex items-center justify-between">
          <Brand size="lg" />
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-semibold text-navy-200 transition hover:border-brand-500/50 hover:text-white"
          >
            <ArrowLeft size={12} /> Home
          </Link>
        </div>

        <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center py-10">
          <p className="eyebrow mb-2">Career intelligence for students</p>
          <h1 className="text-[28px] font-semibold leading-tight text-white">{title}</h1>
          <p className="mt-2 text-sm leading-relaxed text-navy-300">{subtitle}</p>
          <div className="mt-7">{children}</div>
          {footer}
        </div>
      </main>

      <aside className="relative hidden overflow-hidden bg-[#0E1829] lg:flex lg:flex-col lg:justify-between lg:px-12 lg:py-12">
        <div className="absolute inset-0 surface-dots opacity-[0.22]" />
        <div className="absolute -right-20 top-10 h-72 w-72 rounded-full bg-brand-500/20 blur-3xl" />
        <div className="absolute -bottom-16 -left-10 h-72 w-72 rounded-full bg-teal-500/15 blur-3xl" />

        <div className="relative">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-cyanx/30 bg-cyanx/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-cyanx">
            <Sparkles size={11} /> Built for students
          </span>
          <h2 className="mt-5 max-w-md text-[30px] font-semibold leading-[1.15] tracking-tight text-white">
            A clear path from your current skills to your first tech role.
          </h2>
          <ul className="mt-8 space-y-4 text-[13px] leading-relaxed text-navy-200">
            <li className="flex gap-3">
              <TrendingUp size={16} className="mt-0.5 shrink-0 text-cyanx" />
              See the skills that real job listings ask for, with the sample size behind every number.
            </li>
            <li className="flex gap-3">
              <Sparkles size={16} className="mt-0.5 shrink-0 text-cyanx" />
              Compare your profile with a target role and get a learning order, not just a list.
            </li>
            <li className="flex gap-3">
              <ShieldCheck size={16} className="mt-0.5 shrink-0 text-cyanx" />
              Sample and imported listings are labelled, so you always know what the evidence is.
            </li>
          </ul>
        </div>

        <div className="relative mt-10">
          <SkillConstellation className="h-[220px]" />
          <p className="mt-3 text-center text-[10px] text-navy-400">Example skill graph from the SkillCurrent interface</p>
        </div>
      </aside>
    </div>
  )
}
