import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BookMarked,
  BriefcaseBusiness,
  Building2,
  CheckCircle2,
  Database,
  FileStack,
  GraduationCap,
  Link2,
  MapPin,
  Network,
  Route,
  Search,
  Sparkles,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react'
import { BrandMark } from '../components/Brand'
import { Ring } from '../components/ui'
import { SkillConstellation } from '../components/Visuals'
import { useAuth } from '../lib/auth'
import { get } from '../lib/api'
import type { PublicStats } from '../lib/types'
import { useAsync } from '../lib/useAsync'

// ---------------------------------------------------------------------------
// Dark premium public landing, built on the exact requested palette:
// #0B1426 main, #111D32 secondary, #1B2B42 cards, #3B82F6 blue,
// #16C7D5 cyan, #087E83 teal glow, #F8FAFC / #94A3B8 text.
// Figures come from the real /public/stats endpoint (dataset_summary).
// Synthetic sample data is disclosed wherever counts are shown.
// ---------------------------------------------------------------------------

const SAMPLE_STATEMENT =
  'The platform currently includes a clearly labelled synthetic sample dataset alongside imported listings. Figures describe this mix only, not the whole job market.'

const FEATURE_GROUPS = [
  {
    id: 'discover',
    eyebrow: 'Discover',
    title: 'Read the market',
    body: 'Find real listings, see which skills are in demand and spot skills that are starting to matter.',
    items: [
      {
        href: '/jobs',
        icon: BriefcaseBusiness,
        title: 'Job Listings',
        body: 'Browse listings and see the skills each job asks for.',
      },
      {
        href: '/demand',
        icon: TrendingUp,
        title: 'Skill Demand',
        body: 'See which skills appear most often, with sample sizes.',
      },
      {
        href: '/emerging',
        icon: Sparkles,
        title: 'Emerging Skills',
        body: 'Track growing and new skills against the last window.',
      },
    ],
  },
  {
    id: 'analyze',
    eyebrow: 'Analyze',
    title: 'Understand your gap',
    body: 'Compare your skills with a target role, map how skills connect and weigh roles side by side.',
    items: [
      {
        href: '/relationships',
        icon: Network,
        title: 'Skill Relationships',
        body: 'See which skills appear together in the same listings.',
      },
      {
        href: '/career',
        icon: Target,
        title: 'Career Analysis',
        body: 'Pick a target role and see the exact gap in your skills.',
      },
      {
        href: '/roles',
        icon: Route,
        title: 'Target Roles',
        body: 'Compare up to four roles by the skills they ask for.',
      },
    ],
  },
  {
    id: 'develop',
    eyebrow: 'Develop',
    title: 'Build your plan',
    body: 'Turn the gap into a step-by-step roadmap and keep your work saved in one place.',
    items: [
      {
        href: '/planner',
        icon: GraduationCap,
        title: 'Learning Planner',
        body: 'Follow an ordered roadmap from foundation to advanced.',
      },
      {
        href: '/plans',
        icon: BookMarked,
        title: 'Saved Plans',
        body: 'Your plans and target roles, saved to your account.',
      },
      {
        href: '/sources',
        icon: Database,
        title: 'Data Sources',
        body: 'Sources, sample sizes and limits shown next to results.',
      },
    ],
  },
]

const HOW_IT_WORKS = [
  {
    n: '01',
    icon: Search,
    title: 'Read the market',
    body: 'Start in Skill Demand and see which skills appear most often in job listings.',
  },
  {
    n: '02',
    icon: Target,
    title: 'Pick your target',
    body: 'Choose a career, such as Full Stack Developer, and add the skills you already have.',
  },
  {
    n: '03',
    icon: CheckCircle2,
    title: 'See what is missing',
    body: 'Run the gap analysis to compare your skills with that role, skill by skill.',
  },
  {
    n: '04',
    icon: GraduationCap,
    title: 'Learn in order',
    body: 'Follow your roadmap, mark steps as done and watch the gap close over time.',
  },
]

