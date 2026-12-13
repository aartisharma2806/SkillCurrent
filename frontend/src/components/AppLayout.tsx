import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  Bell,
  BookOpenCheck,
  BriefcaseBusiness,
  Database,
  GraduationCap,
  LayoutDashboard,
  LineChart,
  LogOut,
  Menu,
  Network,
  Search,
  Settings,
  Sparkles,
  Target,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '../lib/auth'
import { get } from '../lib/api'
import type { Overview } from '../lib/types'

const NAV = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/jobs', label: 'Job Listings', icon: BriefcaseBusiness },
  { to: '/demand', label: 'Skill Demand', icon: BarChart3 },
  { to: '/emerging', label: 'Emerging Skills', icon: Sparkles },
  { to: '/relationships', label: 'Skill Relationships', icon: Network },
  { to: '/career', label: 'Career Analysis', icon: Target },
  { to: '/roles', label: 'Target Roles', icon: Users },
  { to: '/planner', label: 'Learning Planner', icon: GraduationCap },
  { to: '/plans', label: 'Saved Plans', icon: BookOpenCheck },
  { to: '/sources', label: 'Data Sources', icon: Database },
  { to: '/settings', label: 'Settings', icon: Settings },
]

export function AppLayout() {
  const { user, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [overview, setOverview] = useState<Overview | null>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setMobileOpen(false)
    setNotificationsOpen(false)
    setProfileOpen(false)
  }, [location.pathname])

  useEffect(() => {
    get<Overview>('/overview')
      .then(setOverview)
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(event.target as Node)) {
        setNotificationsOpen(false)
        setProfileOpen(false)
      }
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  const notifications = useMemo(() => {
    if (!overview) return []
    const items = [
      {
        title: 'Analytics recomputed from the database',
        body: `${overview.summary.total_listings.toLocaleString()} listings · ${overview.summary.unique_skills} skills observed.`,
      },
      {
        title: 'Data kind: sample dataset',
        body: 'Listings come from the labelled synthetic sample until a licensed source is imported.',
      },
    ]
    if (overview.date_range.from) {
      items.push({
        title: 'Listing date range',
        body: `${overview.date_range.from} to ${overview.date_range.to}.`,
      })
    }
    return items
  }, [overview])

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault()
    navigate(`/jobs?search=${encodeURIComponent(search)}`)
  }

  return (
    <div className="min-h-screen bg-[#f7f9fc]">
      {/* sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 transform border-r border-navy-100 bg-white transition-transform duration-200 lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center gap-2 border-b border-navy-100 px-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy-900 text-white">
            <LineChart size={17} />
          </div>
          <div>
            <p className="text-sm font-semibold leading-tight text-navy-900">SkillCurrent</p>
            <p className="text-[10px] uppercase tracking-widest text-navy-400">Career intelligence</p>
          </div>
          <button
            className="ml-auto rounded-md p-1 text-navy-400 hover:bg-navy-50 lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="flex h-[calc(100vh-4rem)] flex-col gap-0.5 overflow-y-auto px-3 py-4">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
                  isActive
                    ? 'bg-navy-50 font-semibold text-navy-900'
                    : 'font-medium text-navy-500 hover:bg-navy-50/70 hover:text-navy-800'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon size={17} className={isActive ? 'text-teal-600' : 'text-navy-400'} />
                  {label}
                </>
              )}
            </NavLink>
          ))}
          <div className="mt-auto rounded-lg border border-navy-100 bg-navy-50/60 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-navy-500">Data status</p>
            <p className="mt-1 text-xs text-navy-500">
              {overview
                ? `${overview.summary.total_listings.toLocaleString()} listings · ${overview.summary.unique_skills} skills`
                : 'Loading…'}
            </p>
            <p className="mt-1 text-[11px] text-navy-400">
              {overview?.summary.data_kind === 'sample' ? 'Synthetic sample data' : 'Mixed sources'}
            </p>
          </div>
        </nav>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-30 bg-navy-900/30 lg:hidden" onClick={() => setMobileOpen(false)} />
      )}

      <div className="lg:pl-64">
        {/* top bar */}
        <header className="sticky top-0 z-20 border-b border-navy-100 bg-white/95 backdrop-blur">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
            <button
              className="rounded-md p-1.5 text-navy-500 hover:bg-navy-50 lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={20} />
            </button>

            <form onSubmit={submitSearch} className="relative hidden w-full max-w-md md:block">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-navy-300" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search job titles, companies or descriptions"
                className="input pl-9"
              />
            </form>

            {user?.preferred_role && (
              <div className="ml-auto hidden items-center gap-2 rounded-lg border border-navy-100 bg-white px-3 py-1.5 text-xs text-navy-500 xl:flex">
                <Target size={14} className="text-teal-600" />
                Target role
                <span className="font-semibold text-navy-800">{user.preferred_role}</span>
              </div>
            )}

            <div className="ml-auto flex items-center gap-1 xl:ml-0" ref={panelRef}>
              <div className="relative">
                <button
                  className="relative rounded-lg p-2 text-navy-500 hover:bg-navy-50"
                  onClick={() => {
                    setNotificationsOpen((open) => !open)
                    setProfileOpen(false)
                  }}
                  aria-label="Notifications"
                >
                  <Bell size={18} />
                  {notifications.length > 0 && (
                    <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-teal-500" />
                  )}
                </button>
                {notificationsOpen && (
                  <div className="absolute right-0 mt-2 w-80 animate-in rounded-xl border border-navy-100 bg-white p-2 shadow-raised">
                    <p className="px-2 py-1 text-xs font-semibold uppercase tracking-wide text-navy-400">
                      Notifications
                    </p>
                    {notifications.map((item) => (
                      <div key={item.title} className="rounded-lg px-2 py-2 hover:bg-navy-50">
                        <p className="text-sm font-medium text-navy-800">{item.title}</p>
                        <p className="mt-0.5 text-xs text-navy-500">{item.body}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="relative">
                <button
                  className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-navy-50"
                  onClick={() => {
                    setProfileOpen((open) => !open)
                    setNotificationsOpen(false)
                  }}
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-navy-900 text-xs font-semibold text-white">
                    {user?.name?.slice(0, 2).toUpperCase() ?? 'SC'}
                  </span>
                  <span className="hidden text-left sm:block">
                    <span className="block text-xs font-semibold leading-tight text-navy-800">{user?.name}</span>
                    <span className="block text-[11px] capitalize leading-tight text-navy-400">{user?.role}</span>
                  </span>
                </button>
                {profileOpen && (
                  <div className="absolute right-0 mt-2 w-56 animate-in rounded-xl border border-navy-100 bg-white p-1.5 shadow-raised">
                    <div className="px-2 py-1.5">
                      <p className="truncate text-sm font-medium text-navy-800">{user?.name}</p>
                      <p className="truncate text-xs text-navy-400">{user?.email}</p>
                    </div>
                    <Link
                      to="/settings"
                      className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm text-navy-600 hover:bg-navy-50"
                    >
                      <Settings size={15} /> Profile settings
                    </Link>
                    <button
                      onClick={logout}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm text-rose-600 hover:bg-rose-50"
                    >
                      <LogOut size={15} /> Sign out
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
