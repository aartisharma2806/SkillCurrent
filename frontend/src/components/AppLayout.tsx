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
    label: 'Your dashboard',
    items: [
      { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
      { to: '/jobs', label: 'Explore Jobs', icon: BriefcaseBusiness },
      { to: '/demand', label: 'Skill Trends', icon: TrendingUp },
      { to: '/career', label: 'Career Analysis', icon: Target },
      { to: '/roles', label: 'Target Roles', icon: Compass },
    ],
  },
  {
    label: 'Your learning',
    items: [
      { to: '/relationships', label: 'Skill Relationships', icon: Network },
      { to: '/planner', label: 'My Learning Roadmap', icon: GraduationCap },
      { to: '/plans', label: 'Saved Plans', icon: BookMarked },
    ],
  },
  {
    label: 'Your account',
    items: [
      { to: '/sources', label: 'Data Sources', icon: Database },
      { to: '/settings', label: 'Profile & Settings', icon: Settings },
    ],
  },
]

function SidebarNav() {
  return (
    <nav className="flex h-full flex-col overflow-y-auto px-3 pb-4 pt-4" aria-label="Main navigation">
      {GROUPS.map((group) => (
        <div key={group.label} className="mb-4">
          <p className="px-3 pb-1.5 text-[9.5px] font-bold uppercase tracking-[0.16em] text-navy-400">
            {group.label}
          </p>
          <div className="space-y-0.5">
            {group.items.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `group relative flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] transition ${
                    isActive
                      ? 'bg-brand-500/15 font-semibold text-white shadow-[inset_0_0_0_1px_rgb(59_130_246/0.35)]'
                      : 'font-medium text-navy-300 hover:bg-white/5 hover:text-white'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={`absolute left-0 h-5 w-[3px] rounded-r-full bg-brand-600 transition-opacity ${
                        isActive ? 'opacity-100' : 'opacity-0'
                      }`}
                    />
                    <Icon
                      size={17}
                      className={isActive ? 'text-brand-400' : 'text-navy-400 group-hover:text-cyanx'}
                    />
                    <span className="truncate">{label}</span>
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </div>
      ))}

      <div className="mt-auto space-y-2.5">
        <div className="rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.05] to-transparent p-3.5">
          <p className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-navy-400">Data status</p>
          <p className="mt-1.5 text-[11px] font-medium leading-relaxed text-navy-200">
            <SidebarStatus />
          </p>
        </div>
        <Link
          to="/career"
          className="btn-primary flex items-center justify-center gap-1.5 text-[11.5px]"
        >
          <Target size={13} /> Check my skill gap
        </Link>
      </div>
    </nav>
  )
}

let statusCache: Overview | null = null

function SidebarStatus() {
  const [overview, setOverview] = useState<Overview | null>(statusCache)
  useEffect(() => {
    if (statusCache) return
    get<Overview>('/overview')
      .then((data) => {
        statusCache = data
        setOverview(data)
      })
      .catch(() => undefined)
  }, [])
  if (!overview) return <span className="text-navy-400">Loading data status…</span>
  return (
    <>
      {overview.summary.total_listings.toLocaleString()} listings · {overview.summary.unique_skills} skills
      <span className="mt-1 block text-[10px] font-normal text-navy-400">
        {overview.summary.sample_listings.toLocaleString()} synthetic ·{' '}
        {overview.summary.real_listings.toLocaleString()} imported
      </span>
    </>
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
    navigate(`/jobs?search=${encodeURIComponent(search)}`)
  }

  return (
    <div className="min-h-screen bg-[#0B1426]">
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[264px] flex-col border-r border-white/10 bg-[#0E1829] shadow-raisedDark transition-transform duration-300 lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-label="Sidebar"
      >
        <div className="flex h-[68px] shrink-0 items-center justify-between border-b border-white/10 bg-[#111D32]/60 px-5">
          <Brand to="/dashboard" />
          <button
            className="rounded-lg p-1.5 text-navy-400 hover:bg-white/5 hover:text-white lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
          >
            <X size={18} />
          </button>
        </div>
        <SidebarNav />
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#050A14]/60 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <div className="lg:pl-[264px]">
        <header className="sticky top-0 z-20 border-b border-white/10 bg-[#0B1426]/85 backdrop-blur-xl">
          <div className="flex h-[68px] items-center gap-3 px-4 sm:px-6">
            <button
              className="rounded-lg border border-white/10 p-1.5 text-navy-300 hover:bg-white/5 hover:text-white lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={19} />
            </button>

            <form onSubmit={submitSearch} className="relative hidden w-full max-w-md md:block" role="search">
              <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-navy-300" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search jobs by title, company or skill"
                className="input h-9 rounded-full pl-9 pr-4 text-xs"
                aria-label="Search jobs"
              />
            </form>

            <div className="ml-auto flex items-center gap-2 sm:gap-3">
              {user?.preferred_role && (
                <div className="hidden items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] text-navy-300 xl:flex">
                  <Target size={13} className="text-cyanx" />
                  Goal
                  <span className="max-w-[160px] truncate font-semibold text-white">{user.preferred_role}</span>
                </div>
              )}

              <div className="relative" ref={panelRef}>
                <button
                  className="flex items-center gap-2 rounded-full py-1 pl-1 pr-1 transition hover:bg-white/5 sm:pr-2"
                  onClick={() => setProfileOpen((open) => !open)}
                  aria-haspopup="menu"
                  aria-expanded={profileOpen}
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-[#087E83] text-[11px] font-bold text-white ring-2 ring-white/10">
                    {user?.name?.slice(0, 2).toUpperCase() ?? 'SC'}
                  </span>
                  <span className="hidden text-left sm:block">
                    <span className="block max-w-[140px] truncate text-xs font-semibold leading-tight text-white">
                      {user?.name}
                    </span>
                    <span className="block text-[10px] capitalize leading-tight text-navy-400">{user?.role}</span>
                  </span>
                </button>
                {profileOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-60 animate-in overflow-hidden rounded-2xl border border-[#243650] bg-[#111D32] shadow-raised"
                  >
                    <div className="border-b border-white/10 bg-white/[0.03] px-3.5 py-3">
                      <p className="truncate text-sm font-semibold text-white">{user?.name}</p>
                      <p className="truncate text-[11px] text-navy-400">{user?.email}</p>
                    </div>
                    <div className="p-1.5">
                      <Link
                        to="/settings"
                        role="menuitem"
                        className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] text-navy-200 hover:bg-white/5 hover:text-white"
                      >
                        <Settings size={15} /> Profile & settings
                      </Link>
                      <Link
                        to="/plans"
                        role="menuitem"
                        className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] text-navy-200 hover:bg-white/5 hover:text-white"
                      >
                        <BookMarked size={15} /> Saved plans
                      </Link>
                      <Link
                        to="/"
                        role="menuitem"
                        className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] text-navy-200 hover:bg-white/5 hover:text-white"
                      >
                        <LayoutDashboard size={15} /> Home page
                      </Link>
                      <button
                        onClick={logout}
                        role="menuitem"
                        className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] text-rose-300 hover:bg-rose-500/10"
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

        <main className="mx-auto w-full max-w-[1360px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