export default function Landing() {
  const { user } = useAuth()
  const stats = useAsync<PublicStats>(() => get('/public/stats'), [])
  const sceneRaf = useRef<number | null>(null)
  const sceneRef = useRef<HTMLDivElement | null>(null)
  const [tilt, setTilt] = useState({ x: 0, y: 0 })

  useEffect(() => {
    const hero = sceneRef.current
    if (!hero) return
    const onMove = (event: MouseEvent) => {
      const rect = hero.getBoundingClientRect()
      const x = ((event.clientX - rect.left) / rect.width - 0.5) * 2
      const y = ((event.clientY - rect.top) / rect.height - 0.5) * 2
      setTilt({ x: Math.round(x * -8), y: Math.round(y * 12) })
    }
    hero.addEventListener('mousemove', onMove)
    return () => hero.removeEventListener('mousemove', onMove)
  }, [])

  useEffect(() => {
    if (sceneRaf.current) cancelAnimationFrame(sceneRaf.current)
    return () => {
      if (sceneRaf.current) cancelAnimationFrame(sceneRaf.current)
    }
  }, [])

  const summary = stats.data?.summary
  const topSkills = stats.data?.top_skills ?? []
  const emerging = stats.data?.emerging ?? []
  const categories = stats.data?.categories ?? []

  const metrics = summary
    ? [
        { label: 'Job listings analysed', value: summary.total_listings.toLocaleString() },
        { label: 'Skills found in listings', value: summary.unique_skills.toLocaleString() },
        { label: 'Career roles analysed', value: summary.roles_analysed.toLocaleString() },
        { label: 'Skills per listing, average', value: summary.avg_skills_per_listing.toFixed(1) },
      ]
    : []

  return (
    <div className="min-h-screen bg-[#0B1426] text-[#94A3B8] selection:bg-brand-500/40 selection:text-white">
      {/* ambient glow */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-40 left-1/2 h-[520px] w-[820px] -translate-x-1/2 rounded-full bg-brand-500/15 blur-[140px]" />
        <div className="absolute right-[-12%] top-[18%] h-[420px] w-[520px] rounded-full bg-[#087E83]/20 blur-[150px]" />
        <div className="absolute inset-0 bg-[radial-gradient(1100px_560px_at_50%_0%,rgb(59_130_246/0.10)_0%,transparent_60%)]" />
      </div>

      {/* navigation */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0B1426]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-[1280px] items-center gap-3 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <BrandMark size="md" />
            <span>
              <span className="block text-sm font-semibold tracking-tight text-white">SkillCurrent</span>
              <span className="block text-[9.5px] font-semibold uppercase tracking-[0.16em] text-navy-400">Career intelligence</span>
            </span>
          </Link>

          <nav className="ml-auto hidden items-center gap-6 text-sm text-navy-300 md:flex" aria-label="Landing">
            <a href="#features" className="transition hover:text-white">Explore</a>
            <a href="#how-it-works" className="transition hover:text-white">How it works</a>
            <a href="#stats" className="transition hover:text-white">Live data</a>
          </nav>

          <div className="ml-auto flex items-center gap-2 md:ml-0">
            {user ? (
              <Link to="/dashboard" className="btn-primary">Go to dashboard <ArrowRight size={15} /></Link>
            ) : (
              <>
                <Link to="/login" className="btn-ghost">Login</Link>
                <Link to="/register" className="btn-primary">Get Started</Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* 1. Hero */}
      <section className="relative z-10 mx-auto max-w-[1280px] px-4 pt-14 sm:px-6 lg:pt-20">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-cyanx/30 bg-cyanx/10 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-cyanx">
            <Sparkles size={12} /> For students and early-career learners
          </span>
          <h1 className="mt-6 text-4xl font-semibold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-6xl">
            Discover the skills
            <span className="bg-gradient-to-r from-brand-400 via-brand-500 to-cyanx bg-clip-text text-transparent"> employers ask for.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-navy-300 sm:text-lg">
            SkillCurrent turns job listings into clear skill signals. See what the market asks for, find the gaps in
            your own skill set and follow a learning order that fits the role you want.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <a href="#features" className="btn-ghost btn-lg">Explore Features <ArrowRight size={15} /></a>
            <Link to={user ? '/dashboard' : '/register'} className="btn-primary btn-lg">Get Started <ArrowRight size={15} /></Link>
            {!user && (
              <Link to="/login" className="btn-ghost btn-lg">Login</Link>
            )}
          </div>
        </div>

        {/* hero visual: live-data dashboard preview with selective 3D tilt */}
        <div className="mx-auto mt-12 max-w-[980px] pb-4">
          <div ref={sceneRef} className="scene relative [perspective:1600px]">
            <div
              className="relative mx-auto w-full transition-transform duration-700 will-change-transform motion-reduce:transform-none"
              style={{ transform: `rotateY(${tilt.y}deg) rotateX(${tilt.x}deg)` }}
            >
              <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#111D32] shadow-banner ring-1 ring-white/5">
                <div className="flex items-center justify-between border-b border-white/10 bg-[#0B1426]/70 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-[#087E83] text-[10px] font-bold text-white">SC</span>
                    <div>
                      <p className="text-[11px] font-semibold text-white">Career snapshot</p>
                      <p className="text-[9px] text-navy-400">Full Stack Developer · example view</p>
                    </div>
                  </div>
                  <span className="rounded-full border border-cyanx/30 bg-cyanx/10 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.1em] text-cyanx">Live data</span>
                </div>

                <div className="grid gap-3 p-4 sm:grid-cols-[1.35fr_1fr]">
                  <div className="rounded-2xl bg-[#0B1426] p-4 ring-1 ring-white/10">
                    <div className="flex items-center justify-between">
                      <span className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-navy-400">Skills you have</span>
                      <CheckCircle2 size={13} className="text-cyanx" />
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {['Python', 'SQL', 'HTML', 'Git'].map((skill) => (
                        <span key={skill} className="rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[9.5px] font-medium text-white">{skill}</span>
                      ))}
                    </div>
                    <div className="mt-3.5 rounded-xl border border-cyanx/25 bg-cyanx/10 p-2.5">
                      <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-cyanx">Learn next</p>
                      <p className="mt-1 text-[11px] font-semibold text-white">React → Docker → REST APIs</p>
                      <p className="mt-0.5 text-[9px] text-navy-400">Ordered by demand and what you already know</p>
                    </div>
                    <div className="mt-3.5 flex items-center gap-4">
                      <div className="flex items-center gap-2 text-[10px] text-navy-400">
                        <span className="font-semibold text-white">Progress</span>
                        <div className="h-1.5 w-20 overflow-hidden rounded-full bg-white/10">
                          <div className="h-full w-2/5 rounded-full bg-cyanx" />
                        </div>
                      </div>
                      <Ring value={62} size={42} stroke={4} tone="#16C7D5" caption="Role match" />
                    </div>
                  </div>

                  <div className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-white/10 bg-[#1B2B42]/60 p-3">
                    <Ring value={62} size={64} stroke={5} tone="#16C7D5" caption="Role match" />
                    <p className="text-center text-[9px] leading-snug text-navy-400">Coverage from your own profile</p>
                  </div>

                  <div className="rounded-2xl border border-white/10 bg-[#1B2B42]/50 p-4 sm:col-span-2">
                    <div className="flex items-center justify-between">
                      <p className="text-[10px] font-semibold text-white">In-demand skills</p>
                      <span className="text-[9px] text-navy-400">Share of listings · live from the database</span>
                    </div>
                    <div className="mt-2.5 space-y-1.5">
                      {(topSkills.length ? topSkills : []).slice(0, 4).map((row) => (
                        <div key={row.skill_name} className="flex items-center gap-2">
                          <span className="w-16 truncate text-[9px] font-medium text-navy-300">{row.skill_name}</span>
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                            <div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-cyanx" style={{ width: `${Math.min(100, row.demand_percentage)}%` }} />
                          </div>
                          <span className="w-12 text-right text-[9px] text-navy-400">{row.demand_percentage.toFixed(1)}%</span>
                        </div>
                      ))}
                      {topSkills.length === 0 && (
                        <p className="text-[9px] text-navy-500">Loading live skill demand…</p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="px-4 pb-4">
                  <SkillConstellation className="h-[110px] rounded-xl" compact />
                </div>
              </div>
            </div>

            <div className="glass absolute -bottom-3 left-1/2 hidden w-[230px] -translate-x-1/2 animate-float rounded-2xl p-3.5 shadow-raised sm:block" aria-hidden="true">
              <div className="flex items-center gap-2">
                <Sparkles size={13} className="shrink-0 text-cyanx" />
                <p className="text-[10px] font-semibold text-white">Emerging now</p>
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {(emerging.length ? emerging : []).slice(0, 3).map((row) => (
                  <span key={row.skill_name} className="rounded-full bg-white/10 px-1.5 py-0.5 text-[9px] font-medium text-navy-200">{row.skill_name}</span>
                ))}
                {emerging.length === 0 && <span className="text-[9px] text-navy-400">Loading…</span>}
              </div>
              <p className="mt-2 text-[9px] text-navy-400">Latest window against the previous one.</p>
            </div>

            <div className="glass absolute -right-2 top-28 hidden w-[190px] animate-float-slow rounded-2xl p-3.5 shadow-raised sm:block" aria-hidden="true">
              <div className="flex items-center gap-2">
                <Network size={13} className="shrink-0 text-brand-400" />
                <p className="text-[10px] font-semibold text-white">Strongest links</p>
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {['React + TypeScript', 'Python + SQL', 'Docker + AWS'].map((pair) => (
                  <span key={pair} className="chip border-white/10 bg-white/5 text-navy-200">{pair}</span>
                ))}
              </div>
              <p className="mt-2 text-[9px] text-navy-400">From the sample dataset.</p>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Statistics */}
      <section id="stats" className="relative z-10 mx-auto max-w-[1280px] px-4 pb-10 pt-8 sm:px-6" aria-label="Platform statistics">
        <div className="rounded-3xl border border-white/10 bg-[#111D32]/80 shadow-banner backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-5 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cyanx">Live platform data</p>
            <span className="text-[11px] text-navy-400">{summary ? `${summary.total_listings.toLocaleString()} listings · ${summary.sources} sources` : 'Loading…'}</span>
          </div>

          <div className="grid grid-cols-2 gap-4 px-5 py-5 text-center lg:grid-cols-4">
            {(metrics.length ? metrics : [
              { label: 'Job listings analysed', value: '—' },
              { label: 'Skills found in listings', value: '—' },
              { label: 'Career roles analysed', value: '—' },
              { label: 'Skills per listing, average', value: '—' },
            ]).map((metric, index) => (
              <div key={metric.label} className="animate-in" style={{ animationDelay: `${index * 60}ms` }}>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-navy-400">{metric.label}</p>
                <p className="mt-1.5 text-3xl font-semibold tracking-tight text-white">{metric.value}</p>
                <div className="mx-auto mt-2.5 h-1 w-16 overflow-hidden rounded-full bg-white/10">
                  <div className={`h-full rounded-full ${index % 2 ? 'bg-cyanx' : 'bg-brand-500'}`} style={{ width: `${55 + index * 11}%` }} />
                </div>
              </div>
            ))}
          </div>

          <div className="grid gap-3 px-5 pb-5 text-left text-xs text-navy-300 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
              <span className="shrink-0 rounded-lg bg-brand-500/20 p-1.5 text-brand-300"><Link2 size={13} /></span>
              <span className="font-semibold text-white">Synthetic sample</span>
              <span className="ml-auto text-navy-400">{summary ? `${summary.sample_listings.toLocaleString()} listings` : '—'}</span>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
              <span className="shrink-0 rounded-lg bg-cyanx/15 p-1.5 text-cyanx"><FileStack size={13} /></span>
              <span className="font-semibold text-white">Imported listings</span>
              <span className="ml-auto text-navy-400">{summary ? `${summary.real_listings.toLocaleString()} listings` : '—'}</span>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
              <span className="shrink-0 rounded-lg bg-white/5 p-1.5 text-navy-200"><Users size={13} /></span>
              <span className="font-semibold text-white">Sources</span>
              <span className="ml-auto text-navy-400">{summary ? summary.sources : '—'}</span>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
              <span className="shrink-0 rounded-lg bg-white/5 p-1.5 text-navy-200"><Database size={13} /></span>
              <span className="font-semibold text-white">Listing window</span>
              <span className="ml-auto text-navy-400">{summary ? `${summary.earliest_listing ?? '—'} → ${summary.latest_listing ?? '—'}` : '—'}</span>
            </div>
          </div>

          <div className="border-t border-white/10 px-5 py-2.5 text-[10px] leading-relaxed text-navy-400">{SAMPLE_STATEMENT}</div>
        </div>
      </section>

      {/* 3. Explore SkillCurrent */}
      <section id="features" className="relative z-10 mx-auto max-w-[1280px] px-4 pb-12 pt-6 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cyanx">Explore SkillCurrent</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">Nine tools, three steps</h2>
          <p className="mt-2 text-sm text-navy-300">
            Each card mirrors a real page in the app. Open any card to use the tool with your own account data.
          </p>
        </div>

        <div className="mt-10 space-y-10">
          {FEATURE_GROUPS.map((group) => (
            <div key={group.id}>
              <div className="flex items-center gap-3">
                <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-brand-400">{group.eyebrow}</span>
                <div className="h-px flex-1 border-t border-white/10" />
                <span className="hidden text-[11px] text-navy-400 sm:block">{group.title}</span>
              </div>
              <p className="mt-2 max-w-2xl text-sm text-navy-300">{group.body}</p>

              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {group.items.map((item) => (
                  <Link
                    key={item.href}
                    to={item.href}
                    className="group relative block overflow-hidden rounded-2xl border border-white/10 bg-[#1B2B42]/70 p-5 shadow-card backdrop-blur transition duration-300 hover:-translate-y-0.5 hover:border-brand-500/50 hover:shadow-glow focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-brand-500/25 bg-brand-500/15 text-brand-300 transition group-hover:bg-brand-500/25 group-hover:text-white">
                        <item.icon size={18} />
                      </span>
                      <ArrowRight size={15} className="mt-1 text-navy-500 transition group-hover:translate-x-0.5 group-hover:text-cyanx" />
                    </div>
                    <h3 className="mt-4 text-base font-semibold leading-snug text-white">{item.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-navy-300">{item.body}</p>
                    <div className="mt-4 border-t border-white/10 pt-3">
                      <FeaturePreview kind={item.title} stats={stats.data} />
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. How it works */}
      <section id="how-it-works" className="relative z-10 mx-auto max-w-[1280px] px-4 pb-14 pt-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cyanx">How it works</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">Four steps, in order</h2>
          <p className="mt-2 text-sm text-navy-300">Repeat the loop whenever your goal changes.</p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {HOW_IT_WORKS.map((item) => (
            <div key={item.n} className="group relative rounded-2xl border border-white/10 bg-[#111D32]/80 p-5 shadow-card backdrop-blur transition duration-300 hover:-translate-y-0.5 hover:border-cyanx/40">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold tracking-[0.2em] text-brand-400">{item.n}</span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyanx/10 text-cyanx transition group-hover:bg-cyanx/20">
                  <item.icon size={18} />
                </span>
              </div>
              <h3 className="mt-4 text-sm font-semibold text-white">{item.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-navy-300">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 5. Final CTA + footer */}
      <section className="relative z-10 mx-auto max-w-[1280px] px-4 pb-14 sm:px-6">
        <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#111D32] via-[#1B2B42] to-[#0B1426] p-8 text-center shadow-banner sm:p-12">
          <div className="pointer-events-none absolute -left-16 -top-16 h-56 w-56 rounded-full bg-brand-500/25 blur-3xl" aria-hidden="true" />
          <div className="pointer-events-none absolute -bottom-20 -right-10 h-64 w-64 rounded-full bg-[#087E83]/30 blur-3xl" aria-hidden="true" />
          <div className="relative mx-auto max-w-2xl">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.2em] text-cyanx">Your next skill starts here</p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight text-white sm:text-3xl lg:text-4xl">Your future starts with the right skills.</h2>
            <p className="mt-3 text-sm leading-relaxed text-navy-300">
              Create a free account, add the skills you already have and see exactly what your target role needs next.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link to={user ? '/dashboard' : '/register'} className="btn-primary btn-lg">Get Started <ArrowRight size={15} /></Link>
              {!user && <Link to="/login" className="btn-ghost btn-lg">Login</Link>}
            </div>
            <div className="mt-8 flex flex-wrap justify-center gap-x-8 gap-y-2 text-[10px] text-navy-400">
              <span className="flex items-center gap-1.5"><CheckCircle2 size={11} className="text-cyanx" /> No credit card</span>
              <span className="flex items-center gap-1.5"><CheckCircle2 size={11} className="text-cyanx" /> Works on phone, tablet and desktop</span>
              <span className="flex items-center gap-1.5"><CheckCircle2 size={11} className="text-cyanx" /> Sample data clearly labelled</span>
            </div>
          </div>
        </div>
      </section>

      <footer className="relative z-10 border-t border-white/10 bg-[#0B1426]/90">
        <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-4 px-4 py-8 text-sm text-navy-300 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-2.5">
            <BrandMark size="sm" />
            <div>
              <p className="font-semibold text-white">SkillCurrent</p>
              <p className="text-xs text-navy-400">Understand skills. Discover demand. Build your future.</p>
            </div>
          </div>
          <nav className="flex flex-wrap items-center gap-4 text-xs" aria-label="Footer">
            <a href="#features" className="transition hover:text-white">Features</a>
            <a href="#how-it-works" className="transition hover:text-white">How it works</a>
            <a href="#stats" className="transition hover:text-white">Live data</a>
            <Link to="/login" className="transition hover:text-white">Login</Link>
            <Link to="/register" className="transition hover:text-white">Create account</Link>
          </nav>
        </div>
        <div className="border-t border-white/5">
          <p className="mx-auto max-w-[1280px] px-4 py-3 text-[10px] leading-relaxed text-navy-500 sm:px-6">
            © {new Date().getFullYear()} SkillCurrent. {SAMPLE_STATEMENT}
          </p>
        </div>
      </footer>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Small interface previews. Skill Demand, Emerging Skills, Job Listings and
// Data Sources previews read live /public/stats data when it has loaded.
// ---------------------------------------------------------------------------

function FeaturePreview({ kind, stats }: { kind: string; stats?: PublicStats | null }) {
  if (kind === 'Job Listings') return <JobsPreview />
  if (kind === 'Skill Demand') return <DemandPreview stats={stats} />
  if (kind === 'Emerging Skills') return <EmergingPreview stats={stats} />
  if (kind === 'Skill Relationships') return <RelationshipPreview />
  if (kind === 'Career Analysis') return <CareerPreview />
  if (kind === 'Target Roles') return <RolesPreview stats={stats} />
  if (kind === 'Learning Planner') return <RoadmapPreview />
  if (kind === 'Saved Plans') return <PlansPreview />
  return <SourcesPreview stats={stats} />
}

function JobsPreview() {
  return (
    <div className="space-y-2">
      {[
        { title: 'Frontend Engineer', company: 'Acme UI', location: 'Remote', skills: ['React', 'TypeScript', 'Storybook'] },
        { title: 'Backend Engineer', company: 'DataWorks', location: 'London', skills: ['Python', 'SQL', 'Airflow'] },
      ].map((job) => (
        <div key={job.title} className="rounded-xl border border-white/10 bg-[#0B1426]/60 p-3.5">
          <p className="text-sm font-semibold text-white">{job.title}</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-navy-400">
            <span className="inline-flex items-center gap-1"><Building2 size={11} /> {job.company}</span>
            <span className="inline-flex items-center gap-1"><MapPin size={11} /> {job.location}</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1">
            {job.skills.map((skill) => (
              <span key={skill} className="chip border-white/10 bg-white/5 text-navy-200">{skill}</span>
            ))}
          </div>
        </div>
      ))}
      <p className="text-[9px] text-navy-500">Listing cards from the jobs page, with skill chips.</p>
    </div>
  )
}

function DemandPreview({ stats }: { stats?: PublicStats | null }) {
  const rows = stats?.top_skills ?? []
  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between text-[10px]">
        <span className="font-semibold text-navy-300">Skill demand</span>
        <span className="text-navy-500">Share of listings</span>
      </div>
      {rows.length === 0 ? (
        <p className="text-[10px] text-navy-500">Loading live demand…</p>
      ) : (
        rows.slice(0, 4).map((row) => (
          <div key={row.skill_name} className="flex items-center gap-2">
            <span className="w-16 truncate text-[9.5px] font-medium text-navy-200">{row.skill_name}</span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-cyanx" style={{ width: `${Math.min(100, row.demand_percentage)}%` }} />
            </div>
            <span className="w-14 text-right text-[9.5px] text-navy-400">{row.demand_percentage.toFixed(1)}% · {row.count.toLocaleString()}</span>
          </div>
        ))
      )}
      <p className="text-[9px] text-navy-500">Live counts from the current database.</p>
    </div>
  )
}

function EmergingPreview({ stats }: { stats?: PublicStats | null }) {
  const rows = stats?.emerging ?? []
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[10px]">
        <span className="flex items-center gap-1 font-semibold text-navy-300"><Sparkles size={11} className="text-cyanx" /> Emerging skills</span>
        <span className="text-navy-500">Change vs previous window</span>
      </div>
      {rows.length === 0 ? (
        <p className="text-[10px] text-navy-500">Loading emerging skills…</p>
      ) : (
        rows.map((row) => (
          <div key={row.skill_name} className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0B1426]/60 px-3 py-2">
            <span className="text-xs font-medium text-white">{row.skill_name}</span>
            <span className={`text-xs font-semibold ${row.change_pp >= 0 ? 'text-cyanx' : 'text-rose-300'}`}>
              {row.change_pp >= 0 ? '+' : ''}{row.change_pp.toFixed(1)} pp
            </span>
          </div>
        ))
      )}
      <p className="text-[9px] text-navy-500">Live from the emerging-skills calculation.</p>
    </div>
  )
}

function RelationshipPreview() {
  return (
    <div className="rounded-xl border border-white/10 bg-[#0B1426] p-3.5">
      <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-navy-400">Skill relationships</p>
      <div className="mt-2 flex items-center gap-2">
        <Network size={14} className="shrink-0 text-cyanx" />
        <span className="text-xs text-navy-200">Skills that appear together in the same listings</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        {['React', 'TypeScript', 'Node.js', 'Docker', 'REST APIs'].map((skill) => (
          <span key={skill} className="chip border-white/10 bg-white/5 text-navy-200">{skill}</span>
        ))}
      </div>
      <p className="mt-2 text-[9px] text-navy-500">Network preview — zoom and filter in the live page.</p>
    </div>
  )
}

function CareerPreview() {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-white">Gap against Full Stack Developer</span>
        <span className="text-[10px] font-semibold text-rose-300">Example</span>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {[
          { skill: 'React', status: 'missing' },
          { skill: 'Docker', status: 'missing' },
          { skill: 'REST APIs', status: 'to strengthen' },
          { skill: 'TypeScript', status: 'missing' },
        ].map((row) => (
          <div
            key={row.skill}
            className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
              row.status === 'missing'
                ? 'border-rose-500/30 bg-rose-500/10 text-rose-200'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
            }`}
          >
            <span className="font-medium text-white">{row.skill}</span>
            <span className="text-[10px]">{row.status}</span>
          </div>
        ))}
      </div>
      <p className="text-[9px] text-navy-500">Your analysis compares your own skills with the role you choose.</p>
    </div>
  )
}

function RolesPreview({ stats }: { stats?: PublicStats | null }) {
  const rows = stats?.roles_sample ?? []
  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between text-[10px]">
        <span className="font-semibold text-navy-300">Roles in the data</span>
        <span className="text-navy-500">Listings per role</span>
      </div>
      {rows.length === 0 ? (
        <p className="text-[10px] text-navy-500">Loading roles…</p>
      ) : (
        rows.slice(0, 3).map((row) => (
          <div key={row.name} className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0B1426]/60 px-3 py-2">
            <span className="truncate text-xs font-medium text-white">{row.name}</span>
            <span className="shrink-0 text-[10px] text-navy-400">{row.count.toLocaleString()} listings</span>
          </div>
        ))
      )}
      <p className="text-[9px] text-navy-500">Compare up to four roles side by side in the app.</p>
    </div>
  )
}

function RoadmapPreview() {
  const steps = [
    { title: 'Foundation', skill: 'Python basics', state: 'done' },
    { title: 'Core', skill: 'REST APIs', state: 'active' },
    { title: 'Applied', skill: 'React', state: 'next' },
    { title: 'Advanced', skill: 'Docker', state: 'next' },
  ]
  return (
    <div className="relative">
      <div className="space-y-3">
        {steps.map((step, index) => (
          <div key={step.title} className="relative flex items-start gap-3">
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-[10px] font-bold ${
                step.state === 'done'
                  ? 'border-cyanx bg-cyanx text-[#0B1426]'
                  : step.state === 'active'
                    ? 'border-brand-400 bg-[#111D32] text-brand-300 ring-4 ring-brand-500/20'
                    : 'border-white/20 bg-[#111D32] text-navy-400'
              }`}
            >
              {step.state === 'done' ? <CheckCircle2 size={13} /> : index + 1}
            </span>
            <div className="min-w-0">
              <p className="text-[9.5px] font-semibold uppercase tracking-[0.09em] text-navy-500">{step.title}</p>
              <p className="truncate text-xs font-semibold text-white">{step.skill}</p>
              <p className="text-[9px] text-navy-500">{step.state === 'done' ? 'Done' : step.state === 'active' ? 'In progress' : 'Up next'}</p>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[9px] text-navy-500">Your roadmap is generated from your own gap priorities.</p>
    </div>
  )
}

function PlansPreview() {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[10px]">
        <span className="font-semibold text-navy-300">Saved plans</span>
        <span className="text-navy-500">Progress</span>
      </div>
      {[
        { title: 'Full Stack roadmap', pct: 40 },
        { title: 'Data skills path', pct: 22 },
      ].map((row) => (
        <div key={row.title} className="rounded-xl border border-white/10 bg-[#0B1426]/60 p-3.5">
          <p className="text-xs font-semibold text-white">{row.title}</p>
          <div className="mt-1.5 flex items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-cyanx" style={{ width: `${row.pct}%` }} />
            </div>
            <span className="text-xs font-semibold text-navy-200">{row.pct}%</span>
          </div>
        </div>
      ))}
      <p className="text-[9px] text-navy-500">Your saved plans are stored in your account.</p>
    </div>
  )
}

function SourcesPreview({ stats }: { stats?: PublicStats | null }) {
  const summary = stats?.summary
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0B1426]/60 px-3 py-2.5">
        <div>
          <p className="text-xs font-semibold text-white">Synthetic sample</p>
          <p className="text-[9.5px] text-navy-400">Labelled sample dataset</p>
        </div>
        <span className="text-[10px] text-navy-300">{summary ? `${summary.sample_listings.toLocaleString()} listings` : '—'}</span>
      </div>
      <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0B1426]/60 px-3 py-2.5">
        <div>
          <p className="text-xs font-semibold text-white">Imported listings</p>
          <p className="text-[9.5px] text-navy-400">Your own CSV uploads</p>
        </div>
        <span className="text-[10px] text-navy-300">{summary ? `${summary.real_listings.toLocaleString()} listings` : '—'}</span>
      </div>
      <p className="text-[9px] text-navy-500">Sources, sample sizes and limits sit next to every result.</p>
    </div>
  )
}
