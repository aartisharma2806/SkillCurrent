import { NavLink } from 'react-router-dom'

export function SectionTabs({ tabs }: { tabs: { to: string; label: string }[] }) {
  return (
    <nav
      aria-label="Section pages"
      className="mb-5 flex w-full gap-5 overflow-x-auto border-b border-line"
    >
      {tabs.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          className={({ isActive }) =>
            `shrink-0 whitespace-nowrap border-b-2 pb-2.5 pt-1 text-[13.5px] font-medium transition-colors ${
              isActive
                ? 'border-accent text-ink'
                : 'border-transparent text-ink-muted hover:border-line-strong hover:text-ink'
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
  { to: '/career', label: 'Gap analysis' },
  { to: '/roles', label: 'Target roles' },
]
