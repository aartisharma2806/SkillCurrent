import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { animate, motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react'
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Circle,
  Compass,
  Database,
  PlayCircle,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import { get } from '../lib/api'
import type { CareerTarget, GapItem, Overview as OverviewData, Plan, UserSkill } from '../lib/types'
import { useAsync } from '../lib/useAsync'
import { useAuth } from '../lib/auth'
import { Badge, ErrorNote, Spinner } from '../components/ui'

type Priorities = {
  role_name: string
  coverage_score: number
  high: GapItem[]
  medium: GapItem[]
  low: GapItem[]
  methodology: string
}

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]
const EASE_IO: [number, number, number, number] = [0.65, 0, 0.35, 1]

const SEGMENT_COLORS = ['#198591', '#22b3c2', '#55c8d4', '#89dce4', '#4d6f7c']

const land = (i: number) => ({
  initial: { opacity: 0, y: 14, scale: 0.988 },
  animate: { opacity: 1, y: 0, scale: 1 },
  transition: { duration: 0.5, ease: EASE, delay: 0.08 + i * 0.045 },
})

function Num({
  value,
  fmt,
  duration = 1.15,
  delay = 0.15,
}: {
  value: number
  fmt: (v: number) => string
  duration?: number
  delay?: number
}) {
  const reduce = useReducedMotion()
  const [shown, setShown] = useState(reduce ? value : 0)
  const last = useRef(reduce ? value : 0)

  useEffect(() => {
    if (reduce) {
      last.current = value
      setShown(value)
      return
    }
    const controls = animate(last.current, value, {
      duration,
      delay,
      ease: EASE,
      onUpdate: (next) => {
        last.current = next
        setShown(next)
      },
    })
    return () => controls.stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, reduce])

  return <>{fmt(shown)}</>
}

function RiseTitle({ text }: { text: string }) {
  const words = text.split(' ')
  let index = 0
  return (
    <h1
      aria-label={text}
      className="text-[clamp(26px,2.7vw,34px)] font-bold leading-[1.12] tracking-[-0.03em] text-ink"
    >
      {words.map((word, wi) => (
        <span key={`${word}-${wi}`} aria-hidden="true">
          <span className="-mb-[0.08em] inline-block overflow-hidden pb-[0.08em] align-top">
            {Array.from(word).map((ch, ci) => {
              const i = index++
              return (
                <motion.span
                  key={`${ch}-${ci}`}
                  className="inline-block"
                  initial={{ y: '112%' }}
                  animate={{ y: '0%' }}
                  transition={{ duration: 0.72, ease: [0.16, 1, 0.3, 1], delay: 0.04 + i * 0.02 }}
                >
                  {ch}
                </motion.span>
              )
            })}
          </span>
          {wi < words.length - 1 ? ' ' : null}
        </span>
      ))}
    </h1>
  )
}

function MagneticLink({
  to,
  children,
  className,
}: {
  to: string
  children: React.ReactNode
  className: string
}) {
  const reduce = useReducedMotion()
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const sx = useSpring(x, { stiffness: 260, damping: 20 })
  const sy = useSpring(y, { stiffness: 260, damping: 20 })

  return (
    <motion.div
      style={{ x: sx, y: sy }}
      whileTap={{ scale: 0.97 }}
      onPointerMove={(e) => {
        if (reduce || e.pointerType !== 'mouse') return
        const r = e.currentTarget.getBoundingClientRect()
        x.set((e.clientX - r.left - r.width / 2) * 0.22)
        y.set((e.clientY - r.top - r.height / 2) * 0.26)
      }}
      onPointerLeave={() => {
        x.set(0)
        y.set(0)
      }}
    >
      <Link to={to} className={className}>
        {children}
      </Link>
    </motion.div>
  )
}

