import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight } from 'lucide-react'
import { Brand } from '../components/Brand'
import { CipherReveal } from '../components/CipherReveal'
import { CountUp } from '../components/CountUp'
import { ElasticLettering } from '../components/ElasticLettering'
import { LightDroplets } from '../components/LightDroplets'
import { LiquidGlassButton } from '../components/LiquidGlassButton'
import { RandomLetterSwap } from '../components/RandomLetterSwap'
import { RelayField } from '../components/RelayField'
import {
  HorizonDivider,
  PerspectiveReveal,
  ScrollProgressRail,
  ScrollReveal,
} from '../components/ScrollEffects'
import TextScrollReveal from '../components/ScrollReveal'
import {
  CareerParallaxShowcase,
  HeroParallaxShowcase,
} from '../components/LandingVisuals'
import { useAuth } from '../lib/auth'
import { get } from '../lib/api'
import type { PublicStats } from '../lib/types'
import { useAsync } from '../lib/useAsync'

const WORKFLOW_STEPS = [
  {
    index: '01',
    title: 'Discover',
    description: 'Read real skill demand and rising shifts across stored job listings.',
    links: [
      { to: '/jobs', label: 'Jobs' },
      { to: '/demand', label: 'Demand' },
      { to: '/emerging', label: 'Emerging' },
    ],
  },
  {
    index: '02',
    title: 'Analyze',
    description: 'Compare target roles and measure exactly which required skills are missing.',
    links: [
      { to: '/relationships', label: 'Relationships' },
      { to: '/career', label: 'Gap analysis' },
      { to: '/roles', label: 'Roles' },
    ],
  },
  {
    index: '03',
    title: 'Develop',
    description: 'Turn ranked gaps into an ordered study roadmap with saved progress.',
    links: [
      { to: '/planner', label: 'Roadmap' },
      { to: '/plans', label: 'Saved plans' },
      { to: '/sources', label: 'Sources' },
    ],
  },
]

