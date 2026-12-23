import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, Compass, Database, ShieldCheck, TrendingDown, TrendingUp } from 'lucide-react'
import { Brand } from '../components/Brand'
import { CountUp } from '../components/CountUp'
import { LiquidGlassButton } from '../components/LiquidGlassButton'
import { RelayField } from '../components/RelayField'
import {
  HorizonDivider,
  PerspectiveReveal,
  ScrollProgressRail,
  ScrollReveal,
} from '../components/ScrollEffects'
import {
  CareerParallaxShowcase,
  HeroParallaxShowcase,
  RoadmapStagePreview,
} from '../components/LandingVisuals'
import { useAuth } from '../lib/auth'
import { get } from '../lib/api'
import type { PublicStats } from '../lib/types'
import { useAsync } from '../lib/useAsync'

export default function Landing() {
  const { user } = useAuth()
  const stats = useAsync<PublicStats>(() => get('/public/stats'), [])
  const summary = stats.data?.summary ?? null
  const startHref = user ? '/dashboard' : '/register'
  const startLabel = user ? 'Open dashboard' : 'Get started'

  const topSkills = (stats.data?.top_skills ?? []).slice(0, 4)
  const maxSkillPct = Math.max(1, ...topSkills.map((s) => s.demand_percentage))
  const categories = (stats.data?.categories ?? []).slice(0, 4)
  const maxCatCount = Math.max(1, ...categories.map((c) => c.count))
  const emerging = (stats.data?.emerging ?? []).slice(0, 3)

  return (
    <div className="min-h-screen overflow-x-clip bg-[#07111F] text-[#94A3B8]">
      {/* Sticky dark-glass navigation + Resend scroll progress beam */}
      <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#07111F]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-[1200px] items-center gap-3 px-4 sm:gap-6 sm:px-6">
          <Brand to="/" size="md" invert />

          <nav className="ml-4 hidden items-center gap-6 text-[13.5px] font-medium text-[#CBD5E1] md:flex" aria-label="Main">
            <a href="#platform" className="whitespace-nowrap transition-colors hover:text-white">
              Platform
            </a>
            <a href="#analyze" className="whitespace-nowrap transition-colors hover:text-white">
              Gap analysis
            </a>
            <Link to="/jobs" className="whitespace-nowrap transition-colors hover:text-white">
              Jobs
            </Link>
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
            {user ? (
              <LiquidGlassButton to="/dashboard" size="sm">
                Dashboard
              </LiquidGlassButton>
            ) : (
              <>
                <Link
                  to="/login"
                  className="whitespace-nowrap rounded-lg px-2.5 py-2 text-[13.5px] font-medium text-[#CBD5E1] transition-colors hover:bg-white/[0.07] hover:text-white sm:px-3"
                >
                  Sign in
                </Link>
                <LiquidGlassButton to="/register" size="sm">
                  Get started
                </LiquidGlassButton>
              </>
            )}
          </div>
        </div>
        <ScrollProgressRail />
      </header>

      <main>
        {/* 1. Hero + Integrated Compact Live Stats Bar */}
        <section className="relative overflow-hidden bg-[#07111F]">
          <RelayField />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 -top-40 h-[540px] bg-[radial-gradient(ellipse_62%_55%_at_50%_18%,rgba(8,126,131,0.34),rgba(22,199,213,0.08)_48%,transparent_75%)]"
          />

          <div className="relative z-10 mx-auto w-full max-w-[1200px] px-4 pb-12 pt-10 sm:px-6 lg:pb-14 lg:pt-14">
            <div className="grid items-center gap-10 lg:grid-cols-[1.02fr_1fr] lg:gap-12">
              <div className="animate-in">
                <p className="inline-flex items-center gap-2 rounded-full border border-white/[0.14] bg-white/[0.045] px-3 py-1 text-xs font-medium text-[#E2E8F0] backdrop-blur-sm">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#16C7D5]" aria-hidden="true" />
                  Career intelligence for students
                </p>

                <h1 className="ts-title mt-5 text-[34px] leading-[1.06] tracking-[-0.03em] text-white sm:text-[48px] lg:text-[54px]">
                  Discover the skills your next role demands.
                </h1>

                <p className="mt-4 max-w-[46ch] text-[15.5px] leading-[1.65] text-[#A8B4C6] sm:text-[17px]">
                  Compare your skills against real job listings, rank what is missing, and follow an ordered learning roadmap.
                </p>

                <div className="mt-7 flex flex-wrap items-center gap-3.5">
                  <LiquidGlassButton to={startHref} size="lg" variant="primary">
                    {startLabel}
                    <ArrowRight size={16} aria-hidden="true" />
                  </LiquidGlassButton>
                  <LiquidGlassButton href="#analyze" size="lg" variant="glass">
                    Try gap preview
                  </LiquidGlassButton>
                </div>
              </div>

              <PerspectiveReveal tiltDeg={10} initialScale={0.96}>
                <HeroParallaxShowcase stats={stats.data} loading={stats.loading} error={stats.error} />
              </PerspectiveReveal>
            </div>

            {/* Compact live statistics strip anchored inside the opening band */}
            <div
              className="mt-12 overflow-hidden rounded-xl border border-white/[0.09] bg-[#0B1426]/85 backdrop-blur-sm"
              aria-label="Dataset statistics"
            >
              <div className="grid grid-cols-2 gap-px bg-white/[0.08] md:grid-cols-4">
                <div className="bg-[#0B1426] px-5 py-4 sm:py-5">
                  <p className="text-[26px] font-semibold leading-none tracking-[-0.02em] text-white sm:text-[30px]">
                    <CountUp value={summary?.total_listings} />
                  </p>
                  <p className="mt-1.5 text-xs text-[#94A3B8]">Listings analysed</p>
                </div>
                <div className="bg-[#0B1426] px-5 py-4 sm:py-5">
                  <p className="text-[26px] font-semibold leading-none tracking-[-0.02em] text-[#67E8F9] sm:text-[30px]">
                    <CountUp value={summary?.unique_skills} />
                  </p>
                  <p className="mt-1.5 text-xs text-[#94A3B8]">Unique skills</p>
                </div>
                <div className="bg-[#0B1426] px-5 py-4 sm:py-5">
                  <p className="text-[26px] font-semibold leading-none tracking-[-0.02em] text-white sm:text-[30px]">
                    <CountUp value={summary?.roles_analysed} />
                  </p>
                  <p className="mt-1.5 text-xs text-[#94A3B8]">Career roles</p>
                </div>
                <div className="bg-[#0B1426] px-5 py-4 sm:py-5">
                  <p className="text-[26px] font-semibold leading-none tracking-[-0.02em] text-white sm:text-[30px]">
                    <CountUp value={summary?.avg_skills_per_listing} decimals={1} />
                  </p>
                  <p className="mt-1.5 text-xs text-[#94A3B8]">Avg skills / listing</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] px-5 py-2.5 text-[11.5px] text-[#94A3B8]">
                <span>
                  {stats.error
                    ? 'Live dataset figures unavailable.'
                    : summary
                      ? `${summary.sample_listings.toLocaleString()} labelled synthetic sample · ${summary.real_listings.toLocaleString()} imported listings`
                      : 'Loading dataset figures…'}
                </span>
                {summary?.earliest_listing && (
                  <span className="tabular-nums">
                    {summary.earliest_listing} – {summary.latest_listing}
                  </span>
                )}
              </div>
            </div>
          </div>
        </section>

        <HorizonDivider />

        {/* 2. One focused workflow: Discover · Analyze · Develop (replaces redundant How It Works + Emerging bands) */}
        <section id="platform" className="relative scroll-mt-16 overflow-hidden bg-[#0B1426]">
          <div className="mx-auto w-full max-w-[1200px] px-4 py-14 sm:px-6 sm:py-16">
            <ScrollReveal blur yOffset={20}>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#67E8F9]">How it works</p>
                  <h2 className="ts-title mt-2 text-[28px] leading-[1.14] tracking-[-0.025em] text-white sm:text-[36px]">
                    Three steps from job data to study plan.
                  </h2>
                </div>
                <p className="max-w-sm text-sm text-[#94A3B8]">
                  Every tool reads from the same dataset—no guesswork, no hidden scoring.
                </p>
              </div>
            </ScrollReveal>

            <div className="mt-9 grid gap-px border border-white/[0.1] bg-white/[0.1] lg:grid-cols-3">
              {/* Discover */}
              <ScrollReveal delayMs={0} yOffset={22} className="bg-[#07111F]">
                <article className="flex h-full flex-col p-6">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[17px] font-semibold text-white">Discover</h3>
                    <span className="text-xs font-semibold text-[#67E8F9] tabular-nums">01</span>
                  </div>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#94A3B8]">
                    See top demanded skills and rising movers across stored job listings.
                  </p>

                  <div className="flex-1 pb-4">
                    <ul className="mt-5 space-y-2.5 border-t border-white/[0.08] pt-4">
                      {topSkills.map((skill, idx) => (
                        <li key={skill.skill_name} className="grid grid-cols-[96px_minmax(0,1fr)_38px] items-center gap-2.5">
                          <span className="truncate text-[13px] font-medium text-[#E2E8F0]">{skill.skill_name}</span>
                          <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.09]">
                            <div
                              className={`h-full rounded-full ${
                                idx === 0 ? 'bg-gradient-to-r from-[#087E83] to-[#16C7D5]' : 'bg-white/40'
                              }`}
                              style={{ width: `${Math.max(6, (skill.demand_percentage / maxSkillPct) * 100)}%` }}
                            />
                          </div>
                          <span className="text-right text-xs font-semibold text-white tabular-nums">
                            {skill.demand_percentage.toFixed(0)}%
                          </span>
                        </li>
                      ))}
                    </ul>

                    {emerging.length > 0 && (
                      <div className="mt-4 flex flex-wrap gap-1.5 border-t border-white/[0.07] pt-3">
                        {emerging.map((item) => {
                          const rising = item.change_pp >= 0
                          return (
                            <span
                              key={item.skill_name}
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium tabular-nums ${
                                rising
                                  ? 'border-[#16C7D5]/25 bg-[#16C7D5]/10 text-[#67E8F9]'
                                  : 'border-rose-400/25 bg-rose-400/10 text-rose-200'
                              }`}
                            >
                              {rising ? <TrendingUp size={10} aria-hidden="true" /> : <TrendingDown size={10} aria-hidden="true" />}
                              {item.skill_name} {rising ? '+' : ''}
                              {item.change_pp.toFixed(1)} pp
                            </span>
                          )
                        })}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-x-4 gap-y-1.5 border-t border-white/[0.08] pt-4 text-[12.5px] font-medium text-[#67E8F9]">
                    <Link to="/jobs" className="inline-flex items-center gap-0.5 hover:text-white hover:underline underline-offset-2">
                      Jobs <ArrowUpRight size={12} aria-hidden="true" />
                    </Link>
                    <Link to="/demand" className="inline-flex items-center gap-0.5 hover:text-white hover:underline underline-offset-2">
                      Demand <ArrowUpRight size={12} aria-hidden="true" />
                    </Link>
                    <Link to="/emerging" className="inline-flex items-center gap-0.5 hover:text-white hover:underline underline-offset-2">
                      Emerging <ArrowUpRight size={12} aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              </ScrollReveal>

              {/* Analyze */}
              <ScrollReveal delayMs={90} yOffset={22} className="bg-[#07111F]">
                <article className="flex h-full flex-col p-6">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[17px] font-semibold text-white">Analyze</h3>
                    <span className="text-xs font-semibold text-[#67E8F9] tabular-nums">02</span>
                  </div>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#94A3B8]">
                    Compare up to four roles and map how skills pair together across posts.
                  </p>

                  <ul className="mt-5 flex-1 space-y-2.5 border-t border-white/[0.08] pb-4 pt-4">
                    {categories.map((cat) => (
                      <li key={cat.name} className="grid grid-cols-[120px_minmax(0,1fr)_34px] items-center gap-2.5">
                        <span className="truncate text-[13px] font-medium text-[#E2E8F0]">{cat.name}</span>
                        <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.09]">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#087E83] to-[#16C7D5]"
                            style={{ width: `${Math.max(8, (cat.count / maxCatCount) * 100)}%` }}
                          />
                        </div>
                        <span className="text-right text-xs font-semibold text-white tabular-nums">{cat.count}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="flex flex-wrap gap-x-4 gap-y-1.5 border-t border-white/[0.08] pt-4 text-[12.5px] font-medium text-[#67E8F9]">
                    <Link to="/relationships" className="inline-flex items-center gap-0.5 hover:text-white hover:underline underline-offset-2">
                      Relationships <ArrowUpRight size={12} aria-hidden="true" />
                    </Link>
                    <Link to="/career" className="inline-flex items-center gap-0.5 hover:text-white hover:underline underline-offset-2">
                      Gap analysis <ArrowUpRight size={12} aria-hidden="true" />
                    </Link>
                    <Link to="/roles" className="inline-flex items-center gap-0.5 hover:text-white hover:underline underline-offset-2">
                      Roles <ArrowUpRight size={12} aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              </ScrollReveal>

              {/* Develop */}
              <ScrollReveal delayMs={180} yOffset={22} className="bg-[#07111F]">
                <article className="flex h-full flex-col p-6">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[17px] font-semibold text-white">Develop</h3>
                    <span className="text-xs font-semibold text-[#67E8F9] tabular-nums">03</span>
                  </div>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#94A3B8]">
                    Turn ranked gaps into an ordered roadmap with study hours and saved progress.
                  </p>

                  <div className="mt-5 flex-1 border-t border-white/[0.08] pb-4 pt-4">
                    <RoadmapStagePreview />
                  </div>

                  <div className="flex flex-wrap gap-x-4 gap-y-1.5 border-t border-white/[0.08] pt-4 text-[12.5px] font-medium text-[#67E8F9]">
                    <Link to="/planner" className="inline-flex items-center gap-0.5 hover:text-white hover:underline underline-offset-2">
                      Roadmap <ArrowUpRight size={12} aria-hidden="true" />
                    </Link>
                    <Link to="/plans" className="inline-flex items-center gap-0.5 hover:text-white hover:underline underline-offset-2">
                      Saved plans <ArrowUpRight size={12} aria-hidden="true" />
                    </Link>
                    <Link to="/sources" className="inline-flex items-center gap-0.5 hover:text-white hover:underline underline-offset-2">
                      Data sources <ArrowUpRight size={12} aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              </ScrollReveal>
            </div>
          </div>
        </section>

        <HorizonDivider />

        {/* 3. Interactive Career Analysis Showcase — Resend 3D Perspective Unfold + Osmo Parallax */}
        <section id="analyze" className="relative scroll-mt-16 overflow-hidden bg-[#07111F]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 top-10 h-80 w-80 rounded-full bg-[#087E83]/22 blur-3xl"
          />
          <div className="relative z-10 mx-auto w-full max-w-[1200px] px-4 py-14 sm:px-6 sm:py-16">
            <ScrollReveal blur yOffset={20}>
              <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#67E8F9]">Career analysis</p>
                  <h2 className="ts-title mt-2 text-[28px] leading-[1.14] tracking-[-0.025em] text-white sm:text-[36px]">
                    Know what you cover, and what comes next.
                  </h2>
                </div>
                <LiquidGlassButton to="/career" variant="glass" size="md">
                  Open career analysis
                  <ArrowRight size={15} aria-hidden="true" />
                </LiquidGlassButton>
              </div>
            </ScrollReveal>

            <PerspectiveReveal tiltDeg={18} initialScale={0.93}>
              <CareerParallaxShowcase />
            </PerspectiveReveal>
          </div>
        </section>

        <HorizonDivider />

        {/* 4. Compact Trust Row + Final Liquid Glass CTA */}
        <section className="relative overflow-hidden bg-[#0B1426]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-64 bg-[radial-gradient(ellipse_52%_70%_at_50%_100%,rgba(8,126,131,0.3),transparent_72%)]"
          />
          <div className="relative z-10 mx-auto w-full max-w-[1200px] px-4 py-14 sm:px-6 sm:py-16">
            <ScrollReveal yOffset={16}>
              <div className="grid gap-5 border-b border-white/[0.08] pb-10 text-[13px] md:grid-cols-3 md:gap-8">
                <div className="flex items-start gap-2.5">
                  <Database size={16} className="mt-0.5 shrink-0 text-[#16C7D5]" aria-hidden="true" />
                  <p className="leading-relaxed text-[#94A3B8]">
                    <strong className="font-semibold text-white">Labelled sources.</strong> Synthetic sample rows and imported CSV/API listings stay separated.
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <Compass size={16} className="mt-0.5 shrink-0 text-[#16C7D5]" aria-hidden="true" />
                  <p className="leading-relaxed text-[#94A3B8]">
                    <strong className="font-semibold text-white">Honest match score.</strong> Compares self-assessed proficiency against stored listings—not hiring odds.
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <ShieldCheck size={16} className="mt-0.5 shrink-0 text-[#16C7D5]" aria-hidden="true" />
                  <p className="leading-relaxed text-[#94A3B8]">
                    <strong className="font-semibold text-white">No scraping.</strong> Runs only on starter samples, uploaded CSVs, and permitted adapters.
                  </p>
                </div>
              </div>
            </ScrollReveal>

            <ScrollReveal blur yOffset={20} delayMs={80}>
              <div className="pt-12 text-center">
                <h2 className="ts-title mx-auto max-w-xl text-[28px] leading-[1.1] tracking-[-0.025em] text-white sm:text-[40px]">
                  Build your roadmap from real skill gaps.
                </h2>
                <div className="mt-7 flex flex-wrap items-center justify-center gap-3.5">
                  <LiquidGlassButton to={startHref} size="lg" variant="primary">
                    {startLabel}
                    <ArrowRight size={16} aria-hidden="true" />
                  </LiquidGlassButton>
                  {!user && (
                    <LiquidGlassButton to="/login" size="lg" variant="glass">
                      Sign in
                    </LiquidGlassButton>
                  )}
                </div>
              </div>
            </ScrollReveal>
          </div>
        </section>
      </main>

      {/* Compact footer preserving every route */}
      <footer className="border-t border-white/[0.08] bg-[#050C17] text-[12.5px] text-[#94A3B8]">
        <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-4 py-8 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Brand to="/" size="sm" invert />
            <span className="text-[#64748B]">© {new Date().getFullYear()} SkillCurrent</span>
          </div>

          <nav className="flex flex-wrap gap-x-5 gap-y-2" aria-label="Footer">
            <Link to="/jobs" className="hover:text-white">Jobs</Link>
            <Link to="/demand" className="hover:text-white">Demand</Link>
            <Link to="/emerging" className="hover:text-white">Emerging</Link>
            <Link to="/relationships" className="hover:text-white">Relationships</Link>
            <Link to="/career" className="hover:text-white">Career analysis</Link>
            <Link to="/roles" className="hover:text-white">Roles</Link>
            <Link to="/planner" className="hover:text-white">Roadmap</Link>
            <Link to="/plans" className="hover:text-white">Plans</Link>
            <Link to="/sources" className="hover:text-white">Sources</Link>
          </nav>
        </div>
      </footer>
    </div>
  )
}