export default function Overview() {
  const { user } = useAuth()
  const reduce = useReducedMotion()
  const overview = useAsync<OverviewData>(() => get('/overview'), [])
  const profile = useAsync<UserSkill[]>(() => get('/profile/skills'), [])
  const targets = useAsync<CareerTarget[]>(() => get('/career-targets'), [])
  const plans = useAsync<Plan[]>(() => get('/learning-plans'), [])

  const [chartView, setChartView] = useState<'demand' | 'movers'>('demand')
  const [activeBar, setActiveBar] = useState(0)
  const barsRef = useRef<HTMLOListElement>(null)
  const [tipX, setTipX] = useState<number | null>(null)
  const [tipY, setTipY] = useState(0)

  const target = targets.data?.[0] ?? null
  const priorities = useAsync<Priorities | null>(
    () => (target ? get(`/career-targets/${target.id}/priorities`) : Promise.resolve(null)),
    [target?.id],
  )

  const skills = profile.data ?? []
  const priorityGaps = useMemo(() => {
    if (!priorities.data) return []
    return [...priorities.data.high, ...priorities.data.medium]
  }, [priorities.data])

  const activePlans = useMemo(
    () => (plans.data ?? []).filter((plan) => plan.status === 'active'),
    [plans.data],
  )
  const primaryPlan = activePlans[0] ?? null
  const completedCount = primaryPlan
    ? primaryPlan.items.filter((item) => item.status === 'completed').length
    : 0
  const totalPlanItems = primaryPlan?.items.length ?? 0
  const overallProgress = primaryPlan && totalPlanItems > 0 ? primaryPlan.progress_pct : 0
  const nextPlanItem = primaryPlan
    ? primaryPlan.items.find((item) => item.status !== 'completed') ?? null
    : null

  const topSkills = useMemo(
    () => (overview.data?.top_skills ?? []).slice(0, 7),
    [overview.data?.top_skills],
  )
  const maxShare = useMemo(
    () => Math.max(1, ...topSkills.map((item) => item.demand_percentage)),
    [topSkills],
  )
  const selectedSkill = topSkills[activeBar] ?? topSkills[0] ?? null

  const categorySegments = useMemo(() => {
    const raw = (overview.data?.breakdown.categories ?? []).slice(0, 4)
    const total = raw.reduce((acc, item) => acc + item.count, 0)
    return raw.map((item, idx) => ({
      ...item,
      pct: total > 0 ? (item.count / total) * 100 : 0,
      color: SEGMENT_COLORS[idx % SEGMENT_COLORS.length],
    }))
  }, [overview.data?.breakdown.categories])

  const trending = (overview.data?.emerging_highlights ?? []).slice(0, 6)

  const skillLevels = useMemo(() => {
    const counts: Record<string, number> = { expert: 0, advanced: 0, intermediate: 0, beginner: 0 }
    skills.forEach((s) => {
      const key = s.proficiency.toLowerCase()
      counts[key] = (counts[key] ?? 0) + 1
    })
    return [
      { id: 'expert', label: 'Expert', count: counts.expert, color: '#22c3d1' },
      { id: 'advanced', label: 'Advanced', count: counts.advanced, color: '#63c78d' },
      { id: 'intermediate', label: 'Intermediate', count: counts.intermediate, color: '#e6a54a' },
      { id: 'beginner', label: 'Beginner', count: counts.beginner, color: '#8e9a9b' },
    ]
  }, [skills])

  const placeTip = useCallback(() => {
    const ol = barsRef.current
    const el = ol?.querySelector<HTMLElement>(`[data-bar="${activeBar}"]`)
    if (!ol || !el) return
    const o = ol.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    setTipX(r.left + r.width / 2 - o.left)
    setTipY(r.top - o.top)
  }, [activeBar])

  useEffect(() => {
    if (chartView !== 'demand' || topSkills.length === 0) {
      setTipX(null)
      return
    }
    const timer = window.setTimeout(placeTip, reduce ? 0 : 480)
    return () => window.clearTimeout(timer)
  }, [placeTip, reduce, chartView, topSkills.length])

  useEffect(() => {
    const ol = barsRef.current
    if (!ol || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => placeTip())
    ro.observe(ol)
    return () => ro.disconnect()
  }, [placeTip])

  const firstName = user?.name?.trim().split(/\s+/)[0] || ''
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const roleHeading = target?.role_name ?? user?.preferred_role ?? null
  const primaryAction =
    !target || skills.length === 0
      ? { to: '/career', label: 'Run career analysis' }
      : { to: '/planner', label: primaryPlan ? 'Continue roadmap' : 'Build roadmap' }
  const sampleOnly = overview.data ? overview.data.summary.real_listings === 0 : false

  const coverageScore = priorities.data?.coverage_score ?? 0

  return (
    <div className="space-y-5">
      <ErrorNote error={overview.error || profile.error || targets.error} />

      {/* Halden PageHead */}
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <motion.div
            className="mb-1.5 flex flex-wrap items-center gap-2 text-[11.5px] font-bold uppercase tracking-[0.08em] text-[var(--hd-ink-accent)]"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: EASE }}
          >
            <span>{roleHeading ?? 'SkillCurrent · Workspace'}</span>
            {overview.data && (
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-[0.04em] ${
                  sampleOnly
                    ? 'border-status-warn-border bg-status-warn-soft text-status-warn-ink'
                    : 'border-status-pos-border bg-status-pos-soft text-status-pos-ink'
                }`}
              >
                {sampleOnly ? 'Sample dataset' : 'Synced dataset'}
              </span>
            )}
          </motion.div>
          <RiseTitle text={firstName ? `${greeting}, ${firstName}` : greeting} />
          <motion.p
            className="mt-1 text-sm text-ink-muted"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.45, delay: 0.2 }}
          >
            {roleHeading
              ? `Here’s where your readiness stands for ${roleHeading}.`
              : 'Track employer skill demand, measure your gaps, and follow your roadmap.'}
          </motion.p>
        </div>

        <motion.div
          className="flex flex-wrap items-center gap-2.5"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: EASE, delay: 0.14 }}
        >
          <Link
            to="/market"
            className="inline-flex h-[42px] items-center justify-center rounded-[11px] border border-line-strong bg-surface/80 px-4 text-[13.5px] font-semibold text-ink transition-colors hover:bg-subtle"
          >
            Market overview
          </Link>
          <MagneticLink
            to={primaryAction.to}
            className="inline-flex h-[42px] items-center justify-center gap-2 whitespace-nowrap rounded-[11px] bg-[#12707a] px-[18px] text-[13.5px] font-bold text-[#f1f8f8] shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_8px_24px_-10px_rgba(22,199,213,0.65)] transition-colors hover:bg-[#0d4f57]"
          >
            {primaryAction.label}
            <ArrowRight size={15} aria-hidden="true" />
          </MagneticLink>
        </motion.div>
      </header>

      {/* Halden 12-column bento grid */}
      <div className="hd-home">
        {/* HERO: Weighted Match Score */}
        <motion.article
          {...land(0)}
          className="hd-card hd-hero grid grid-cols-1 gap-x-7 gap-y-5 sm:grid-cols-[minmax(0,1fr)_auto]"
          style={{ gridArea: 'hero' }}
          aria-labelledby="sc-h-hero"
        >
          <div className="flex justify-between gap-4">
            <div>
              <h2 id="sc-h-hero" className="text-[13.5px] font-semibold text-[#c5e0e1]">
                {target ? `Weighted match · ${target.role_name}` : 'Career match score'}
              </h2>
              <p className="mt-2.5 text-[clamp(44px,4.5vw,60px)] font-extrabold leading-none tracking-[-0.045em] text-white tabular-nums">
                {priorities.data ? (
                  <Num value={coverageScore} fmt={(v) => `${Math.round(v)}%`} duration={1.3} delay={0.22} />
                ) : (
                  '—'
                )}
              </p>
              <p className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-[#c5e0e1]">
                <span className="inline-flex items-center rounded-[5px] bg-[#a9f0c8] px-1.5 py-0.5 text-[11px] font-bold leading-none text-[#0b2b1a]">
                  {priorities.data
                    ? priorities.data.high.length === 0
                      ? 'Strong coverage'
                      : `${priorities.data.high.length} high ${priorities.data.high.length === 1 ? 'gap' : 'gaps'}`
                    : target
                      ? 'Ready to score'
                      : 'Role needed'}
                </span>
                <span>
                  {priorities.data
                    ? 'against stored listing requirements'
                    : 'compare your saved skills to employer demand'}
                </span>
              </p>
            </div>
            <Link
              to="/career"
              className="hd-arrow text-[#eef7f7]"
              aria-label="Open career analysis"
            >
              <ArrowUpRight size={18} strokeWidth={1.8} aria-hidden="true" />
            </Link>
          </div>

          <div className="self-end sm:col-start-1">
            <div
              className="relative h-2.5 overflow-hidden rounded-full bg-white/15"
              role="meter"
              aria-label="Match coverage toward 100%"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(coverageScore)}
            >
              <motion.span
                className="absolute inset-0 origin-left rounded-full"
                style={{ background: 'linear-gradient(90deg, #55b4bc 0%, #c6f1f3 100%)' }}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: priorities.data ? Math.min(1, coverageScore / 100) : 0 }}
                transition={{ duration: 1.25, ease: EASE, delay: 0.25 }}
              />
            </div>
            <p className="mt-2.5 flex flex-wrap gap-1.5 text-[12.5px] text-[#c5e0e1]">
              <b className="text-white tabular-nums">
                {priorities.data ? `${Math.round(coverageScore)}%` : '0%'}
              </b>
              <span>readiness benchmark</span>
              <span className="ml-auto tabular-nums">
                {priorities.data
                  ? `${Math.max(0, Math.round(100 - coverageScore))}% gap remaining`
                  : 'Run analysis to calculate'}
              </span>
            </p>
          </div>

          <dl className="grid grid-cols-3 border-t border-white/15 pt-3.5 sm:col-start-2 sm:row-span-2 sm:row-start-1 sm:grid-cols-1 sm:content-center sm:gap-1 sm:border-l sm:border-t-0 sm:pl-7 sm:pt-0">
            {[
              {
                label: 'Skills saved',
                value: <Num value={skills.length} fmt={(v) => `${Math.round(v)}`} delay={0.3} />,
              },
              {
                label: 'Priority gaps',
                value: priorities.data ? (
                  <Num value={priorityGaps.length} fmt={(v) => `${Math.round(v)}`} delay={0.35} />
                ) : (
                  '—'
                ),
              },
              {
                label: 'Roadmap done',
                value: (
                  <Num value={overallProgress} fmt={(v) => `${Math.round(v)}%`} delay={0.4} />
                ),
              },
            ].map((stat, idx) => (
              <div
                key={stat.label}
                className={`py-1 sm:py-2 ${
                  idx > 0 ? 'border-l border-white/15 pl-3 sm:border-l-0 sm:border-t sm:pl-0' : ''
                }`}
              >
                <dt className="text-[12px] font-medium text-[#c5e0e1]">{stat.label}</dt>
                <dd className="mt-0.5 text-[22px] font-extrabold leading-[1.1] tracking-[-0.03em] text-white tabular-nums sm:text-[24px]">
                  {stat.value}
                </dd>
              </div>
            ))}
          </dl>
        </motion.article>

        {/* STG: Market breakdown stacked bar */}
        <motion.article
          {...land(1)}
          className="hd-card flex flex-col"
          style={{ gridArea: 'stg' }}
          aria-labelledby="sc-h-stg"
        >
          <div className="flex items-start justify-between gap-3">
            <h2 id="sc-h-stg" className="text-[15.5px] font-bold tracking-[-0.02em] text-ink">
              Market breakdown
            </h2>
            <Link
              to="/demand"
              className="text-[12.5px] font-bold text-[var(--hd-ink-accent)] hover:underline hover:underline-offset-[3px]"
            >
              Explore trends
            </Link>
          </div>

          <p className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-[clamp(30px,2.8vw,38px)] font-extrabold leading-none tracking-[-0.04em] text-ink tabular-nums">
              {overview.data ? (
                <Num
                  value={overview.data.summary.total_listings}
                  fmt={(v) => Math.round(v).toLocaleString()}
                  delay={0.22}
                />
              ) : (
                '—'
              )}
            </span>
            <span className="text-[12.5px] text-ink-muted tabular-nums">
              {overview.data ? (
                <>
                  <b className="text-ink">{overview.data.summary.unique_skills}</b> skills ·{' '}
                  <b className="text-ink">{overview.data.summary.roles_analysed}</b> roles
                </>
              ) : (
                'Loading dataset…'
              )}
            </span>
          </p>

          <motion.div
            className="mt-5 flex h-[30px] origin-left gap-0.5 overflow-hidden rounded-[10px]"
            role="img"
            aria-label={
              categorySegments.length
                ? `Skill mentions by category: ${categorySegments
                    .map((seg) => `${seg.name} ${seg.count}`)
                    .join(', ')}`
                : 'Loading category distribution'
            }
            initial={{ scaleX: 0 }}
            animate={{ scaleX: categorySegments.length ? 1 : 0 }}
            transition={{ duration: 0.9, ease: EASE, delay: 0.25 }}
          >
            {categorySegments.map((seg) => (
              <span
                key={seg.name}
                className="min-w-[8px] basis-0 first:rounded-l-[10px] last:rounded-r-[10px]"
                style={{ background: seg.color, flexGrow: Math.max(0.01, seg.count) }}
                title={`${seg.name}: ${seg.count} mentions (${seg.pct.toFixed(0)}%)`}
              />
            ))}
          </motion.div>

          <ul className="mt-auto grid grid-cols-2 gap-x-4 gap-y-2.5 pt-4">
            {categorySegments.map((seg) => (
              <li key={seg.name} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 text-[12.5px]">
                <span
                  className="h-2.5 w-2.5 rounded-[3px]"
                  style={{ background: seg.color }}
                  aria-hidden="true"
                />
                <span className="truncate font-medium text-ink-muted">{seg.name}</span>
                <b className="font-bold text-ink tabular-nums">{seg.count}</b>
                <small className="col-start-2 col-end-4 text-[11px] text-ink-faint tabular-nums">
                  {seg.pct.toFixed(0)}% of top categories
                </small>
              </li>
            ))}
          </ul>
        </motion.article>

        {/* REV: Interactive Halden bar chart with sliding notch tooltip */}
        <motion.article
          {...land(2)}
          className="hd-card flex flex-col"
          style={{ gridArea: 'rev' }}
          aria-labelledby="sc-h-rev"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="sc-h-rev" className="text-[15.5px] font-bold tracking-[-0.02em] text-ink">
                Skill demand pulse
              </h2>
              <p className="mt-0.5 text-[12.5px] text-ink-muted">
                {chartView === 'demand'
                  ? 'Share of stored listings requesting each top skill'
                  : 'Percentage-point shifts vs prior equal-length window'}
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Chart view"
              className="relative isolate inline-flex gap-0.5 rounded-[10px] border border-line bg-subtle/70 p-[3px]"
            >
              {(
                [
                  { id: 'demand', label: 'Top skills' },
                  { id: 'movers', label: 'Movers' },
                ] as const
              ).map((tab) => {
                const on = chartView === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    onClick={() => setChartView(tab.id)}
                    className={`relative h-[30px] whitespace-nowrap rounded-[7px] px-3 text-[12.5px] font-semibold transition-colors ${
                      on ? 'text-ink' : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {on && (
                      <motion.span
                        layoutId="sc-pulse-tab"
                        className="absolute inset-0 -z-10 rounded-[7px] border border-line-strong bg-surface shadow-[0_1px_2px_rgb(0_0_0/0.12)]"
                        transition={{ duration: 0.36, ease: EASE_IO }}
                      />
                    )}
                    {tab.label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="mt-6 flex flex-1 flex-col">
            {overview.loading && !overview.data ? (
              <Spinner label="Loading skill pulse" />
            ) : chartView === 'demand' ? (
              topSkills.length > 0 ? (
                <>
                  <div className="relative mt-6 flex flex-1 flex-col">
                    {tipX !== null && selectedSkill && (
                      <motion.div
                        aria-hidden="true"
                        className="hd-tip-notch pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+10px)] whitespace-nowrap rounded-[9px] bg-[#0d1f29] px-2.5 py-1.5 text-[11.5px] font-bold text-[#eef7f7] shadow-[0_10px_28px_-10px_rgba(0,0,0,0.65)] ring-1 ring-white/15"
                        initial={false}
                        animate={{ left: tipX, top: tipY }}
                        transition={{ duration: 0.35, ease: EASE }}
                      >
                        <span>{selectedSkill.skill_name}</span>
                        <span className="ml-2 text-[#67e8f9] tabular-nums">
                          {selectedSkill.demand_percentage.toFixed(1)}%
                        </span>
                      </motion.div>
                    )}

                    <ol
                      ref={barsRef}
                      className="grid min-h-[168px] flex-1 grid-cols-7 gap-[clamp(6px,1vw,12px)] pb-0.5"
                      style={{
                        background:
                          'linear-gradient(var(--line), var(--line)) 0 calc(100% - 26px) / 100% 1px no-repeat',
                      }}
                      aria-label="Top skills by demand percentage"
                    >
                      {topSkills.map((skill, idx) => {
                        const heightPct = Math.max(14, (skill.demand_percentage / maxShare) * 100)
                        const isSelected = idx === activeBar
                        const shortName =
                          skill.skill_name.length > 7
                            ? `${skill.skill_name.slice(0, 6)}…`
                            : skill.skill_name
                        return (
                          <li key={skill.skill_id} className="grid min-w-0 grid-rows-[1fr_auto] gap-2">
                            <button
                              type="button"
                              data-bar={idx}
                              aria-pressed={isSelected}
                              aria-label={`${skill.skill_name}: ${skill.demand_percentage.toFixed(1)}% of listings (${skill.count})`}
                              onMouseEnter={() => setActiveBar(idx)}
                              onFocus={() => setActiveBar(idx)}
                              onClick={() => setActiveBar(idx)}
                              className="group relative flex h-full w-full items-end rounded-lg focus-visible:outline-offset-2"
                            >
                              <motion.span
                                className={`block w-full origin-bottom rounded-t-[8px] transition-colors ${
                                  isSelected
                                    ? 'bg-[var(--hd-ink-accent)] shadow-[0_0_24px_-6px_rgba(34,195,209,0.55)]'
                                    : idx === 0
                                      ? 'bg-[var(--hd-ink-accent)]/65'
                                      : 'hd-hatch group-hover:bg-[var(--hd-ink-accent)]/35'
                                }`}
                                style={{ height: `${heightPct}%` }}
                                initial={{ scaleY: 0 }}
                                animate={{ scaleY: 1 }}
                                transition={{ duration: 0.72, ease: EASE, delay: 0.22 + idx * 0.045 }}
                              />
                            </button>
                            <span
                              className={`truncate text-center text-[11px] font-semibold ${
                                isSelected ? 'text-ink' : 'text-ink-muted'
                              }`}
                              title={skill.skill_name}
                            >
                              {shortName}
                            </span>
                          </li>
                        )
                      })}
                    </ol>
                  </div>

                  {selectedSkill && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-3 text-xs text-ink-muted tabular-nums">
                      <span>
                        Selected: <b className="text-ink">{selectedSkill.skill_name}</b> ·{' '}
                        {selectedSkill.count.toLocaleString()} listings
                      </span>
                      <Link
                        to="/demand"
                        className="inline-flex items-center gap-1 font-bold text-[var(--hd-ink-accent)] hover:underline hover:underline-offset-[3px]"
                      >
                        Full breakdown <ArrowUpRight size={12} aria-hidden="true" />
                      </Link>
                    </div>
                  )}
                </>
              ) : (
                <p className="py-10 text-center text-sm text-ink-muted">No skill demand data yet.</p>
              )
            ) : trending.length > 0 ? (
              <ul className="divide-y divide-line-subtle">
                {trending.map((skill) => {
                  const positive = skill.change_pp >= 0
                  return (
                    <li key={skill.skill_id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0">
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-semibold text-ink">{skill.skill_name}</p>
                        <p className="text-[11.5px] text-ink-muted">{skill.category}</p>
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11.5px] font-bold tabular-nums ${
                          positive
                            ? 'border-status-pos-border bg-status-pos-soft text-status-pos-ink'
                            : 'border-status-neg-border bg-status-neg-soft text-status-neg-ink'
                        }`}
                      >
                        {positive ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                        {positive ? '+' : ''}
                        {skill.change_pp.toFixed(1)} pp
                      </span>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="py-10 text-center text-sm text-ink-muted">Not enough dated listings to compare windows.</p>
            )}
          </div>
        </motion.article>

        {/* HOT: Priority gaps list */}
        <motion.article
          {...land(3)}
          className="hd-card flex flex-col"
          style={{ gridArea: 'hot' }}
          aria-labelledby="sc-h-hot"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="sc-h-hot" className="text-[15.5px] font-bold tracking-[-0.02em] text-ink">
                Priority gaps
              </h2>
              <p className="mt-0.5 text-[12.5px] text-ink-muted">
                {target ? `Ranked for ${target.role_name}` : 'Select a target role to rank gaps'}
              </p>
            </div>
            <Link
              to="/career"
              className="text-[12.5px] font-bold text-[var(--hd-ink-accent)] hover:underline hover:underline-offset-[3px]"
            >
              Analyze
            </Link>
          </div>

          <div className="mt-4 flex-1">
            {!target ? (
              <div className="flex h-full flex-col items-start justify-center gap-3 py-4">
                <p className="text-[13px] leading-relaxed text-ink-muted">
                  Pick a target role in Career analysis to compare your proficiency against real job requirements.
                </p>
                <Link to="/career" className="ts-button ts-button-sm">
                  Pick target role
                </Link>
              </div>
            ) : priorities.loading && !priorities.data ? (
              <Spinner label="Scoring gaps" />
            ) : !priorities.data ? (
              <div className="flex h-full flex-col items-start justify-center gap-3 py-4">
                <p className="text-[13px] text-ink-muted">
                  Run gap analysis for <b className="text-ink">{target.role_name}</b> to populate priorities.
                </p>
                <Link to="/career" className="ts-button ts-button-sm">
                  Run analysis
                </Link>
              </div>
            ) : priorityGaps.length === 0 ? (
              <div className="flex h-full items-center py-6 text-[13px] text-ink-muted">
                No high or medium priority gaps remaining for {target.role_name}.
              </div>
            ) : (
              <ul className="divide-y divide-line-subtle">
                {priorityGaps.slice(0, 5).map((gap) => (
                  <li key={gap.skill_id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          gap.priority === 'high' ? 'bg-status-neg' : 'bg-status-warn'
                        }`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-semibold text-ink">{gap.skill_name}</p>
                        <p className="truncate text-[11.5px] text-ink-muted tabular-nums">
                          {gap.requirement_frequency.toFixed(0)}% of role listings · {gap.category}
                        </p>
                      </div>
                    </div>
                    <Badge tone={gap.priority === 'high' ? 'red' : 'amber'}>
                      {gap.priority ?? 'medium'}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </motion.article>

        {/* NXT: Halden tinted "Next up" action card */}
        <motion.article
          {...land(4)}
          className="hd-card flex flex-col"
          style={{
            gridArea: 'nxt',
            background: 'var(--hd-soft)',
            borderColor: 'rgba(85, 200, 212, 0.25)',
          }}
          aria-labelledby="sc-h-nxt"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 id="sc-h-nxt" className="text-[12px] font-bold uppercase tracking-[0.08em] text-[var(--hd-ink-accent)]">
              Next up
            </h2>
            <span className="rounded-md bg-surface/65 px-2 py-0.5 text-[11px] font-bold text-ink">
              {primaryPlan ? 'Roadmap' : 'Setup'}
            </span>
          </div>

          {nextPlanItem ? (
            <div className="mt-4 flex flex-1 flex-col">
              <p className="text-[19px] font-extrabold leading-[1.2] tracking-[-0.025em] text-ink">
                {nextPlanItem.skill_name}
              </p>
              <p className="mt-2 text-[12.5px] leading-relaxed text-ink-secondary">
                {completedCount} of {totalPlanItems} steps done in “{primaryPlan?.title}”.
                {nextPlanItem.estimated_hours ? ` Estimated ~${nextPlanItem.estimated_hours}h.` : ''}
              </p>
              <div className="mt-4 flex flex-wrap gap-1.5">
                <Badge tone={nextPlanItem.priority === 'high' ? 'red' : 'amber'}>
                  {nextPlanItem.priority}
                </Badge>
                <Badge tone={nextPlanItem.status === 'in_progress' ? 'blue' : 'slate'}>
                  {nextPlanItem.status === 'in_progress' ? 'In progress' : 'To do'}
                </Badge>
              </div>
              <Link
                to="/planner"
                className="mt-auto inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-[11px] bg-[#12707a] px-4 text-[13px] font-bold text-[#f1f8f8] transition-colors hover:bg-[#0d4f57]"
              >
                Continue roadmap <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <div className="mt-4 flex flex-1 flex-col">
              <p className="text-[19px] font-extrabold leading-[1.2] tracking-[-0.025em] text-ink">
                {skills.length === 0
                  ? 'Add your skills'
                  : !target
                    ? 'Choose a target role'
                    : 'Generate a roadmap'}
              </p>
              <p className="mt-2 text-[12.5px] leading-relaxed text-ink-secondary">
                {skills.length === 0
                  ? 'Save your current proficiency levels so SkillCurrent can score real gaps.'
                  : !target
                    ? 'Pick the role you’re aiming for to benchmark against stored listings.'
                    : 'Turn ranked gaps into an ordered checklist with study hours and milestones.'}
              </p>
              <Link
                to={skills.length === 0 ? '/settings' : !target ? '/career' : '/planner'}
                className="mt-auto inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-[11px] bg-[#12707a] px-4 text-[13px] font-bold text-[#f1f8f8] transition-colors hover:bg-[#0d4f57]"
              >
                {skills.length === 0 ? 'Open profile' : !target ? 'Pick target role' : 'Create plan'}
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
          )}
        </motion.article>

        {/* QUO: Active roadmap OR Saved skills breakdown */}
        <motion.article
          {...land(5)}
          className="hd-card flex flex-col"
          style={{ gridArea: 'quo' }}
          aria-labelledby="sc-h-quo"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="sc-h-quo" className="text-[15.5px] font-bold tracking-[-0.02em] text-ink">
                {primaryPlan ? 'Active roadmap' : 'Saved skill profile'}
              </h2>
              <p className="mt-0.5 text-[12.5px] text-ink-muted">
                {primaryPlan
                  ? primaryPlan.title
                  : `${skills.length} ${skills.length === 1 ? 'skill' : 'skills'} tracked across proficiency tiers`}
              </p>
            </div>
            <Link
              to={primaryPlan ? '/plans' : '/settings'}
              className="text-[12.5px] font-bold text-[var(--hd-ink-accent)] hover:underline hover:underline-offset-[3px]"
            >
              {primaryPlan ? 'All plans' : 'Edit skills'}
            </Link>
          </div>

          <div className="mt-4 flex-1">
            {plans.loading && !plans.data ? (
              <Spinner label="Loading roadmap" />
            ) : primaryPlan ? (
              <div>
                <div className="mb-2 flex items-center justify-between text-xs text-ink-muted tabular-nums">
                  <span>
                    {completedCount} of {totalPlanItems} steps completed
                  </span>
                  <span className="font-bold text-ink">{overallProgress.toFixed(0)}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-subtle">
                  <motion.div
                    className="h-full origin-left rounded-full bg-status-pos"
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: Math.min(1, overallProgress / 100) }}
                    transition={{ duration: 0.9, ease: EASE, delay: 0.3 }}
                  />
                </div>
                <ul className="mt-4 divide-y divide-line-subtle">
                  {primaryPlan.items.slice(0, 4).map((item) => {
                    const done = item.status === 'completed'
                    const active = item.status === 'in_progress'
                    return (
                      <li key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                        <div className="flex min-w-0 items-center gap-2.5">
                          {done ? (
                            <CheckCircle2 size={15} className="shrink-0 text-status-pos" aria-hidden="true" />
                          ) : active ? (
                            <PlayCircle size={15} className="shrink-0 text-[var(--hd-ink-accent)]" aria-hidden="true" />
                          ) : (
                            <Circle size={15} className="shrink-0 text-ink-faint" aria-hidden="true" />
                          )}
                          <span
                            className={`truncate text-[13px] ${
                              done ? 'text-ink-muted line-through' : 'font-semibold text-ink'
                            }`}
                          >
                            {item.skill_name}
                          </span>
                        </div>
                        <Badge tone={done ? 'green' : active ? 'blue' : 'slate'}>
                          {done ? 'Done' : active ? 'Active' : 'To do'}
                        </Badge>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ) : (
              <ul className="space-y-3">
                {skillLevels.map((tier) => {
                  const pct = skills.length > 0 ? (tier.count / skills.length) * 100 : 0
                  return (
                    <li key={tier.id}>
                      <div className="mb-1 flex items-center justify-between text-[12.5px]">
                        <span className="font-semibold text-ink">{tier.label}</span>
                        <span className="text-ink-muted tabular-nums">{tier.count}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-subtle">
                        <motion.div
                          className="h-full origin-left rounded-full"
                          style={{ backgroundColor: tier.color }}
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: pct / 100 }}
                          transition={{ duration: 0.75, ease: EASE, delay: 0.25 }}
                        />
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </motion.article>

        {/* AST: Halden-style Assist card */}
        <motion.article
          {...land(6)}
          className="hd-card flex flex-col"
          style={{ gridArea: 'ast' }}
          aria-labelledby="sc-h-ast"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-[var(--hd-soft)] text-[var(--hd-ink-accent)]">
                <Sparkles size={14} aria-hidden="true" />
              </span>
              <h2 id="sc-h-ast" className="text-[15.5px] font-bold tracking-[-0.02em] text-ink">
                Gap insights
              </h2>
            </div>
            <Link
              to="/career"
              className="text-[12.5px] font-bold text-[var(--hd-ink-accent)] hover:underline hover:underline-offset-[3px]"
            >
              Review
            </Link>
          </div>

          {priorities.data && priorityGaps.length > 0 ? (
            <div className="mt-4 flex flex-1 flex-col gap-3">
              {priorityGaps.slice(0, 2).map((gap) => (
                <div
                  key={gap.skill_id}
                  className="rounded-xl border border-line bg-subtle/45 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-[13px] font-bold text-ink">{gap.skill_name}</p>
                    <span className="text-[11px] font-bold text-[var(--hd-ink-accent)] tabular-nums">
                      {gap.demand_percentage.toFixed(0)}% demand
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-ink-muted">
                    {gap.explanation}
                  </p>
                </div>
              ))}
              <p className="mt-auto text-[11.5px] leading-relaxed text-ink-faint">
                Scored strictly from stored listing frequency, proficiency gap, and demand share.
              </p>
            </div>
          ) : (
            <div className="mt-4 flex flex-1 flex-col justify-between gap-3">
              <p className="text-[13px] leading-relaxed text-ink-muted">
                {priorities.data
                  ? 'All tracked role requirements look covered based on your self-assessed proficiency.'
                  : 'Run Career analysis to surface transparent explanations for why each skill is prioritized.'}
              </p>
              <Link
                to="/roles"
                className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[var(--hd-ink-accent)] hover:underline hover:underline-offset-[3px]"
              >
                <Compass size={14} aria-hidden="true" /> Compare target roles
              </Link>
            </div>
          )}
        </motion.article>

        {/* DIAL: Dataset scope & quick jumps */}
        <motion.article
          {...land(7)}
          className="hd-card flex flex-col"
          style={{ gridArea: 'dial' }}
          aria-labelledby="sc-h-dial"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 id="sc-h-dial" className="text-[15.5px] font-bold tracking-[-0.02em] text-ink">
              Dataset scope
            </h2>
            <Database size={15} className="text-[var(--hd-ink-accent)]" aria-hidden="true" />
          </div>

          {overview.data ? (
            <div className="mt-4 space-y-2.5 text-[12.5px]">
              <div className="flex items-center justify-between border-b border-line-subtle pb-2">
                <span className="text-ink-muted">Synthetic sample</span>
                <b className="font-bold text-ink tabular-nums">
                  {overview.data.summary.sample_listings.toLocaleString()}
                </b>
              </div>
              <div className="flex items-center justify-between border-b border-line-subtle pb-2">
                <span className="text-ink-muted">Imported listings</span>
                <b className="font-bold text-ink tabular-nums">
                  {overview.data.summary.real_listings.toLocaleString()}
                </b>
              </div>
              <div className="flex items-center justify-between border-b border-line-subtle pb-2">
                <span className="text-ink-muted">Avg skills / listing</span>
                <b className="font-bold text-ink tabular-nums">
                  {overview.data.summary.avg_skills_per_listing.toFixed(1)}
                </b>
              </div>
              <div className="flex items-center justify-between pb-1">
                <span className="text-ink-muted">Window</span>
                <span className="font-semibold text-ink tabular-nums">
                  {overview.data.date_range.from ?? '—'} → {overview.data.date_range.to ?? '—'}
                </span>
              </div>
            </div>
          ) : (
            <p className="mt-4 text-xs text-ink-muted">Loading provenance…</p>
          )}

          <div className="mt-auto flex flex-wrap gap-1.5 pt-4">
            {[
              { to: '/jobs', label: 'Jobs' },
              { to: '/roles', label: 'Roles' },
              { to: '/emerging', label: 'Emerging' },
              { to: '/relationships', label: 'Graph' },
              { to: '/sources', label: 'Sources' },
            ].map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="rounded-lg border border-line bg-subtle/60 px-2.5 py-1 text-[11.5px] font-semibold text-ink-secondary transition-colors hover:border-line-strong hover:bg-subtle hover:text-ink"
              >
                {item.label}
              </Link>
            ))}
          </div>
        </motion.article>
      </div>
    </div>
  )
}
