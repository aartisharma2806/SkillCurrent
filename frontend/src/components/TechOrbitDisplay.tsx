import {
  Cloud,
  Code2,
  Cpu,
  Database,
  GitBranch,
  Globe,
  Layers,
  Server,
  Terminal,
} from 'lucide-react'
import { BrandMark } from './Brand'

type OrbitSkill = {
  label: string
  icon: typeof Code2
  /** Orbit radius in px from center. */
  radius: number
  /** Starting angle in degrees. */
  angle: number
  /** Full rotation duration in seconds. */
  duration: number
  reverse?: boolean
  accent?: boolean
}

const ORBIT_SKILLS: OrbitSkill[] = [
  // Inner ring (fast, 2 icons)
  { label: 'Python', icon: Terminal, radius: 108, angle: 0, duration: 22, accent: true },
  { label: 'SQL', icon: Database, radius: 108, angle: 180, duration: 22 },

  // Middle ring (reverse, 3 icons)
  { label: 'React', icon: Layers, radius: 172, angle: 40, duration: 30, reverse: true, accent: true },
  { label: 'TypeScript', icon: Code2, radius: 172, angle: 160, duration: 30, reverse: true },
  { label: 'REST APIs', icon: Server, radius: 172, angle: 280, duration: 30, reverse: true },

  // Outer ring (slow, 4 icons)
  { label: 'Docker', icon: Globe, radius: 236, angle: 15, duration: 42 },
  { label: 'AWS', icon: Cloud, radius: 236, angle: 105, duration: 42, accent: true },
  { label: 'Git', icon: GitBranch, radius: 236, angle: 195, duration: 42 },
  { label: 'AI & ML', icon: Cpu, radius: 236, angle: 285, duration: 42 },
]

/**
 * Ripple + TechOrbitDisplay modeled on @arunachalam's `modern-animated-sign-in`
 * (21st.dev), showcasing SkillCurrent's core skill ecosystem revolving around
 * the center hub while keeping every icon/label upright.
 */
export function TechOrbitDisplay() {
  return (
    <div className="relative flex h-full min-h-[540px] w-full flex-col items-center justify-center overflow-hidden bg-[#060D1A] pb-16">
      {/* Subtle deep-blue & teal radial background depth */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_68%_58%_at_50%_50%,rgba(8,126,131,0.22),rgba(11,20,38,0.4)_52%,rgba(6,13,26,0.95)_85%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.14]"
        style={{
          backgroundImage:
            'radial-gradient(circle, rgba(148,163,184,0.45) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
          maskImage: 'radial-gradient(circle at 50% 50%, black 22%, transparent 72%)',
          WebkitMaskImage: 'radial-gradient(circle at 50% 50%, black 22%, transparent 72%)',
        }}
      />

      {/* Ripple concentric rings + orbits */}
      <div
        className="relative flex h-[520px] w-[520px] shrink-0 items-center justify-center scale-[0.86] xl:scale-100"
        role="img"
        aria-label="Orbiting display of key skills including Python, SQL, React, TypeScript, REST APIs, Docker, AWS, Git, and AI/ML"
      >
        {/* Pulsing concentric Ripple circles */}
        {[150, 224, 300, 380, 464].map((size, idx) => (
          <span
            key={size}
            aria-hidden="true"
            className="ripple-ring pointer-events-none absolute rounded-full border border-white/[0.08]"
            style={{
              width: size,
              height: size,
              animationDelay: `${idx * 0.55}s`,
              opacity: Math.max(0.16, 0.55 - idx * 0.08),
            }}
          />
        ))}

        {/* Visible static orbit track hairlines */}
        {[108, 172, 236].map((r) => (
          <span
            key={`track-${r}`}
            aria-hidden="true"
            className="pointer-events-none absolute rounded-full border border-dashed border-[#67E8F9]/15"
            style={{ width: r * 2, height: r * 2 }}
          />
        ))}

        {/* Orbiting skill nodes (outer arm rotates, inner badge counter-rotates upright) */}
        {ORBIT_SKILLS.map((skill) => {
          const Icon = skill.icon
          return (
            <div
              key={skill.label}
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-1/2"
              style={{
                width: 0,
                height: 0,
                transform: `rotate(${skill.angle}deg)`,
              }}
            >
              <div
                className={skill.reverse ? 'orbit-arm-rev' : 'orbit-arm'}
                style={{ animationDuration: `${skill.duration}s` }}
              >
                <div
                  style={{
                    transform: `translate(${skill.radius}px, 0) translate(-50%, -50%)`,
                  }}
                  className="absolute left-0 top-0"
                >
                  <div
                    className={skill.reverse ? 'orbit-item-counter-rev' : 'orbit-item-counter'}
                    style={{ animationDuration: `${skill.duration}s` }}
                  >
                    <div
                      style={{ transform: `rotate(${-skill.angle}deg)` }}
                      className={`flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1.5 text-[11.5px] font-medium shadow-[0_10px_24px_-12px_rgba(0,0,0,0.8)] backdrop-blur-md ${
                        skill.accent
                          ? 'border-[#16C7D5]/45 bg-[#082632]/90 text-[#CFFAFE]'
                          : 'border-white/[0.14] bg-[#0B1426]/90 text-[#E2E8F0]'
                      }`}
                    >
                      <Icon
                        size={13}
                        className={skill.accent ? 'text-[#16C7D5]' : 'text-[#94A3B8]'}
                      />
                      <span>{skill.label}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )
        })}

        {/* Central SkillCurrent hub */}
        <div className="relative z-10 flex flex-col items-center text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[#16C7D5]/35 bg-[#0B1426]/95 shadow-[0_0_45px_-8px_rgba(22,199,213,0.45),inset_0_1px_0_rgba(255,255,255,0.2)]">
            <BrandMark size="lg" invert />
          </div>
          <p className="mt-3 text-[15px] font-semibold tracking-[-0.015em] text-white">SkillCurrent</p>
          <p className="mt-0.5 text-[11.5px] text-[#94A3B8]">Career intelligence</p>
        </div>
      </div>

      {/* Concise caption anchored near bottom */}
      <div className="absolute inset-x-8 bottom-8 z-10 text-center">
        <p className="mx-auto max-w-sm text-[13px] leading-relaxed text-[#94A3B8]">
          Track employer skill demand, compare against target roles, and close gaps with a saved learning roadmap.
        </p>
      </div>
    </div>
  )
}
