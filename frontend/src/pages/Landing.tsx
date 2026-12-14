import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { BrandMark } from '../components/Brand'
import { HeroSkillMap, DiscoverPreview, AnalyzePreview, DevelopPreview } from '../components/LandingVisuals'
import { useAuth } from '../lib/auth'
import { get } from '../lib/api'
import type { PublicStats } from '../lib/types'
import { useAsync } from '../lib/useAsync'

// ---------------------------------------------------------------------------
// Public landing page. Palette: #0B1426, #111D32, #1B2B42, #3B82F6, #16C7D5,
// #F8FAFC, #94A3B8. Every figure comes from the real /api/public/stats
// endpoint. The analyse and develop previews are labelled examples.
// ---------------------------------------------------------------------------

type Stage = {
  id: string
  index: string
  label: string
  title: string
  description: string
  items: { href: string; title: string }[]
}

const STAGES: Stage[] = [
  {
    id: 'discover',
    index: '01',
    label: 'Discover',
    title: 'Read the market',
    description: 'See which skills appear most in current job listings, and which ones are starting to grow.',
    items: [
      { href: '/jobs', title: 'Job Listings' },
      { href: '/demand', title: 'Skill Demand' },
      { href: '/emerging', title: 'Emerging Skills' },
    ],
  },
  {
    id: 'analyze',
    index: '02',
    label: 'Analyze',
    title: 'Understand your gap',
    description: 'Compare your skills with a target role and see what is missing, ranked by priority.',
    items: [
      { href: '/relationships', title: 'Skill Relationships' },
      { href: '/career', title: 'Career Analysis' },
      { href: '/roles', title: 'Target Roles' },
    ],
  },
  {
    id: 'develop',
    index: '03',
    label: 'Develop',
    title: 'Build your plan',
    description: 'Turn the gap into a learning roadmap in the right order. Save it and track your progress.',
    items: [
      { href: '/planner', title: 'Learning Planner' },
      { href: '/plans', title: 'Saved Plans' },
      { href: '/sources', title: 'Data Sources' },
    ],
  },
]

const STEPS = [
  { title: 'Read the market', detail: 'Demand and emerging skills' },
  { title: 'Pick your target', detail: 'Choose a role you want' },
  { title: 'See what is missing', detail: 'Your skill gap, ranked' },
  { title: 'Learn in order', detail: 'A roadmap you can follow' },
]

