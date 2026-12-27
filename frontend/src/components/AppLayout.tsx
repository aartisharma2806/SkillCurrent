import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import {
  Bell,
  Bookmark,
  BookMarked,
  BriefcaseBusiness,
  ChevronDown,
  Compass,
  Database,
  Globe,
  GraduationCap,
  Laptop,
  LayoutDashboard,
  LogOut,
  Moon,
  MoreHorizontal,
  Network,
  Search,
  Settings,
  Sparkles,
  Sun,
  Target,
  TrendingUp,
  X,
} from 'lucide-react'
import { useAuth } from '../lib/auth'
import { get } from '../lib/api'
import type { Overview } from '../lib/types'
import { Brand } from './Brand'
import { LightDroplets } from './LightDroplets'
import { RandomLetterSwap } from './RandomLetterSwap'
import { RelayField } from './RelayField'

type NavItem = {
  to: string
  label: string
  shortLabel?: string
  icon: typeof LayoutDashboard
  description?: string
}

const PRIMARY_NAV: NavItem[] = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { to: '/jobs', label: 'Jobs', icon: BriefcaseBusiness },
  { to: '/internships', label: 'Internships', icon: Laptop },
  { to: '/career', label: 'Career', icon: Target },
  { to: '/planner', label: 'Roadmap', icon: GraduationCap },
]

const MORE_NAV: NavItem[] = [
  { to: '/saved', label: 'Saved tracker', icon: Bookmark, description: 'Saved internships, jobs & status' },
  { to: '/demand', label: 'Skill trends', icon: TrendingUp, description: 'Demand share across listings' },
  { to: '/roles', label: 'Target roles', icon: Compass, description: 'Compare required role skills' },
  { to: '/emerging', label: 'Emerging skills', icon: Sparkles, description: 'Fastest rising demand shifts' },
  { to: '/market', label: 'Market overview', icon: Globe, description: 'Broad hiring distribution' },
  { to: '/relationships', label: 'Skill relationships', icon: Network, description: 'Co-occurring skill clusters' },
  { to: '/plans', label: 'Saved plans', icon: BookMarked, description: 'Manage all learning roadmaps' },
  { to: '/sources', label: 'Data sources', icon: Database, description: 'Sample vs imported audits' },
  { to: '/settings', label: 'Profile & settings', icon: Settings, description: 'Account and saved skills' },
]

const MOBILE_PRIMARY_NAV: NavItem[] = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { to: '/jobs', label: 'Jobs', icon: BriefcaseBusiness },
  { to: '/internships', label: 'Interns', icon: Laptop },
  { to: '/career', label: 'Career', icon: Target },
]

const MOBILE_MORE_NAV: NavItem[] = [
  { to: '/planner', label: 'Learning roadmap', icon: GraduationCap, description: 'Ordered skill study checklist' },
  ...MORE_NAV,
]

const THEME_KEY = 'skillcurrent.dashboard_theme'
const EASE_IO: [number, number, number, number] = [0.65, 0, 0.35, 1]

let statusCache: Overview | null = null

