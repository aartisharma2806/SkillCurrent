import { CheckCircle2, Sparkles, Target, TrendingUp } from 'lucide-react'
import { Ring } from './ui'

/**
 * Lightweight CSS/SVG 3D visuals. No WebGL, so they stay fast on phones and
 * fall back to flat layouts when the user prefers reduced motion.
 */

export function SkillConstellation({ className = '', compact = false }: { className?: string; compact?: boolean }) {
  const nodes = [
    { id: 'python', label: 'Python', x: 92, y: 78, r: 15, color: '#3B82F6' },
    { id: 'sql', label: 'SQL', x: 206, y: 44, r: 12, color: '#16C7D5' },
    { id: 'react', label: 'React', x: 318, y: 92, r: 16, color: '#22B8C7' },
    { id: 'docker', label: 'Docker', x: 418, y: 52, r: 11, color: '#818CF8' },
    { id: 'aws', label: 'AWS', x: 404, y: 176, r: 13, color: '#F59E0B' },
    { id: 'git', label: 'Git', x: 268, y: 190, r: 10, color: '#94A3B8' },
    { id: 'api', label: 'REST APIs', x: 150, y: 196, r: 12, color: '#FB7185' },
    { id: 'ts', label: 'TypeScript', x: 300, y: 262, r: 12, color: '#60A5FA' },
    { id: 'node', label: 'Node.js', x: 440, y: 264, r: 11, color: '#34D399' },
    { id: 'pandas', label: 'Pandas', x: 84, y: 286, r: 9, color: '#22B8C7' },
  ]
  const edges: [string, string][] = [
    ['python', 'sql'],
    ['python', 'api'],
    ['sql', 'git'],
    ['sql', 'react'],
    ['react', 'ts'],
    ['react', 'docker'],
    ['docker', 'aws'],
    ['git', 'ts'],
    ['api', 'node'],
    ['ts', 'node'],
    ['python', 'pandas'],
    ['git', 'api'],
    ['aws', 'node'],
  ]
  const map = new Map(nodes.map((node) => [node.id, node]))

  return (
    <div className={`relative overflow-hidden rounded-2xl border border-white/10 bg-[#0B1426] ${className}`}>
      <div className="absolute inset-0 surface-dots opacity-[0.35]" />
      <div className="absolute -left-10 top-0 h-40 w-40 rounded-full bg-brand-500/25 blur-3xl" />
      <div className="absolute -right-8 bottom-0 h-40 w-40 rounded-full bg-[#087E83]/35 blur-3xl" />
      <svg
        viewBox="0 0 520 320"
        className="relative h-full w-full"
        role="img"
        aria-label="Network of connected skills such as Python, SQL, React and Docker"
      >
        {edges.map(([a, b]) => {
          const from = map.get(a)!
          const to = map.get(b)!
          return (
            <line
              key={`${a}-${b}`}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              stroke="url(#edgeGradient)"
              strokeWidth={1.2}
              strokeOpacity={0.7}
            />
          )
        })}
        <defs>
          <linearGradient id="edgeGradient" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#60A5FA" />
            <stop offset="100%" stopColor="#16C7D5" />
          </linearGradient>
          <radialGradient id="nodeGlow">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </radialGradient>
        </defs>
        {nodes.map((node) => (
          <g key={node.id}>
            <circle cx={node.x} cy={node.y} r={node.r + 11} fill="url(#nodeGlow)" />
            <circle
              cx={node.x}
              cy={node.y}
              r={node.r}
              fill={node.color}
              fillOpacity={0.92}
              stroke="white"
              strokeOpacity={0.5}
              strokeWidth={1.2}
            />
            {!compact && (
              <text
                x={node.x}
                y={node.y + node.r + 14}
                textAnchor="middle"
                fill="#CBD5E1"
                fontSize={9.5}
                fontWeight={600}
              >
                {node.label}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  )
}

export function HeroScene() {
  return (
    <div className="scene relative mx-auto w-full max-w-[560px]">
      <div className="absolute -left-6 top-10 h-44 w-44 rounded-full bg-brand-500/30 blur-3xl" />
      <div className="absolute -right-4 bottom-6 h-52 w-52 rounded-full bg-[#087E83]/35 blur-3xl" />

      <div className="relative [transform:rotateY(-11deg)_rotateX(5deg)] transition-transform duration-700 hover:[transform:rotateY(-5deg)_rotateX(2deg)] motion-reduce:[transform:none]">
        <div className="overflow-hidden rounded-[26px] border border-white/10 bg-[#111D32] shadow-float ring-1 ring-white/5">
          <div className="flex items-center justify-between border-b border-white/10 bg-[#0B1426]/80 px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-[#087E83] text-[10px] font-bold text-white">SC</span>
              <div>
                <p className="text-[11px] font-semibold text-white">Career snapshot</p>
                <p className="text-[9px] text-navy-300">Full Stack Developer</p>
              </div>
            </div>
            <span className="rounded-full border border-cyanx/30 bg-cyanx/10 px-2 py-0.5 text-[9px] font-semibold text-cyanx">Example view</span>
          </div>

          <div className="grid gap-3 p-4 sm:grid-cols-[1.25fr_1fr]">
            <div className="rounded-2xl bg-[#0B1426] p-3.5 text-white ring-1 ring-white/10">
              <div className="flex items-center justify-between">
                <span className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-navy-300">Skills you have</span>
                <CheckCircle2 size={13} className="text-cyanx" />
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {['Python', 'SQL', 'HTML', 'Git'].map((skill) => (
                  <span key={skill} className="rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[9.5px] font-medium text-white">
                    {skill}
                  </span>
                ))}
              </div>
              <div className="mt-3 rounded-xl border border-cyanx/25 bg-cyanx/10 p-2.5">
                <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-cyanx">Learn next</p>
                <p className="mt-1 text-[11px] font-semibold">React → Docker → REST APIs</p>
                <p className="mt-0.5 text-[9px] text-navy-300">Ordered by demand and what you already know</p>
              </div>
            </div>

            <div className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-white/10 bg-[#1B2B42]/70 p-3">
              <Ring value={62} size={78} stroke={7} tone="#16C7D5" caption="Role match" />
              <p className="text-center text-[9px] leading-snug text-navy-400">Coverage from your own profile</p>
            </div>
          </div>

          <div className="border-t border-white/10 px-4 py-3">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-semibold text-navy-200">In-demand skills</p>
              <span className="text-[9px] text-navy-400">Share of listings</span>
            </div>
            <div className="mt-2 space-y-1.5">
              {[
                { name: 'Python', w: '86%' },
                { name: 'SQL', w: '72%' },
                { name: 'React', w: '58%' },
                { name: 'Docker', w: '41%' },
              ].map((row) => (
                <div key={row.name} className="flex items-center gap-2">
                  <span className="w-12 text-[9px] font-medium text-navy-300">{row.name}</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-cyanx" style={{ width: row.w }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="px-4 pb-4">
            <SkillConstellation className="h-[128px] rounded-xl" compact />
          </div>
        </div>
      </div>

      <div className="glass absolute -left-4 bottom-24 hidden w-[178px] animate-float rounded-2xl p-3 shadow-raised sm:block">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-500/20 text-brand-300"><Target size={14} /></span>
          <p className="text-[10px] font-semibold text-white">Your career goal</p>
        </div>
        <p className="mt-2 text-[12px] font-semibold text-white">Full Stack Developer</p>
        <p className="mt-0.5 text-[9px] text-navy-400">See what the role asks for</p>
      </div>

      <div className="glass absolute -right-2 top-16 hidden w-[168px] animate-float-slow rounded-2xl p-3 shadow-raised sm:block">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-cyanx/15 text-cyanx"><TrendingUp size={14} /></span>
          <p className="text-[10px] font-semibold text-white">Emerging skills</p>
        </div>
        <div className="mt-2 flex flex-wrap gap-1">
          {['TypeScript', 'Kubernetes', 'dbt'].map((skill) => (
            <span key={skill} className="rounded-full bg-white/10 px-1.5 py-0.5 text-[9px] font-medium text-navy-200">{skill}</span>
          ))}
        </div>
      </div>

      <div className="glass absolute -bottom-3 left-1/2 hidden -translate-x-1/2 items-center gap-1.5 rounded-full px-3 py-1.5 text-[10px] font-medium text-navy-200 shadow-card sm:flex">
        <Sparkles size={12} className="text-cyanx" />
        Skills, gaps and progress in one place
      </div>
    </div>
  )
}

export function RoadmapTrack({ compact = false }: { compact?: boolean }) {
  const steps = [
    { title: 'Foundation', skill: 'Python basics', state: 'done' },
    { title: 'Core', skill: 'REST APIs', state: 'active' },
    { title: 'Applied', skill: 'React', state: 'next' },
    { title: 'Advanced', skill: 'Docker', state: 'next' },
  ]
  return (
    <div className={`relative ${compact ? 'py-2' : 'py-4'}`}>
      <div className="absolute left-[15px] top-4 bottom-4 w-px bg-white/15 sm:left-4 sm:right-4 sm:top-[27px] sm:bottom-auto sm:h-px sm:w-auto" />
      <ol className="relative grid gap-4 sm:grid-cols-4 sm:gap-2">
        {steps.map((step, index) => (
          <li key={step.title} className="flex items-start gap-3 sm:flex-col sm:items-center sm:text-center">
            <span
              className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-[11px] font-bold ${
                step.state === 'done'
                  ? 'border-cyanx bg-cyanx text-[#0B1426]'
                  : step.state === 'active'
                    ? 'border-brand-400 bg-[#111D32] text-brand-300 ring-4 ring-brand-500/20'
                    : 'border-white/20 bg-[#111D32] text-navy-400'
              }`}
            >
              {step.state === 'done' ? <CheckCircle2 size={15} /> : index + 1}
            </span>
            <div className="sm:mt-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-navy-400">{step.title}</p>
              <p className="mt-0.5 text-xs font-semibold text-white">{step.skill}</p>
              <p className="mt-0.5 text-[10px] text-navy-400">{step.state === 'done' ? 'Completed' : step.state === 'active' ? 'In progress' : 'Up next'}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}

export function FloatingChips() {
  return (
    <div className="pointer-events-none absolute inset-0 hidden lg:block" aria-hidden="true">
      {[
        { label: 'Python', className: 'left-2 top-6' },
        { label: 'React', className: 'right-6 top-28' },
        { label: 'SQL', className: 'left-10 bottom-10' },
        { label: 'Docker', className: 'right-2 bottom-16' },
      ].map((chip) => (
        <span key={chip.label} className={`glass absolute rounded-full px-2.5 py-1 text-[10px] font-semibold text-navy-200 shadow-card animate-float-slow ${chip.className}`}>
          {chip.label}
        </span>
      ))}
    </div>
  )
}
