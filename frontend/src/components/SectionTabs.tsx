import { NavLink } from 'react-router-dom'

export function SectionTabs({ tabs }: { tabs: { to: string; label: string }[] }) {
  return (
    <nav
      aria-label="Section pages"
      className="mb-5 flex w-full gap-1 overflow-x-auto rounded-2xl border border-[#243650] bg-[#111D32]/80 p-1.5 shadow-card backdrop-blur sm:w-fit"
    >
      {tabs.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          className={({ isActive }) =>
            `shrink-0 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              isActive
                ? 'bg-brand-500 text-white shadow-glow'
                : 'text-navy-300 hover:bg-white/5 hover:text-white'
            }`
          }
        >
          {tab.label}
        </NavLink>
      ))}
    </nav>
  )
}

export const TREND_TABS = [
  { to: '/demand', label: 'Skill demand' },
  { to: '/emerging', label: 'Emerging skills' },
  { to: '/relationships', label: 'Skill relationships' },
  { to: '/market', label: 'Market overview' },
  { to: '/sources', label: 'Data sources' },
]

export const CAREER_TABS = [
  { to: '/career', label: 'My gap analysis' },
  { to: '/roles', label: 'Explore target roles' },
]
