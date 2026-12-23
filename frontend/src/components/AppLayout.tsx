import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  BookMarked,
  BriefcaseBusiness,
  Compass,
  Database,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Network,
  Search,
  Settings,
  Target,
  TrendingUp,
  X,
} from 'lucide-react'
import { useAuth } from '../lib/auth'
import { get } from '../lib/api'
import type { Overview } from '../lib/types'
import { Brand } from './Brand'

const GROUPS = [
  {
    label: 'Workspace',
    items: [
      { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
      { to: '/jobs', label: 'Explore jobs', icon: BriefcaseBusiness },
      { to: '/demand', label: 'Skill trends', icon: TrendingUp },
      { to: '/career', label: 'Career analysis', icon: Target },
      { to: '/roles', label: 'Target roles', icon: Compass },
    ],
  },
  {
    label: 'Learning',
    items: [
      { to: '/relationships', label: 'Skill relationships', icon: Network },
      { to: '/planner', label: 'Learning roadmap', icon: GraduationCap },
      { to: '/plans', label: 'Saved plans', icon: BookMarked },
    ],
  },
  {
    label: 'Account',
    items: [
      { to: '/sources', label: 'Data sources', icon: Database },
      { to: '/settings', label: 'Profile & settings', icon: Settings },
    ],
  },
]

let statusCache: Overview | null = null

function SidebarStatus() {
  const [overview, setOverview] = useState<Overview | null>(statusCache)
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

  if (!overview) return <span className="text-ink-faint">Checking dataset…</span>

  return (
    <Link to="/sources" className="block rounded-lg px-2.5 py-2 transition-colors hover:bg-subtle">
      <p className="text-xs font-medium text-ink tabular-nums">
        {overview.summary.total_listings.toLocaleString()} listings · {overview.summary.unique_skills} skills
      </p>
      <p className="mt-0.5 text-[11.5px] text-ink-muted tabular-nums">
        {overview.summary.sample_listings.toLocaleString()} sample ·{' '}
        {overview.summary.real_listings.toLocaleString()} imported
      </p>
    </Link>
  )
}

function SidebarNav() {
  return (
    <nav className="flex flex-1 flex-col overflow-y-auto px-3 pb-3 pt-4" aria-label="Main navigation">
      {GROUPS.map((group) => (
        <div key={group.label} className="mb-5">
          <p className="px-2.5 pb-1.5 text-[11.5px] font-medium text-ink-muted">{group.label}</p>
          <div className="space-y-0.5">
            {group.items.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] transition-colors ${
                    isActive
                      ? 'bg-accent-soft font-semibold text-ink'
                      : 'font-medium text-ink-secondary hover:bg-subtle hover:text-ink'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      aria-hidden="true"
                      className={`absolute left-0 h-4 w-[2.5px] rounded-r-full bg-accent transition-opacity ${
                        isActive ? 'opacity-100' : 'opacity-0'
                      }`}
                    />
                    <Icon
                      size={16}
                      strokeWidth={isActive ? 2 : 1.75}
                      className={isActive ? 'text-accent' : 'text-ink-faint group-hover:text-ink-secondary'}
                    />
                    <span className="truncate">{label}</span>
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </div>
      ))}

      <div className="mt-auto border-t border-line-subtle pt-3">
        <SidebarStatus />
      </div>
    </nav>
  )
}

export function AppLayout() {
  const { user, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [search, setSearch] = useState('')
  const panelRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setMobileOpen(false)
    setProfileOpen(false)
  }, [location.pathname])

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(event.target as Node)) {
        setProfileOpen(false)
      }
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setProfileOpen(false)
        setMobileOpen(false)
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
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = search.trim()
    navigate(trimmed ? `/jobs?search=${encodeURIComponent(trimmed)}` : '/jobs')
  }

  return (
    <div className="min-h-screen bg-canvas">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[120] focus:rounded-lg focus:bg-ink focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        Skip to content
      </a>

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[240px] flex-col border-r border-line bg-surface transition-transform duration-200 lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0 shadow-modal' : '-translate-x-full'
        }`}
        aria-label="Sidebar"
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-line-subtle px-4">
          <Brand to="/dashboard" size="sm" />
          <button
            type="button"
            className="rounded-lg p-1.5 text-ink-muted hover:bg-subtle hover:text-ink lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </button>
        </div>
        <SidebarNav />
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-ink/30 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <div className="lg:pl-[240px]">
        <header className="sticky top-0 z-20 border-b border-line bg-surface/95 backdrop-blur-sm">
          <div className="flex h-14 items-center gap-2.5 px-4 sm:px-6 lg:px-8">
            <button
              type="button"
              className="rounded-lg border border-line p-1.5 text-ink-secondary hover:bg-subtle hover:text-ink lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={18} />
            </button>

            <form onSubmit={submitSearch} className="relative min-w-0 flex-1 max-w-md" role="search">
              <Search
                size={14}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint"
              />
              <input
                ref={searchRef}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search jobs, companies, skills"
                className="h-9 w-full rounded-lg border border-line bg-canvas pl-8 pr-8 text-[13px] text-ink outline-none transition placeholder:text-ink-faint hover:border-line-strong focus:border-accent focus:bg-surface focus:ring-2 focus:ring-accent/15"
                aria-label="Search jobs"
              />
              <kbd
                aria-hidden="true"
                className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-line bg-surface px-1.5 py-0.5 font-sans text-[10px] font-medium text-ink-muted sm:inline-block"
              >
                /
              </kbd>
            </form>

            <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
              {user?.preferred_role && (
                <Link
                  to="/career"
                  className="hidden items-center gap-1.5 rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink-muted transition hover:border-line-strong hover:text-ink xl:inline-flex"
                >
                  <Target size={13} className="text-accent" />
                  <span>Target:</span>
                  <span className="max-w-[160px] truncate font-semibold text-ink">{user.preferred_role}</span>
                </Link>
              )}

              <div className="relative" ref={panelRef}>
                <button
                  type="button"
                  className="flex items-center gap-2 rounded-lg py-1 pl-1 pr-1.5 transition hover:bg-subtle sm:pr-2"
                  onClick={() => setProfileOpen((open) => !open)}
                  aria-haspopup="menu"
                  aria-expanded={profileOpen}
                  aria-label="Account menu"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink text-[11px] font-semibold text-white">
                    {user?.name?.slice(0, 2).toUpperCase() ?? 'SC'}
                  </span>
                  <span className="hidden text-left sm:block">
                    <span className="block max-w-[132px] truncate text-[13px] font-semibold leading-tight text-ink">
                      {user?.name}
                    </span>
                    <span className="block text-[11px] capitalize leading-tight text-ink-muted">{user?.role}</span>
                  </span>
                </button>
                {profileOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-1.5 w-56 animate-in overflow-hidden rounded-xl border border-line bg-surface shadow-raised"
                  >
                    <div className="border-b border-line-subtle px-3.5 py-2.5">
                      <p className="truncate text-[13px] font-semibold text-ink">{user?.name}</p>
                      <p className="truncate text-xs text-ink-muted">{user?.email}</p>
                    </div>
                    <div className="p-1">
                      <Link
                        to="/settings"
                        role="menuitem"
                        className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] text-ink-secondary hover:bg-subtle hover:text-ink"
                      >
                        <Settings size={15} /> Profile & settings
                      </Link>
                      <Link
                        to="/plans"
                        role="menuitem"
                        className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] text-ink-secondary hover:bg-subtle hover:text-ink"
                      >
                        <BookMarked size={15} /> Saved plans
                      </Link>
                      <Link
                        to="/"
                        role="menuitem"
                        className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] text-ink-secondary hover:bg-subtle hover:text-ink"
                      >
                        <LayoutDashboard size={15} /> Public overview
                      </Link>
                      <div className="my-1 border-t border-line-subtle" />
                      <button
                        type="button"
                        onClick={logout}
                        role="menuitem"
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] text-status-neg-ink hover:bg-status-neg-soft"
                      >
                        <LogOut size={15} /> Sign out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        <main id="main-content" className="mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
