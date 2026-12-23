import { CheckCircle2 } from 'lucide-react'

/** Minimal light-surface skill relationship diagram used on AuthShell. */
export function SkillConstellation({ className = '' }: { className?: string; compact?: boolean }) {
  const nodes = [
    { id: 'python', label: 'Python', x: 92, y: 84, r: 16, accent: true },
    { id: 'sql', label: 'SQL', x: 214, y: 48, r: 13, accent: false },
    { id: 'react', label: 'React', x: 326, y: 96, r: 15, accent: true },
    { id: 'docker', label: 'Docker', x: 428, y: 58, r: 12, accent: false },
    { id: 'aws', label: 'AWS', x: 414, y: 184, r: 12, accent: false },
    { id: 'git', label: 'Git', x: 266, y: 190, r: 11, accent: false },
    { id: 'api', label: 'REST APIs', x: 152, y: 196, r: 12, accent: false },
    { id: 'ts', label: 'TypeScript', x: 304, y: 262, r: 12, accent: false },
    { id: 'node', label: 'Node.js', x: 432, y: 264, r: 11, accent: false },
    { id: 'pandas', label: 'Pandas', x: 86, y: 274, r: 10, accent: false },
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
    <div className={`overflow-hidden rounded-xl border border-line bg-surface p-3 ${className}`}>
      <svg
        viewBox="0 0 510 310"
        className="h-full w-full"
        role="img"
        aria-label="Example network showing skills commonly requested together such as Python, SQL, React and Docker"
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
              stroke="#CFD6DF"
              strokeWidth={1.25}
            />
          )
        })}
        {nodes.map((node) => (
          <g key={node.id}>
            <circle
              cx={node.x}
              cy={node.y}
              r={node.r}
              fill={node.accent ? '#0B6B6B' : '#FFFFFF'}
              stroke={node.accent ? '#0B6B6B' : '#47505C'}
              strokeWidth={1.5}
            />
            <text
              x={node.x}
              y={node.accent ? node.y - node.r - 8 : node.y + node.r + 15}
              textAnchor="middle"
              fill={node.accent ? '#14171D' : '#47505C'}
              fontSize={11}
              fontWeight={node.accent ? 600 : 500}
              stroke="#FFFFFF"
              strokeWidth={4}
              strokeLinejoin="round"
              paintOrder="stroke"
            >
              {node.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  )
}

export function AuthSampleSummary() {
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <div className="flex items-center justify-between border-b border-line-subtle pb-2.5">
        <span className="text-xs font-semibold text-ink">Full Stack Developer</span>
        <span className="text-[11px] text-ink-muted">Example gap check</span>
      </div>
      <div className="mt-3 space-y-2 text-xs">
        {[
          { skill: 'Python', state: 'Covered', done: true },
          { skill: 'SQL', state: 'Covered', done: true },
          { skill: 'React', state: 'Learn next', done: false },
          { skill: 'Docker', state: 'Missing', done: false },
        ].map((row) => (
          <div key={row.skill} className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 font-medium text-ink">
              <CheckCircle2
                size={13}
                className={row.done ? 'text-status-pos' : 'text-line-strong'}
              />
              {row.skill}
            </span>
            <span className={row.done ? 'text-status-pos-ink' : 'text-ink-muted'}>{row.state}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