export default function Landing() {
  const { user } = useAuth()
  const stats = useAsync<PublicStats>(() => get('/public/stats'), [])
  const statsReload = stats.reload
  const retryCountRef = useRef(0)
  useEffect(() => {
    if (stats.data) {
      retryCountRef.current = 0
    }
  }, [stats.data])
  useEffect(() => {
    if (!stats.error) return
    const onOnline = () => {
      retryCountRef.current = 0
      statsReload()
    }
    window.addEventListener('online', onOnline)
    let timer: number | undefined
    if (retryCountRef.current < 3) {
      retryCountRef.current += 1
      timer = window.setTimeout(statsReload, 10_000)
    }
    return () => {
      window.removeEventListener('online', onOnline)
      if (timer !== undefined) window.clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stats.error])
  const summary = stats.data?.summary ?? null
  const startHref = user ? '/dashboard' : '/register'
  const startLabel = user ? 'Open dashboard' : 'Get started'

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#07111F] text-[#94A3B8]">
      {/* Fixed full-page ambient layer: interactive Relay grid + falling Light Droplets */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <RelayField />
        <LightDroplets count={56} />
      </div>

      {/* Sticky dark-glass navigation + Resend scroll progress beam */}
      <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-[#07111F]/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-[1140px] items-center gap-3 px-4 sm:gap-6 sm:px-6">
          <Brand to="/" size="md" invert />

          <nav className="ml-4 hidden items-center gap-7 text-[13.5px] font-medium text-[#CBD5E1] md:flex" aria-label="Main">
            <a href="#platform" className="whitespace-nowrap transition-colors hover:text-white">
              <RandomLetterSwap
                label="How it works"
                staggerDuration={0.022}
                transition={{ duration: 0.55, type: 'spring' }}
              />
            </a>
            <a href="#analyze" className="whitespace-nowrap transition-colors hover:text-white">
              <RandomLetterSwap
                label="Gap analysis"
                staggerDuration={0.022}
                transition={{ duration: 0.55, type: 'spring' }}
              />
            </a>
            <Link to="/jobs" className="whitespace-nowrap transition-colors hover:text-white">
              <RandomLetterSwap
                label="Jobs"
                staggerDuration={0.025}
                transition={{ duration: 0.55, type: 'spring' }}
              />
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
                  className="whitespace-nowrap rounded-lg px-2.5 py-2 text-[13.5px] font-medium text-[#CBD5E1] transition-colors hover:bg-white/[0.06] hover:text-white sm:px-3"
                >
                  <RandomLetterSwap
                    label="Sign in"
                    staggerDuration={0.025}
                    transition={{ duration: 0.55, type: 'spring' }}
                  />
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

      <main className="relative z-10">
        {/* 1. Minimal Hero + Open Hairline Stats Row */}
        <section className="relative overflow-hidden bg-transparent">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 -top-44 h-[520px] bg-[radial-gradient(ellipse_56%_52%_at_50%_18%,rgba(8,126,131,0.3),rgba(22,199,213,0.06)_50%,transparent_76%)]"
          />

          <div className="relative z-10 mx-auto w-full max-w-[1140px] px-4 pb-16 pt-14 sm:px-6 lg:pb-20 lg:pt-20">
            <div className="grid items-center gap-12 lg:grid-cols-[1.06fr_0.94fr] lg:gap-16">
              <div className="animate-in">
                <p className="text-[11.5px] font-semibold uppercase tracking-[0.16em] text-[#67E8F9]">
                  Career intelligence for students
                </p>

                <h1 className="ts-title mt-4 text-[36px] leading-[1.06] tracking-[-0.03em] text-white sm:text-[50px] lg:text-[56px]">
                  <ElasticLettering
                    text="Discover the skills your next role demands."
                    continuous
                    stretchColor="#67E8F9"
                  />
                </h1>

                <p className="mt-5 max-w-[42ch] text-[16px] leading-[1.65] text-[#94A3B8] sm:text-[17px]">
                  Measure where you stand against real listings and follow an ordered learning roadmap.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-3.5">
                  <LiquidGlassButton to={startHref} size="lg" variant="primary">
                    {startLabel}
                    <ArrowRight size={16} aria-hidden="true" />
                  </LiquidGlassButton>
                  <LiquidGlassButton href="#analyze" size="lg" variant="glass">
                    Preview analysis
                  </LiquidGlassButton>
                </div>
              </div>

              <PerspectiveReveal tiltDeg={8} initialScale={0.96}>
                <HeroParallaxShowcase stats={stats.data} loading={stats.loading} error={stats.error} />
              </PerspectiveReveal>
            </div>

            {/* Borderless hairline stats row */}
            <div className="mt-16 border-y border-white/[0.08] py-8 lg:mt-20" aria-label="Dataset statistics">
              <div className="grid grid-cols-2 gap-x-8 gap-y-6 md:grid-cols-4">
                <div>
                  <p className="text-[30px] font-semibold leading-none tracking-[-0.025em] text-white sm:text-[34px]">
                    <CountUp value={summary?.total_listings} />
                  </p>
                  <p className="mt-2 text-xs text-[#94A3B8]">Listings analysed</p>
                </div>
                <div>
                  <p className="text-[30px] font-semibold leading-none tracking-[-0.025em] text-[#67E8F9] sm:text-[34px]">
                    <CountUp value={summary?.unique_skills} />
                  </p>
                  <p className="mt-2 text-xs text-[#94A3B8]">Unique skills</p>
                </div>
                <div>
                  <p className="text-[30px] font-semibold leading-none tracking-[-0.025em] text-white sm:text-[34px]">
                    <CountUp value={summary?.roles_analysed} />
                  </p>
                  <p className="mt-2 text-xs text-[#94A3B8]">Career roles</p>
                </div>
                <div>
                  <p className="text-[30px] font-semibold leading-none tracking-[-0.025em] text-white sm:text-[34px]">
                    <CountUp value={summary?.avg_skills_per_listing} decimals={1} />
                  </p>
                  <p className="mt-2 text-xs text-[#94A3B8]">Avg skills / listing</p>
                </div>
              </div>
              {summary && (
                <p className="mt-5 text-[11.5px] text-[#7C8DA6] tabular-nums">
                  {summary.sample_listings.toLocaleString()} labelled synthetic sample ·{' '}
                  {summary.real_listings.toLocaleString()} imported listings
                  {summary.earliest_listing ? ` · ${summary.earliest_listing} – ${summary.latest_listing}` : ''}
                </p>
              )}
              {stats.error && (
                <p className="mt-5 text-[11.5px] text-[#7C8DA6]">Live dataset figures unavailable.</p>
              )}
            </div>
          </div>
        </section>

        {/* 2. Open editorial 3-step workflow (zero boxed mini-dashboards) */}
        <section id="platform" className="scroll-mt-16 bg-transparent">
          <div className="mx-auto w-full max-w-[1140px] px-4 py-16 sm:px-6 lg:py-24">
            <div>
              <p className="text-[11.5px] font-semibold uppercase tracking-[0.16em] text-[#67E8F9]">How it works</p>
              <TextScrollReveal
                mode="scrub"
                splitBy="words"
                effect="fade"
                highlightColor="#67E8F9"
                stagger={0.05}
                duration={0.8}
                smoothing={0.1}
                baseOpacity={0.14}
                baseRotation={2}
                enableBlur
                blurStrength={4}
                wordAnimationEnd="center 60%"
                rotationEnd="center 60%"
                containerClassName="mt-3 max-w-xl"
                textClassName="ts-title text-[28px] leading-[1.12] tracking-[-0.025em] text-white sm:text-[38px]"
              >
                Three steps from job data to study plan.
              </TextScrollReveal>
            </div>

            <div className="mt-12 grid gap-10 md:grid-cols-3 lg:gap-14">
              {WORKFLOW_STEPS.map((step, idx) => (
                <ScrollReveal key={step.title} delayMs={idx * 80} yOffset={18}>
                  <article className="border-t border-white/[0.12] pt-6">
                    <span className="text-xs font-medium text-[#67E8F9] tabular-nums">{step.index}</span>
                    <h3 className="mt-3 text-[20px] font-semibold tracking-[-0.015em] text-white">
                      {step.title}
                    </h3>
                    <p className="mt-2.5 text-[14.5px] leading-[1.65] text-[#94A3B8]">
                      {step.description}
                    </p>
                    <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2 text-[12.5px] font-medium text-[#CBD5E1]">
                      {step.links.map((link) => (
                        <Link
                          key={link.to}
                          to={link.to}
                          className="inline-flex items-center gap-0.5 transition-colors hover:text-[#67E8F9]"
                        >
                          {link.label}
                          <ArrowUpRight size={12} aria-hidden="true" />
                        </Link>
                      ))}
                    </div>
                  </article>
                </ScrollReveal>
              ))}
            </div>
          </div>
        </section>

        <HorizonDivider />

        {/* 3. Single Focused Interactive Career Analysis Showcase (Resend Reveal + Osmo Parallax) */}
        <section id="analyze" className="relative scroll-mt-16 overflow-hidden bg-transparent">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-28 top-8 h-72 w-72 rounded-full bg-[#087E83]/20 blur-3xl"
          />
          <div className="relative z-10 mx-auto w-full max-w-[1140px] px-4 py-16 sm:px-6 lg:py-24">
            <div className="mb-10 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-[11.5px] font-semibold uppercase tracking-[0.16em] text-[#67E8F9]">
                  Career analysis
                </p>
                <TextScrollReveal
                  mode="scrub"
                  splitBy="words"
                  effect="fade"
                  highlightColor="#67E8F9"
                  stagger={0.05}
                  duration={0.8}
                  smoothing={0.1}
                  baseOpacity={0.14}
                  baseRotation={1.5}
                  enableBlur
                  blurStrength={4}
                  wordAnimationEnd="center 62%"
                  rotationEnd="center 62%"
                  containerClassName="mt-3"
                  textClassName="ts-title text-[28px] leading-[1.12] tracking-[-0.025em] text-white sm:text-[38px]"
                >
                  Know what to learn next.
                </TextScrollReveal>
              </div>
              <Link
                to="/career"
                className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-[#67E8F9] transition-colors hover:text-white"
              >
                Open career analysis
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>

            <PerspectiveReveal tiltDeg={14} initialScale={0.94}>
              <CareerParallaxShowcase />
            </PerspectiveReveal>
          </div>
        </section>

        <HorizonDivider />

        {/* 4. Quiet Centered Final CTA */}
        <section className="relative overflow-hidden bg-transparent">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-60 bg-[radial-gradient(ellipse_48%_68%_at_50%_100%,rgba(8,126,131,0.28),transparent_72%)]"
          />
          <div className="relative z-10 mx-auto w-full max-w-[1140px] px-4 py-24 text-center sm:px-6 lg:py-28">
            <div>
              <h2 className="ts-title mx-auto max-w-lg text-[30px] leading-[1.1] tracking-[-0.025em] text-white sm:text-[42px]">
                <CipherReveal
                  text="Build your roadmap from real skill gaps."
                  stepMs={34}
                  holdMs={2600}
                  loop
                  cipherClassName="text-[#67E8F9]/75"
                />
              </h2>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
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
              <p className="mt-7 text-xs text-[#7C8DA6]">
                Labelled sample &amp; imported CSV data · Honest match scoring · No job-board scraping.
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* Single-row footer preserving all 9 routes */}
      <footer className="relative z-10 border-t border-white/[0.07] bg-transparent text-[12.5px] text-[#94A3B8]">
        <div className="mx-auto flex w-full max-w-[1140px] flex-col gap-5 px-4 py-8 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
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