function readInitialTheme(): 'dark' | 'light' {
  if (typeof window === 'undefined') return 'dark'
  try {
    const saved = window.localStorage.getItem(THEME_KEY)
    return saved === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

export function AppLayout() {
  const { user, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  const [theme, setTheme] = useState<'dark' | 'light'>(readInitialTheme)
  const [search, setSearch] = useState('')
  const [moreOpen, setMoreOpen] = useState(false)
  const [statusOpen, setStatusOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false)
  const [overview, setOverview] = useState<Overview | null>(statusCache)

  const moreRef = useRef<HTMLDivElement>(null)
  const statusRef = useRef<HTMLDivElement>(null)
  const profileRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  const isDark = theme === 'dark'

  useEffect(() => {
    try {
      window.localStorage.setItem(THEME_KEY, theme)
    } catch {
      // Ignore storage access errors in private browsing.
    }
  }, [theme])

  useEffect(() => {
    if (statusCache) return
    let active = true
    get<Overview>('/overview')
      .then((data) => {
        statusCache = data
        if (active) setOverview(data)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    setMoreOpen(false)
    setStatusOpen(false)
    setProfileOpen(false)
    setMobileMoreOpen(false)
  }, [location.pathname])

  useEffect(() => {
    const onMouseDown = (event: MouseEvent) => {
      const target = event.target as Node
      if (moreRef.current && !moreRef.current.contains(target)) setMoreOpen(false)
      if (statusRef.current && !statusRef.current.contains(target)) setStatusOpen(false)
      if (profileRef.current && !profileRef.current.contains(target)) setProfileOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMoreOpen(false)
        setStatusOpen(false)
        setProfileOpen(false)
        setMobileMoreOpen(false)
      }
      if (
        event.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        event.preventDefault()
        searchRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', onMouseDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onMouseDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  const activeMoreItem = useMemo(
    () => MORE_NAV.find((item) => location.pathname === item.to) ?? null,
    [location.pathname],
  )
  const mobileMoreActive = useMemo(
    () => MOBILE_MORE_NAV.some((item) => location.pathname === item.to),
    [location.pathname],
  )

  const sampleOnly = overview ? overview.summary.real_listings === 0 : false
  const initials = user?.name
    ? user.name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0] ?? '')
        .join('')
        .toUpperCase()
    : 'SC'

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = search.trim()
    navigate(trimmed ? `/jobs?search=${encodeURIComponent(trimmed)}` : '/jobs')
  }

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
  }

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={`sc-glass-shell hd-root relative min-h-screen overflow-x-clip bg-canvas text-ink transition-colors duration-300 ${
          isDark ? 'dark hd-dark' : ''
        }`}
      >
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[120] focus:rounded-lg focus:bg-accent focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
        >
          Skip to content
        </a>

        {/* Full-viewport atmospheric background behind frosted glass surfaces */}
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
          {isDark ? (
            <>
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'radial-gradient(62% 50% at 14% -4%, rgba(22, 162, 176, 0.24), transparent 72%), radial-gradient(54% 48% at 92% 6%, rgba(11, 107, 107, 0.28), transparent 70%), radial-gradient(55% 45% at 55% 108%, rgba(15, 76, 92, 0.24), transparent 72%), linear-gradient(180deg, #06101B 0%, #07121E 50%, #050C14 100%)',
                }}
              />
              <RelayField className="opacity-70" />
              <LightDroplets count={24} className="opacity-45" />
            </>
          ) : (
            <div
              className="absolute inset-0"
              style={{
                background:
                  'radial-gradient(55% 45% at 88% -8%, rgba(18, 112, 122, 0.08), transparent 70%), radial-gradient(45% 40% at 8% 100%, rgba(18, 112, 122, 0.05), transparent 70%)',
              }}
            />
          )}
        </div>

        {/* Halden-inspired sticky frosted top bar */}
        <header
          className="sticky top-0 z-40 border-b border-line/80 transition-colors"
          style={{
            background: 'var(--hd-bar)',
            backdropFilter: 'blur(20px) saturate(150%)',
            WebkitBackdropFilter: 'blur(20px) saturate(150%)',
          }}
        >
          <div className="mx-auto flex h-16 max-w-[1380px] items-center gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex shrink-0 items-center">
              <Brand to="/dashboard" size="sm" invert={isDark} />
            </div>

            {/* Desktop sliding-pill primary navigation */}
            <nav
              aria-label="Main navigation"
              className="hidden items-center gap-1 rounded-[13px] border border-line bg-subtle/60 p-1 lg:ml-3 lg:flex"
            >
              {PRIMARY_NAV.map((item) => {
                const Icon = item.icon
                const active = location.pathname === item.to
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={`relative isolate inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-[9px] px-3 text-[13px] transition-colors ${
                      active ? 'font-semibold text-ink' : 'font-medium text-ink-muted hover:text-ink'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="sc-nav-pill"
                        className="absolute inset-0 -z-10 rounded-[9px] border border-line-strong bg-surface shadow-[0_1px_3px_rgb(0_0_0/0.16)]"
                        transition={{ duration: 0.42, ease: EASE_IO }}
                      />
                    )}
                    <Icon
                      size={14}
                      strokeWidth={active ? 2.1 : 1.75}
                      className={active ? 'text-[var(--hd-ink-accent)]' : 'opacity-75'}
                      aria-hidden="true"
                    />
                    <RandomLetterSwap
                      label={item.label}
                      staggerDuration={0.016}
                      transition={{ duration: 0.45, type: 'spring' }}
                    />
                  </NavLink>
                )
              })}

              {/* More menu exposing remaining 7 authenticated routes */}
              <div className="relative" ref={moreRef}>
                <button
                  type="button"
                  onClick={() => setMoreOpen((open) => !open)}
                  aria-haspopup="menu"
                  aria-expanded={moreOpen}
                  className={`relative isolate inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-[9px] px-3 text-[13px] transition-colors ${
                    activeMoreItem ? 'font-semibold text-ink' : 'font-medium text-ink-muted hover:text-ink'
                  }`}
                >
                  {activeMoreItem && (
                    <motion.span
                      layoutId="sc-nav-pill"
                      className="absolute inset-0 -z-10 rounded-[9px] border border-line-strong bg-surface shadow-[0_1px_3px_rgb(0_0_0/0.16)]"
                      transition={{ duration: 0.42, ease: EASE_IO }}
                    />
                  )}
                  <span className="max-w-[110px] truncate">
                    {activeMoreItem ? activeMoreItem.label : 'More'}
                  </span>
                  <ChevronDown
                    size={13}
                    className={`transition-transform duration-200 ${moreOpen ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>

                <AnimatePresence>
                  {moreOpen && (
                    <motion.div
                      role="menu"
                      initial={{ opacity: 0, y: 6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.98 }}
                      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute left-0 mt-2.5 w-72 overflow-hidden rounded-2xl border border-line-strong bg-surface/95 p-1.5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.6)] backdrop-blur-2xl"
                    >
                      <p className="px-3 pb-1.5 pt-2 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-faint">
                        Explore & tools
                      </p>
                      {MORE_NAV.map((item) => {
                        const Icon = item.icon
                        const active = location.pathname === item.to
                        return (
                          <Link
                            key={item.to}
                            to={item.to}
                            role="menuitem"
                            className={`flex items-start gap-2.5 rounded-xl px-2.5 py-2 transition-colors ${
                              active
                                ? 'bg-accent-soft text-ink ring-1 ring-accent-border/60'
                                : 'text-ink-secondary hover:bg-subtle hover:text-ink'
                            }`}
                          >
                            <span
                              className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                                active
                                  ? 'border-accent-border bg-accent-soft text-[var(--hd-ink-accent)]'
                                  : 'border-line bg-canvas/60 text-ink-muted'
                              }`}
                            >
                              <Icon size={14} aria-hidden="true" />
                            </span>
                            <span className="min-w-0">
                              <span className="block text-[13px] font-semibold leading-tight text-ink">
                                {item.label}
                              </span>
                              {item.description && (
                                <span className="mt-0.5 block text-[11.5px] leading-snug text-ink-muted">
                                  {item.description}
                                </span>
                              )}
                            </span>
                          </Link>
                        )
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </nav>

            {/* Right utility cluster */}
            <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-1.5 sm:gap-2 lg:flex-none">
              <form
                onSubmit={submitSearch}
                className="relative min-w-0 flex-1 max-w-[190px] sm:max-w-[230px] xl:max-w-[270px]"
                role="search"
              >
                <Search
                  size={14}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint"
                  aria-hidden="true"
                />
                <input
                  ref={searchRef}
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search jobs, skills…"
                  className="h-9 w-full rounded-[10px] border border-line bg-subtle/70 pl-8 pr-8 text-[13px] text-ink outline-none transition placeholder:text-ink-faint hover:border-line-strong focus:border-accent focus:bg-surface focus:ring-2 focus:ring-accent/20"
                  aria-label="Search jobs"
                />
                <kbd
                  aria-hidden="true"
                  className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 rounded border border-line bg-surface/80 px-1.5 py-0.5 font-sans text-[10px] font-medium text-ink-muted sm:inline-block"
                >
                  /
                </kbd>
              </form>

              {/* Dataset status bell popover */}
              <div className="relative" ref={statusRef}>
                <button
                  type="button"
                  onClick={() => setStatusOpen((open) => !open)}
                  aria-haspopup="dialog"
                  aria-expanded={statusOpen}
                  aria-label="Dataset status"
                  className="relative grid h-9 w-9 shrink-0 place-items-center rounded-[10px] border border-line bg-subtle/60 text-ink-secondary transition-colors hover:border-line-strong hover:bg-subtle hover:text-ink"
                >
                  <Bell size={16} aria-hidden="true" />
                  {overview && (
                    <span
                      aria-hidden="true"
                      className={`absolute right-2 top-2 h-2 w-2 rounded-full ring-2 ring-surface ${
                        sampleOnly ? 'bg-status-warn' : 'bg-status-pos'
                      }`}
                    />
                  )}
                </button>

                <AnimatePresence>
                  {statusOpen && (
                    <motion.div
                      role="dialog"
                      aria-label="Dataset status details"
                      initial={{ opacity: 0, y: 6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.98 }}
                      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute right-0 mt-2.5 w-72 overflow-hidden rounded-2xl border border-line-strong bg-surface/95 p-4 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.6)] backdrop-blur-2xl"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold uppercase tracking-[0.07em] text-ink-muted">
                          Dataset status
                        </span>
                        {overview && (
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                              sampleOnly
                                ? 'border-status-warn-border bg-status-warn-soft text-status-warn-ink'
                                : 'border-status-pos-border bg-status-pos-soft text-status-pos-ink'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                sampleOnly ? 'bg-status-warn' : 'bg-status-pos'
                              }`}
                              aria-hidden="true"
                            />
                            {sampleOnly ? 'Sample only' : 'Synced'}
                          </span>
                        )}
                      </div>

                      {overview ? (
                        <div className="mt-3 space-y-2.5">
                          <div>
                            <p className="text-[15px] font-bold text-ink tabular-nums">
                              {overview.summary.total_listings.toLocaleString()} listings ·{' '}
                              {overview.summary.unique_skills} skills
                            </p>
                            <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
                              {overview.summary.sample_listings.toLocaleString()} synthetic sample ·{' '}
                              {overview.summary.real_listings.toLocaleString()} imported
                            </p>
                          </div>
                          <div className="flex items-center justify-between border-t border-line-subtle pt-2.5 text-xs text-ink-muted tabular-nums">
                            <span>Window</span>
                            <span className="font-medium text-ink">
                              {overview.date_range.from ?? '—'} → {overview.date_range.to ?? '—'}
                            </span>
                          </div>
                          {sampleOnly && (
                            <p className="rounded-xl border border-status-warn-border bg-status-warn-soft px-3 py-2 text-[11.5px] leading-relaxed text-status-warn-ink">
                              Showing starter sample listings. Import CSV or API feeds in Data sources to track live postings.
                            </p>
                          )}
                          <Link
                            to="/sources"
                            className="flex h-9 items-center justify-center rounded-[10px] border border-line-strong bg-subtle/80 text-xs font-semibold text-ink transition-colors hover:bg-subtle"
                          >
                            Manage data sources
                          </Link>
                        </div>
                      ) : (
                        <p className="mt-3 text-xs text-ink-muted">Checking active dataset…</p>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Theme toggle */}
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={isDark ? 'Switch to light theme' : 'Switch to dark glass theme'}
                title={isDark ? 'Light mode' : 'Dark glass mode'}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] border border-line bg-subtle/60 text-ink-secondary transition-colors hover:border-line-strong hover:bg-subtle hover:text-ink"
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={theme}
                    initial={{ rotate: -40, opacity: 0, scale: 0.7 }}
                    animate={{ rotate: 0, opacity: 1, scale: 1 }}
                    exit={{ rotate: 40, opacity: 0, scale: 0.7 }}
                    transition={{ duration: 0.16 }}
                  >
                    {isDark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
                  </motion.span>
                </AnimatePresence>
              </button>

              {/* Settings shortcut (desktop) */}
              <Link
                to="/settings"
                aria-label="Profile and settings"
                title="Profile & settings"
                className="hidden h-9 w-9 shrink-0 place-items-center rounded-[10px] border border-line bg-subtle/60 text-ink-secondary transition-colors hover:border-line-strong hover:bg-subtle hover:text-ink sm:grid"
              >
                <Settings size={16} aria-hidden="true" />
              </Link>

              {/* Account menu */}
              <div className="relative" ref={profileRef}>
                <button
                  type="button"
                  onClick={() => setProfileOpen((open) => !open)}
                  aria-haspopup="menu"
                  aria-expanded={profileOpen}
                  aria-label="Account menu"
                  className="flex h-9 items-center gap-2 rounded-full border border-line bg-subtle/70 p-0.5 pr-1 transition-colors hover:border-line-strong xl:pr-2.5"
                >
                  <span
                    className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full text-[11px] font-bold text-[#082732]"
                    style={{ background: 'linear-gradient(135deg, #a8edf2 0%, #55b4bc 100%)' }}
                  >
                    {initials}
                  </span>
                  <span className="hidden max-w-[110px] truncate text-[12.5px] font-semibold text-ink xl:block">
                    {user?.name?.split(' ')[0] ?? 'Account'}
                  </span>
                </button>

                <AnimatePresence>
                  {profileOpen && (
                    <motion.div
                      role="menu"
                      initial={{ opacity: 0, y: 6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.98 }}
                      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute right-0 mt-2.5 w-60 overflow-hidden rounded-2xl border border-line-strong bg-surface/95 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.6)] backdrop-blur-2xl"
                    >
                      <div className="border-b border-line-subtle px-3.5 py-3">
                        <p className="truncate text-[13px] font-semibold text-ink">{user?.name}</p>
                        <p className="truncate text-xs text-ink-muted">{user?.email}</p>
                        {user?.preferred_role && (
                          <p className="mt-1.5 inline-flex items-center gap-1 rounded-md border border-accent-border/70 bg-accent-soft px-2 py-0.5 text-[10.5px] font-semibold text-[var(--hd-ink-accent)]">
                            <Target size={11} aria-hidden="true" />
                            <span className="max-w-[170px] truncate">{user.preferred_role}</span>
                          </p>
                        )}
                      </div>
                      <div className="p-1.5">
                        <Link
                          to="/settings"
                          role="menuitem"
                          className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-[13px] font-medium text-ink-secondary transition-colors hover:bg-subtle hover:text-ink"
                        >
                          <Settings size={15} aria-hidden="true" /> Profile & settings
                        </Link>
                        <Link
                          to="/saved"
                          role="menuitem"
                          className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-[13px] font-medium text-ink-secondary transition-colors hover:bg-subtle hover:text-ink"
                        >
                          <Bookmark size={15} aria-hidden="true" /> Saved tracker
                        </Link>
                        <Link
                          to="/plans"
                          role="menuitem"
                          className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-[13px] font-medium text-ink-secondary transition-colors hover:bg-subtle hover:text-ink"
                        >
                          <BookMarked size={15} aria-hidden="true" /> Saved plans
                        </Link>
                        <Link
                          to="/"
                          role="menuitem"
                          className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-[13px] font-medium text-ink-secondary transition-colors hover:bg-subtle hover:text-ink"
                        >
                          <LayoutDashboard size={15} aria-hidden="true" /> Public overview
                        </Link>
                        <div className="my-1 border-t border-line-subtle" />
                        <button
                          type="button"
                          onClick={logout}
                          role="menuitem"
                          className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-[13px] font-medium text-status-neg-ink transition-colors hover:bg-status-neg-soft"
                        >
                          <LogOut size={15} aria-hidden="true" /> Sign out
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </header>

        {/* Main route content */}
        <main
          id="main-content"
          className="relative z-10 mx-auto w-full max-w-[1380px] px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-12 lg:pt-7"
        >
          <Outlet />
        </main>

        {/* Floating mobile bottom dock (Halden pattern) */}
        <nav
          aria-label="Mobile navigation"
          className="fixed inset-x-3 bottom-3 z-40 flex items-center justify-between gap-1 rounded-2xl border border-line-strong bg-surface/90 p-1.5 shadow-[0_20px_50px_-15px_rgba(0,0,0,0.55)] backdrop-blur-2xl lg:hidden"
        >
          {MOBILE_PRIMARY_NAV.map((item) => {
            const Icon = item.icon
            const active = location.pathname === item.to
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={`relative flex flex-1 flex-col items-center gap-1 rounded-xl py-1.5 text-[10.5px] font-semibold transition-colors ${
                  active ? 'bg-accent-soft text-[var(--hd-ink-accent)]' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Icon size={17} strokeWidth={active ? 2.2 : 1.75} aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            )
          })}
          <button
            type="button"
            onClick={() => setMobileMoreOpen(true)}
            aria-expanded={mobileMoreOpen}
            className={`flex flex-1 flex-col items-center gap-1 rounded-xl py-1.5 text-[10.5px] font-semibold transition-colors ${
              mobileMoreActive ? 'bg-accent-soft text-[var(--hd-ink-accent)]' : 'text-ink-muted hover:text-ink'
            }`}
          >
            <MoreHorizontal size={17} aria-hidden="true" />
            <span>More</span>
          </button>
        </nav>

        {/* Mobile "More" slide-up sheet */}
        <AnimatePresence>
          {mobileMoreOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm lg:hidden"
                onClick={() => setMobileMoreOpen(false)}
                aria-hidden="true"
              />
              <motion.div
                role="dialog"
                aria-modal="true"
                aria-label="All pages"
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className="fixed inset-x-0 bottom-0 z-50 max-h-[82vh] overflow-y-auto rounded-t-3xl border-t border-line-strong bg-surface/95 px-4 pb-8 pt-4 shadow-2xl backdrop-blur-2xl lg:hidden"
              >
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-sm font-bold text-ink">All workspace pages</p>
                  <button
                    type="button"
                    onClick={() => setMobileMoreOpen(false)}
                    aria-label="Close menu"
                    className="grid h-8 w-8 place-items-center rounded-lg border border-line text-ink-muted hover:text-ink"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {MOBILE_MORE_NAV.map((item) => {
                    const Icon = item.icon
                    const active = location.pathname === item.to
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors ${
                          active
                            ? 'border-accent-border bg-accent-soft text-ink'
                            : 'border-line bg-subtle/40 text-ink-secondary hover:border-line-strong hover:text-ink'
                        }`}
                      >
                        <Icon
                          size={16}
                          className={active ? 'text-[var(--hd-ink-accent)]' : 'text-ink-muted'}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold text-ink">{item.label}</p>
                          {item.description && (
                            <p className="truncate text-[11px] text-ink-muted">{item.description}</p>
                          )}
                        </div>
                      </Link>
                    )
                  })}
                </div>
                <div className="mt-4 flex items-center gap-2 border-t border-line-subtle pt-4">
                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-line-strong bg-subtle/70 text-xs font-semibold text-ink"
                  >
                    {isDark ? <Sun size={15} /> : <Moon size={15} />}
                    {isDark ? 'Light mode' : 'Dark glass'}
                  </button>
                  <button
                    type="button"
                    onClick={logout}
                    className="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-status-neg-border bg-status-neg-soft text-xs font-semibold text-status-neg-ink"
                  >
                    <LogOut size={15} /> Sign out
                  </button>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  )
}