export default function Landing() {
  const { user } = useAuth()
  const stats = useAsync<PublicStats>(() => get('/public/stats'), [])
  const summary = stats.data?.summary ?? null
  const startHref = user ? '/dashboard' : '/register'

  const metrics = [
    { label: 'Job listings analysed', value: summary?.total_listings.toLocaleString() },
    { label: 'Skills found', value: summary?.unique_skills.toLocaleString() },
    { label: 'Career roles analysed', value: summary?.roles_analysed.toLocaleString() },
    {
      label: 'Average skills per listing',
      value: summary ? summary.avg_skills_per_listing.toFixed(1) : undefined,
    },
  ]

  return (
    <div className="min-h-screen overflow-x-clip bg-[#0B1426] text-navy-300 selection:bg-brand-500/40 selection:text-white">
      {/* 1. Navigation */}
      <header className="relative z-30 border-b border-white/[0.08] bg-[#0B1426]/90">
        <div className="mx-auto flex h-16 w-full max-w-[1160px] items-center gap-6 px-5 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5" aria-label="SkillCurrent home">
            <BrandMark size="sm" />
            <span className="text-[15px] font-semibold tracking-tight text-white">SkillCurrent</span>
          </Link>

          <nav className="ml-4 hidden items-center gap-7 text-sm text-navy-300 md:flex" aria-label="Landing">
            <a href="#features" className="transition hover:text-white">
              Explore
            </a>
            <a href="#how-it-works" className="transition hover:text-white">
              How It Works
            </a>
            <a href="#stats" className="transition hover:text-white">
              Live Data
            </a>
          </nav>

          <div className="ml-auto flex items-center gap-2">
            {user ? (
              <Link to="/dashboard" className="btn-primary">
                Go to dashboard <ArrowRight size={15} />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-3 py-2 text-sm font-semibold text-navy-200 transition hover:text-white"
                >
                  Login
                </Link>
                <Link to="/register" className="btn-primary">
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* 2. Hero */}
      <section className="relative z-10">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(760px_420px_at_50%_-12%,rgba(59,130,246,0.14),transparent_70%)]"
          aria-hidden="true"
        />
        <div className="relative mx-auto grid w-full max-w-[1160px] items-center gap-12 px-5 pb-14 pt-14 sm:px-6 lg:grid-cols-2 lg:gap-14 lg:pb-16 lg:pt-20">
          <div className="animate-in">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-cyanx">
              Career intelligence for students
            </p>

            <h1 className="mt-5 text-[36px] font-semibold leading-[1.07] tracking-[-0.03em] text-white sm:text-[48px] lg:text-[52px]">
              Discover the skills{' '}
              <span className="bg-gradient-to-r from-brand-300 to-cyanx bg-clip-text text-transparent">
                employers ask for.
              </span>
            </h1>

            <p className="mt-5 max-w-[46ch] text-[16px] leading-[1.7] text-navy-300 sm:text-[17px]">
              See the skills the market wants, how your skills compare with a target role, and the
              learning steps that close the gap.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link to={startHref} className="btn-primary btn-lg">
                Get Started <ArrowRight size={16} />
              </Link>
              <a href="#how-it-works" className="btn-ghost btn-lg">
                See How It Works
              </a>
            </div>
          </div>

          <div className="animate-in" style={{ animationDelay: '100ms' }}>
            <HeroSkillMap stats={stats.data} loading={stats.loading} error={stats.error} />
          </div>
        </div>
      </section>

      {/* 3. Statistics */}
      <section
        id="stats"
        className="relative z-10 mx-auto w-full max-w-[1160px] scroll-mt-6 px-5 sm:px-6"
        aria-label="Dataset statistics"
      >
        <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.08]">
          <div className="grid grid-cols-2 gap-px md:grid-cols-4">
            {metrics.map((metric) => (
              <div key={metric.label} className="bg-[#111D32] px-4 py-5 sm:px-5 sm:py-6">
                <p className="text-[24px] font-semibold tracking-tight text-white tabular-nums sm:text-[28px]">
                  {metric.value ?? '—'}
                </p>
                <p className="mt-1 text-[12px] font-medium leading-snug text-navy-300 sm:text-[13px]">
                  {metric.label}
                </p>
              </div>
            ))}
          </div>
          <div className="border-t border-white/[0.08] bg-[#111D32] px-5 py-3 text-center text-[12.5px] leading-relaxed text-navy-400">
            {stats.error ? (
              <span>Dataset figures are unavailable right now. Try again later.</span>
            ) : summary ? (
              <span>Dataset includes clearly labelled synthetic sample and imported listings.</span>
            ) : (
              <span>Loading dataset figures…</span>
            )}
          </div>
        </div>
      </section>

      {/* 4. Product tour: three stages, text left and preview right. */}
      <section
        id="features"
        className="relative z-10 mx-auto w-full max-w-[1160px] scroll-mt-6 px-5 pt-12 sm:px-6 sm:pt-16"
      >
        <div className="max-w-2xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-cyanx">Product tour</p>
          <h2 className="mt-3 text-[28px] font-semibold tracking-[-0.02em] text-white sm:text-[36px]">
            Three stages. Nine tools.
          </h2>
          <p className="mt-3 text-[16px] leading-[1.7] text-navy-300">
            Follow one path: find the market signal, measure your gap, then build and keep a plan.
          </p>
        </div>

        <div className="mt-8 space-y-8 sm:mt-10 sm:space-y-9">
          {STAGES.map((stage) => (
            <div key={stage.id} className="grid items-center gap-6 lg:grid-cols-2 lg:gap-14">
              <div>
                <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-cyanx">
                  <span className="tabular-nums text-brand-400">{stage.index}</span>
                  {stage.label}
                </p>
                <h3 className="mt-2.5 text-[22px] font-semibold tracking-[-0.02em] text-white sm:text-[26px]">
                  {stage.title}
                </h3>
                <p className="mt-2.5 max-w-[46ch] text-[15px] leading-[1.7] text-navy-300">
                  {stage.description}
                </p>

                <ul className="mt-4 -ml-2 flex flex-wrap gap-x-1 gap-y-0.5">
                  {stage.items.map((item) => (
                    <li key={item.href}>
                      <Link
                        to={item.href}
                        className="group inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-2 text-[14px] font-medium text-navy-200 transition-colors duration-200 hover:bg-white/[0.07] hover:text-white focus-visible:bg-white/[0.07] focus-visible:text-white"
                      >
                        {item.title}
                        <ArrowRight
                          size={13}
                          className="shrink-0 text-navy-500 transition duration-200 group-hover:translate-x-0.5 group-hover:text-cyanx group-focus-visible:translate-x-0.5 group-focus-visible:text-cyanx"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                {stage.id === 'discover' && (
                  <DiscoverPreview stats={stats.data} loading={stats.loading} error={stats.error} />
                )}
                {stage.id === 'analyze' && <AnalyzePreview />}
                {stage.id === 'develop' && <DevelopPreview />}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 5. How it works */}
      <section
        id="how-it-works"
        className="relative z-10 mx-auto w-full max-w-[1160px] scroll-mt-6 px-5 pt-12 sm:px-6 sm:pt-16"
      >
        <div className="max-w-2xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-cyanx">How it works</p>
          <h2 className="mt-3 text-[28px] font-semibold tracking-[-0.02em] text-white sm:text-[36px]">
            Four steps from market to plan.
          </h2>
        </div>

        <ol className="relative mt-9 grid gap-6 md:grid-cols-4 md:gap-8">
          <span
            className="pointer-events-none absolute left-[12%] right-[12%] top-4 hidden h-px bg-gradient-to-r from-brand-500/40 via-cyanx/40 to-brand-500/40 md:block"
            aria-hidden="true"
          />
          {STEPS.map((step, index) => (
            <li key={step.title} className="relative flex gap-4 md:block">
              <span className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-brand-500/40 bg-[#0B1426] text-[12px] font-semibold tabular-nums text-brand-300">
                {index + 1}
              </span>
              <div className="md:mt-3">
                <p className="text-[15px] font-semibold text-white">{step.title}</p>
                <p className="mt-1 text-[13.5px] leading-relaxed text-navy-300">{step.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* 6. Final call to action */}
      <section className="relative z-10 mx-auto w-full max-w-[1160px] px-5 pt-12 sm:px-6 sm:pt-16">
        <div className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-[#111D32] px-6 py-14 text-center sm:px-10 sm:py-16">
          <div
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(520px_260px_at_50%_120%,rgba(59,130,246,0.18),transparent_72%)]"
            aria-hidden="true"
          />
          <div className="relative">
            <h2 className="text-[28px] font-semibold tracking-[-0.02em] text-white sm:text-[36px]">
              Your next role starts with the right skills.
            </h2>
            <p className="mx-auto mt-3 max-w-md text-[16px] leading-[1.7] text-navy-300">
              See the market, find your gap and build your plan.
            </p>
            <div className="mt-7 flex justify-center">
              <Link to={startHref} className="btn-primary btn-lg">
                Get Started <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Footer */}
      <footer className="relative z-10 mt-12 border-t border-white/[0.08] sm:mt-16">
        <div className="mx-auto flex w-full max-w-[1160px] flex-col gap-4 px-5 py-7 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <Link to="/" className="flex items-center gap-2.5" aria-label="SkillCurrent home">
            <BrandMark size="sm" />
            <span className="font-semibold text-white">SkillCurrent</span>
          </Link>
          <nav className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[13.5px]" aria-label="Footer">
            <a href="#features" className="text-navy-300 transition hover:text-white">
              Explore
            </a>
            <a href="#how-it-works" className="text-navy-300 transition hover:text-white">
              How It Works
            </a>
            <a href="#stats" className="text-navy-300 transition hover:text-white">
              Live Data
            </a>
            <Link to="/login" className="text-navy-300 transition hover:text-white">
              Login
            </Link>
            <span className="text-navy-500">© {new Date().getFullYear()} SkillCurrent</span>
          </nav>
        </div>
        <div className="mx-auto w-full max-w-[1160px] px-5 pb-7 sm:px-6">
          <p className="text-[12px] leading-relaxed text-navy-500">
            Dataset includes clearly labelled synthetic sample and imported listings.
          </p>
        </div>
      </footer>
    </div>
  )
}
