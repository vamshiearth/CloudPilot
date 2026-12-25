import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  Activity,
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Check,
  Copy,
  Database,
  FolderKanban,
  KeyRound,
  Layers,
  ListTodo,
  LockKeyhole,
  LogIn,
  ScrollText,
  Server,
  Settings2,
  ShieldCheck,
  Sparkles,
  UserPlus,
  WalletCards,
  Zap,
} from 'lucide-react'
import './LandingPage.css'

type LandingPageProps = {
  onSignIn: () => void
  onGetStarted: () => void
}

/* ---------------------------------- utils --------------------------------- */

function Reveal({
  children,
  className = '',
  delay = 0,
}: {
  children: ReactNode
  className?: string
  delay?: number
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { threshold: 0.15, rootMargin: '0px 0px -40px 0px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <div
      ref={ref}
      className={`lp-reveal${visible ? ' lp-inview' : ''} ${className}`}
      style={{ transitionDelay: `${delay}ms` }}
    >
      {children}
    </div>
  )
}

function Counter({
  to,
  suffix = '',
  label,
  sub,
}: {
  to: number
  suffix?: string
  label: string
  sub: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const started = useRef(false)
  const [value, setValue] = useState(0)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !started.current) {
          started.current = true
          const duration = 1300
          const start = performance.now()
          const tick = (now: number) => {
            const progress = Math.min(1, (now - start) / duration)
            const eased = 1 - Math.pow(1 - progress, 3)
            setValue(Math.round(eased * to))
            if (progress < 1) requestAnimationFrame(tick)
          }
          requestAnimationFrame(tick)
          observer.disconnect()
        }
      },
      { threshold: 0.4 },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [to])

  return (
    <div className="lp-stat" ref={ref}>
      <strong>
        {value}
        {suffix}
      </strong>
      <span>{label}</span>
      <small>{sub}</small>
    </div>
  )
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
    } catch {
      const textarea = document.createElement('textarea')
      textarea.value = value
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand('copy')
      document.body.removeChild(textarea)
    }
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1600)
  }

  return (
    <button
      type="button"
      className={`lp-copy-btn${copied ? ' lp-copied' : ''}`}
      onClick={copy}
      aria-label={`Copy ${label}`}
    >
      {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
      {copied ? 'Copied' : 'Copy'}
    </button>
  )
}

/* ------------------------------- spend chart ------------------------------ */

function SpendChart() {
  const ref = useRef<HTMLDivElement>(null)
  const [inView, setInView] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setInView(true)
          observer.disconnect()
        }
      },
      { threshold: 0.35 },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const line =
    'M16 190 C60 184 90 174 130 172 C170 170 210 172 250 160 C290 148 330 142 370 138 C405 134 420 96 438 64 C452 92 470 100 496 102 C516 103 532 96 544 92'

  return (
    <div ref={ref} className={`lp-chart${inView ? ' lp-chart-inview' : ''}`}>
      <svg viewBox="0 0 560 230" role="img" aria-label="Illustrative chart of monthly project spend with a mid-month spike above the budget line">
        <line x1="16" y1="50" x2="544" y2="50" className="lp-grid-line" />
        <line x1="16" y1="95" x2="544" y2="95" className="lp-grid-line" />
        <line x1="16" y1="140" x2="544" y2="140" className="lp-grid-line" />
        <line x1="16" y1="185" x2="544" y2="185" className="lp-grid-line" />
        <line x1="16" y1="80" x2="544" y2="80" className="lp-budget-line" />
        <text x="544" y="70" textAnchor="end" className="lp-chart-label lp-budget-label">
          Budget
        </text>
        <path d={`${line} L544 214 L16 214 Z`} className="lp-chart-area" />
        <path d={line} pathLength={100} className="lp-chart-line" />
        <circle cx="438" cy="64" r="12" className="lp-chart-halo" />
        <circle cx="438" cy="64" r="5" className="lp-chart-dot" />
        <text x="438" y="38" textAnchor="middle" className="lp-chart-label lp-anomaly-label">
          Anomaly flagged
        </text>
        <text x="16" y="228" className="lp-chart-label">Jan</text>
        <text x="118" y="228" className="lp-chart-label">Feb</text>
        <text x="220" y="228" className="lp-chart-label">Mar</text>
        <text x="322" y="228" className="lp-chart-label">Apr</text>
        <text x="424" y="228" className="lp-chart-label">May</text>
        <text x="520" y="228" className="lp-chart-label">Jun</text>
      </svg>
    </div>
  )
}

/* --------------------------------- sections -------------------------------- */

const workflowSteps = [
  {
    icon: Sparkles,
    title: 'Create your workspace',
    copy: 'Spin up a tenant-isolated home for your organization — your data, your boundary, from the first click.',
  },
  {
    icon: UserPlus,
    title: 'Invite your team',
    copy: 'Send invitations and hand out Owner, Admin, or Member roles so everyone lands with the right access.',
  },
  {
    icon: FolderKanban,
    title: 'Plan projects',
    copy: 'Turn initiatives into projects with owners and clear scope, visible across the whole workspace.',
  },
  {
    icon: ListTodo,
    title: 'Track tasks',
    copy: 'Move tasks from to-do to done. Statuses stay current, so progress never needs a status meeting.',
  },
  {
    icon: Activity,
    title: 'See everything in Activity',
    copy: 'Every important action becomes an event in the audit trail — who did what, and when.',
  },
]

function LandingPage({ onSignIn, onGetStarted }: LandingPageProps) {
  return (
    <main className="lp-page" id="top">
      {/* ------------------------------- top bar ------------------------------ */}
      <header className="lp-nav-wrap">
        <nav className="lp-nav">
          <a className="lp-brand" href="#top" aria-label="CloudPilot home">
            <span className="lp-brand-mark">
              <Sparkles size={16} aria-hidden="true" />
            </span>
            <span>CloudPilot</span>
          </a>
          <div className="lp-nav-links">
            <a href="#workflow">Workflow</a>
            <a href="#costs">Cost Intelligence</a>
            <a href="#architecture">Architecture</a>
            <a href="#demo">Live Demo</a>
          </div>
          <div className="lp-nav-actions">
            <button className="lp-btn-ghost" type="button" onClick={onSignIn}>
              Sign in <LogIn size={15} aria-hidden="true" />
            </button>
            <button className="lp-btn-primary lp-btn-nav" type="button" onClick={onGetStarted}>
              Get Started
            </button>
          </div>
        </nav>
      </header>

      {/* -------------------------------- hero -------------------------------- */}
      <section className="lp-hero">
        <div className="lp-hero-copy">
          <p className="lp-eyebrow">
            <span className="lp-eyebrow-dot" /> The calm command center for busy teams
          </p>
          <h1 className="lp-h1">
            Ship software,
            <br />
            <em>not spreadsheets.</em>
          </h1>
          <p className="lp-lede">
            CloudPilot gives your team one workspace for projects, people, permissions, and
            progress — every workspace isolated, every action on the record, nothing scattered
            across a dozen tools.
          </p>
          <div className="lp-hero-actions">
            <button className="lp-btn-primary" type="button" onClick={onGetStarted}>
              Get Started <ArrowUpRight size={16} aria-hidden="true" />
            </button>
            <a className="lp-text-action" href="#demo">
              Try the live demo <ArrowDown size={14} aria-hidden="true" />
            </a>
          </div>
          <div className="lp-stats">
            <Counter to={2} label="Backend services" sub="Core API + Audit Service" />
            <Counter to={3} label="Data stores" sub="PostgreSQL · Redis · Kafka" />
            <Counter to={5} label="Core modules" sub="Projects · Tasks · Users · Costs · Activity" />
            <Counter to={100} suffix="%" label="Tenant-isolated data" sub="Scoped server-side, always" />
          </div>
        </div>

        <div className="lp-hero-visual" aria-label="CloudPilot workspace preview">
          <div className="lp-visual-glow" />
          <div className="lp-window">
            <div className="lp-window-top">
              <span className="lp-window-dots">
                <b />
                <b />
                <b />
              </span>
              <span className="lp-window-title">CloudPilot / Demo Workspace</span>
              <span className="lp-window-menu">•••</span>
            </div>
            <div className="lp-window-body">
              <aside className="lp-mini-sidebar">
                <strong>✦</strong>
                <span className="lp-active-side">▦</span>
                <span>◫</span>
                <span>◌</span>
                <span>⚙</span>
              </aside>
              <div className="lp-mini-main">
                <div className="lp-mini-heading">
                  <div>
                    <small>DEMO WORKSPACE</small>
                    <h3>Good morning, Demo</h3>
                  </div>
                  <span className="lp-mini-avatar">DO</span>
                </div>
                <div className="lp-metric-row">
                  <div>
                    <small>ACTIVE PROJECTS</small>
                    <strong>12</strong>
                    <span className="lp-positive">↑ 18%</span>
                  </div>
                  <div>
                    <small>TEAM CAPACITY</small>
                    <strong>84%</strong>
                    <span className="lp-neutral">On track</span>
                  </div>
                </div>
                <div className="lp-chart-card">
                  <div className="lp-card-title">
                    <strong>Project momentum</strong>
                    <span>Last 30 days</span>
                  </div>
                  <svg viewBox="0 0 360 108" role="img" aria-label="Project momentum trending upward">
                    <path d="M0 91 C35 88, 46 72, 77 78 S116 49, 145 65 S183 55, 210 42 S249 48, 270 25 S322 31, 360 7" />
                    <path
                      className="lp-chart-fill"
                      d="M0 91 C35 88, 46 72, 77 78 S116 49, 145 65 S183 55, 210 42 S249 48, 270 25 S322 31, 360 7 L360 108 L0 108 Z"
                    />
                  </svg>
                </div>
                <div className="lp-task-card">
                  <div className="lp-card-title">
                    <strong>Team activity</strong>
                    <span className="lp-live-label">
                      <i /> Live
                    </span>
                  </div>
                  <p>
                    <span className="lp-activity-avatar lp-purple">SK</span>
                    <b>Samira</b> completed <strong>API integration</strong>
                    <time>2m</time>
                  </p>
                  <p>
                    <span className="lp-activity-avatar lp-orange">JR</span>
                    <b>Jordan</b> moved <strong>Launch campaign</strong>
                    <time>14m</time>
                  </p>
                </div>
              </div>
            </div>
          </div>
          <div className="lp-floating-note lp-note-one">
            <span>✓</span>
            <div>
              <strong>Milestone reached</strong>
              <small>Website launch is on track</small>
            </div>
          </div>
          <div className="lp-floating-note lp-note-two">
            <span>↗</span>
            <div>
              <strong>Team momentum</strong>
              <small>+24% this month</small>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------- problem ------------------------------ */}
      <section className="lp-section">
        <Reveal>
          <div className="lp-section-head">
            <p className="lp-eyebrow">THE PROBLEM</p>
            <h2 className="lp-h2">
              Work scattered everywhere.
              <br />
              <em>Answers nowhere.</em>
            </h2>
          </div>
        </Reveal>
        <div className="lp-problem-grid">
          <Reveal delay={0}>
            <article className="lp-problem-card">
              <span className="lp-problem-icon">
                <Layers size={20} aria-hidden="true" />
              </span>
              <h3>Five tools, one project</h3>
              <p>
                Projects live in one app, tasks in another, files in a third. Nobody sees the
                whole picture, so status gets rebuilt by hand — in a spreadsheet.
              </p>
            </article>
          </Reveal>
          <Reveal delay={120}>
            <article className="lp-problem-card">
              <span className="lp-problem-icon">
                <KeyRound size={20} aria-hidden="true" />
              </span>
              <h3>Nobody knows who can see what</h3>
              <p>
                Access is granted ad hoc and forgotten. The wrong people see the wrong things,
                and the right people can&apos;t get to their own work.
              </p>
            </article>
          </Reveal>
          <Reveal delay={240}>
            <article className="lp-problem-card">
              <span className="lp-problem-icon">
                <WalletCards size={20} aria-hidden="true" />
              </span>
              <h3>Spend shows up after it hurts</h3>
              <p>
                Costs surface at the end of the month, detached from the projects that caused
                them — too late to change anything.
              </p>
            </article>
          </Reveal>
        </div>
      </section>

      {/* ------------------------------- workflow ------------------------------ */}
      <section className="lp-section" id="workflow">
        <Reveal>
          <div className="lp-section-head">
            <p className="lp-eyebrow">
              <span className="lp-eyebrow-dot" /> HOW IT WORKS
            </p>
            <h2 className="lp-h2">
              From workspace
              <br />
              <em>to momentum.</em>
            </h2>
            <p className="lp-section-sub">
              Five steps take a team from an empty workspace to a running operation — with a
              record of everything along the way.
            </p>
          </div>
        </Reveal>
        <Reveal className="lp-flow-reveal">
          <div className="lp-flow">
            <div className="lp-flow-track" aria-hidden="true">
              <span className="lp-flow-progress" />
              <span className="lp-flow-pulse" />
            </div>
            {workflowSteps.map((step, index) => (
              <article
                className="lp-step"
                key={step.title}
                style={{ transitionDelay: `${index * 140}ms` }}
              >
                <span className="lp-step-chip">
                  <step.icon size={17} aria-hidden="true" />
                </span>
                <span className="lp-step-number">0{index + 1}</span>
                <h3>{step.title}</h3>
                <p>{step.copy}</p>
              </article>
            ))}
          </div>
        </Reveal>
      </section>

      {/* ------------------------------- tenancy ------------------------------- */}
      <section className="lp-section lp-section-tight">
        <Reveal>
          <div className="lp-section-head">
            <p className="lp-eyebrow">
              <span className="lp-eyebrow-dot" /> MULTI-TENANT BY DESIGN
            </p>
            <h2 className="lp-h2">
              Your workspace is
              <br />
              <em>yours alone.</em>
            </h2>
            <p className="lp-section-sub">
              Every request carries a tenant context that is resolved on the server — never
              trusted from the client. A query can only ever touch its own workspace&apos;s
              data, and roles decide who sees what inside it.
            </p>
          </div>
        </Reveal>
        <div className="lp-role-grid">
          <Reveal delay={0}>
            <article className="lp-role-card">
              <span className="lp-role-icon">
                <ShieldCheck size={20} aria-hidden="true" />
              </span>
              <span className="lp-role-label">OWNER</span>
              <h3>Full control</h3>
              <p>Owns the workspace: members, roles, subscription plan, and budgets.</p>
              <ul>
                <li>
                  <Check size={13} aria-hidden="true" /> Manage members and roles
                </li>
                <li>
                  <Check size={13} aria-hidden="true" /> Configure budgets
                </li>
                <li>
                  <Check size={13} aria-hidden="true" /> Change the plan
                </li>
              </ul>
            </article>
          </Reveal>
          <Reveal delay={120}>
            <article className="lp-role-card">
              <span className="lp-role-icon">
                <Settings2 size={20} aria-hidden="true" />
              </span>
              <span className="lp-role-label">ADMIN</span>
              <h3>Keeps the team flowing</h3>
              <p>Coordinates people and projects day to day, without owning the workspace.</p>
              <ul>
                <li>
                  <Check size={13} aria-hidden="true" /> Invite and organize users
                </li>
                <li>
                  <Check size={13} aria-hidden="true" /> Assign workspace roles
                </li>
                <li>
                  <Check size={13} aria-hidden="true" /> Manage project flow
                </li>
              </ul>
            </article>
          </Reveal>
          <Reveal delay={240}>
            <article className="lp-role-card">
              <span className="lp-role-icon">
                <FolderKanban size={20} aria-hidden="true" />
              </span>
              <span className="lp-role-label">MEMBER</span>
              <h3>Focused on the work</h3>
              <p>Sees the projects and tasks that matter — nothing outside the boundary.</p>
              <ul>
                <li>
                  <Check size={13} aria-hidden="true" /> Work in assigned projects
                </li>
                <li>
                  <Check size={13} aria-hidden="true" /> Create and update tasks
                </li>
                <li>
                  <Check size={13} aria-hidden="true" /> View team progress
                </li>
              </ul>
            </article>
          </Reveal>
        </div>
        <Reveal>
          <div className="lp-isolation">
            <span className="lp-isolation-icon">
              <LockKeyhole size={22} aria-hidden="true" />
            </span>
            <div>
              <h3>Isolation enforced on the server</h3>
              <p>
                Workspace A and Workspace B run on the same platform and can never read each
                other&apos;s rows. Tenant identity comes from the authenticated session, is
                checked on every API call, and is kept out of shared metrics labels.
              </p>
            </div>
            <div className="lp-isolation-chips" aria-hidden="true">
              <span className="lp-tenant-chip">Workspace A</span>
              <span className="lp-tenant-wall">
                <LockKeyhole size={13} aria-hidden="true" />
              </span>
              <span className="lp-tenant-chip">Workspace B</span>
            </div>
          </div>
        </Reveal>
      </section>

      {/* -------------------------------- costs -------------------------------- */}
      <section className="lp-section lp-section-tight" id="costs">
        <Reveal>
          <div className="lp-section-head">
            <p className="lp-eyebrow">
              <span className="lp-eyebrow-dot" /> COST INTELLIGENCE
            </p>
            <h2 className="lp-h2">
              Know what the work
              <br />
              <em>costs.</em>
            </h2>
            <p className="lp-section-sub">
              The cost engine tracks spend per project, compares it against budget, and flags
              anomalies while there is still time to act — not at the end of the month.
            </p>
          </div>
        </Reveal>
        <div className="lp-cost-grid">
          <Reveal className="lp-cost-chart-reveal">
            <article className="lp-cost-chart-card">
              <div className="lp-card-title lp-cost-card-title">
                <strong>Spend by month</strong>
                <span className="lp-illustrative-badge">Illustrative</span>
              </div>
              <SpendChart />
              <p className="lp-chart-note">
                Sample data. In the live demo the AWS cost feed is disabled, so the demo
                workspace shows $0.00 — this chart shows the shape of the real view.
              </p>
            </article>
          </Reveal>
          <div className="lp-cost-side">
            <Reveal delay={120}>
              <article className="lp-cost-mini-card">
                <span className="lp-role-icon">
                  <WalletCards size={19} aria-hidden="true" />
                </span>
                <span className="lp-role-label">BUDGET</span>
                <h3>Budget vs. actual, per project</h3>
                <div className="lp-budget-bar" aria-hidden="true">
                  <span style={{ width: '68%' }} />
                </div>
                <p>
                  <b>68% of monthly budget</b> used at mid-month in this sample — on pace, with
                  the projection shown before the bill arrives.
                </p>
              </article>
            </Reveal>
            <Reveal delay={240}>
              <article className="lp-cost-mini-card">
                <span className="lp-role-icon lp-role-icon-coral">
                  <Zap size={19} aria-hidden="true" />
                </span>
                <span className="lp-role-label">ANOMALIES</span>
                <h3>Spikes flagged automatically</h3>
                <p>
                  When a project&apos;s spend jumps away from its pattern, Cost Intelligence
                  raises an anomaly signal against its budget — like the May spike in the
                  chart.
                </p>
              </article>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ------------------------------- activity ------------------------------ */}
      <section className="lp-section lp-section-tight">
        <div className="lp-activity-layout">
          <Reveal>
            <div>
              <p className="lp-eyebrow">
                <span className="lp-eyebrow-dot" /> ACTIVITY &amp; AUDIT
              </p>
              <h2 className="lp-h2">
                Every action,
                <br />
                <em>on the record.</em>
              </h2>
              <p className="lp-section-sub">
                Important actions become events. Events stream through Kafka to a separate
                Audit Service, which keeps the permanent record — so the trail survives even
                if the core app is redeployed.
              </p>
              <div className="lp-event-flow" aria-hidden="true">
                <span>Action</span>
                <ArrowRight size={14} />
                <span>Event</span>
                <ArrowRight size={14} />
                <span>Kafka</span>
                <ArrowRight size={14} />
                <span>Audit Service</span>
                <ArrowRight size={14} />
                <span>Permanent record</span>
              </div>
              <p className="lp-honest-note">
                <Bell size={14} aria-hidden="true" />
                Honest note: in the free live demo the event stream isn&apos;t connected, so
                Activity starts empty. In a full deployment, this page is where the events
                land.
              </p>
            </div>
          </Reveal>
          <Reveal delay={150}>
            <article className="lp-event-card">
              <div className="lp-card-title">
                <strong>
                  <ScrollText size={14} aria-hidden="true" /> Activity
                </strong>
                <span className="lp-illustrative-badge">Example events</span>
              </div>
              <ul className="lp-event-list">
                <li>
                  <span className="lp-activity-avatar lp-purple">DO</span>
                  <p>
                    <b>Demo Owner</b> created project <strong>Website Redesign</strong>
                  </p>
                  <time>09:12</time>
                </li>
                <li>
                  <span className="lp-activity-avatar lp-orange">DO</span>
                  <p>
                    <b>Demo Owner</b> invited a teammate as <strong>Admin</strong>
                  </p>
                  <time>09:20</time>
                </li>
                <li>
                  <span className="lp-activity-avatar lp-purple">SK</span>
                  <p>
                    <b>Samira</b> moved a task to <strong>Done</strong>
                  </p>
                  <time>10:03</time>
                </li>
                <li>
                  <span className="lp-activity-avatar lp-orange">JR</span>
                  <p>
                    <b>Jordan</b> updated the project <strong>budget</strong>
                  </p>
                  <time>11:47</time>
                </li>
              </ul>
            </article>
          </Reveal>
        </div>
      </section>

      {/* ----------------------------- architecture ---------------------------- */}
      <section className="lp-section lp-section-tight" id="architecture">
        <Reveal>
          <div className="lp-section-head">
            <p className="lp-eyebrow">
              <span className="lp-eyebrow-dot" /> UNDER THE HOOD
            </p>
            <h2 className="lp-h2">
              A small system,
              <br />
              <em>seriously built.</em>
            </h2>
            <p className="lp-section-sub">
              Two independent Spring Boot services, three data stores, and a JWT on every
              call. No monolith, no shared database between services.
            </p>
          </div>
        </Reveal>
        <Reveal>
          <div className="lp-arch">
            <div className="lp-arch-lane">
              <span className="lp-arch-lane-label">REQUEST PATH</span>
              <div className="lp-arch-row">
                <div className="lp-arch-node">
                  <strong>Browser</strong>
                  <small>Your team</small>
                </div>
                <span className="lp-arch-arrow">
                  <ArrowRight size={16} aria-hidden="true" />
                </span>
                <div className="lp-arch-node">
                  <strong>React app</strong>
                  <small>TypeScript · Vite</small>
                </div>
                <span className="lp-arch-arrow">
                  <ArrowRight size={16} aria-hidden="true" />
                </span>
                <div className="lp-arch-node lp-arch-node-core">
                  <strong>Core API</strong>
                  <small>Java 21 · Spring Boot</small>
                </div>
                <span className="lp-arch-arrow">
                  <ArrowRight size={16} aria-hidden="true" />
                </span>
                <div className="lp-arch-node">
                  <strong>PostgreSQL 16</strong>
                  <small>Workspace data</small>
                </div>
              </div>
            </div>
            <div className="lp-arch-lane">
              <span className="lp-arch-lane-label">CACHE</span>
              <div className="lp-arch-row">
                <div className="lp-arch-node lp-arch-node-core">
                  <strong>Core API</strong>
                  <small>Plan usage · rate limits</small>
                </div>
                <span className="lp-arch-arrow">
                  <ArrowRight size={16} aria-hidden="true" />
                </span>
                <div className="lp-arch-node">
                  <strong>Redis 7</strong>
                  <small>Cache · counters</small>
                </div>
                <span className="lp-arch-arrow">
                  <ArrowRight size={16} aria-hidden="true" />
                </span>
                <div className="lp-arch-node lp-arch-node-note">
                  <strong>PostgreSQL fallback</strong>
                  <small>If Redis is down, reads fall back — the app stays up</small>
                </div>
              </div>
            </div>
            <div className="lp-arch-lane">
              <span className="lp-arch-lane-label">EVENT PATH</span>
              <div className="lp-arch-row">
                <div className="lp-arch-node lp-arch-node-core">
                  <strong>Core API</strong>
                  <small>Publishes events</small>
                </div>
                <span className="lp-arch-arrow">
                  <ArrowRight size={16} aria-hidden="true" />
                </span>
                <div className="lp-arch-node">
                  <strong>Kafka</strong>
                  <small>Event stream</small>
                </div>
                <span className="lp-arch-arrow">
                  <ArrowRight size={16} aria-hidden="true" />
                </span>
                <div className="lp-arch-node">
                  <strong>Audit Service</strong>
                  <small>Independent Spring Boot service</small>
                </div>
                <span className="lp-arch-arrow">
                  <ArrowRight size={16} aria-hidden="true" />
                </span>
                <div className="lp-arch-node">
                  <strong>Audit DB</strong>
                  <small>PostgreSQL · permanent record</small>
                </div>
              </div>
            </div>
            <div className="lp-arch-chips">
              <span>
                <KeyRound size={13} aria-hidden="true" /> JWT on every API call
              </span>
              <span>
                <ShieldCheck size={13} aria-hidden="true" /> Tenant context resolved server-side
              </span>
              <span>
                <Server size={13} aria-hidden="true" /> Two services, two databases
              </span>
              <span>
                <Database size={13} aria-hidden="true" /> Redis falls back to PostgreSQL
              </span>
            </div>
          </div>
        </Reveal>
      </section>

      {/* -------------------------------- plans -------------------------------- */}
      <section className="lp-section lp-section-tight">
        <Reveal>
          <div className="lp-section-head">
            <p className="lp-eyebrow">
              <span className="lp-eyebrow-dot" /> PLANS
            </p>
            <h2 className="lp-h2">
              Start free.
              <br />
              <em>Grow into more.</em>
            </h2>
          </div>
        </Reveal>
        <div className="lp-plan-grid">
          <Reveal delay={0}>
            <article className="lp-plan-card lp-plan-featured">
              <span className="lp-plan-badge">THE LIVE DEMO RUNS ON FREE</span>
              <h3>Free</h3>
              <p className="lp-plan-price">$0</p>
              <ul>
                <li>
                  <Check size={14} aria-hidden="true" /> 3 projects
                </li>
                <li>
                  <Check size={14} aria-hidden="true" /> 3 members
                </li>
                <li>
                  <Check size={14} aria-hidden="true" /> Projects, Tasks, Users, Costs &amp; Activity
                </li>
                <li>
                  <Check size={14} aria-hidden="true" /> Owner, Admin &amp; Member roles
                </li>
              </ul>
            </article>
          </Reveal>
          <Reveal delay={120}>
            <article className="lp-plan-card">
              <h3>Starter</h3>
              <p className="lp-plan-price">Room to grow</p>
              <ul>
                <li>
                  <Check size={14} aria-hidden="true" /> Higher project &amp; member limits
                </li>
                <li>
                  <Check size={14} aria-hidden="true" /> Advanced role management
                </li>
                <li>
                  <Check size={14} aria-hidden="true" /> Everything in Free
                </li>
              </ul>
            </article>
          </Reveal>
          <Reveal delay={240}>
            <article className="lp-plan-card">
              <h3>Pro</h3>
              <p className="lp-plan-price">For larger teams</p>
              <ul>
                <li>
                  <Check size={14} aria-hidden="true" /> Everything in Starter
                </li>
                <li>
                  <Check size={14} aria-hidden="true" /> Advanced role management at scale
                </li>
                <li>
                  <Check size={14} aria-hidden="true" /> Built for growing organizations
                </li>
              </ul>
            </article>
          </Reveal>
        </div>
      </section>

      {/* --------------------------------- demo --------------------------------- */}
      <section className="lp-section lp-section-tight" id="demo">
        <Reveal>
          <div className="lp-demo">
            <div className="lp-demo-copy">
              <p className="lp-eyebrow">
                <span className="lp-eyebrow-dot" /> LIVE DEMO
              </p>
              <h2 className="lp-h2">
                Take the demo workspace
                <br />
                <em>for a spin.</em>
              </h2>
              <p>
                A real workspace is already set up on the live app. Sign in with the demo
                account and click around — projects, tasks, costs, and all. It runs on free
                tiers, so the first load can take about a minute while the backend wakes up.
              </p>
              <div className="lp-demo-actions">
                <button className="lp-btn-primary" type="button" onClick={onGetStarted}>
                  Get Started <ArrowUpRight size={16} aria-hidden="true" />
                </button>
                <a
                  className="lp-text-action"
                  href="https://cloudpilot-demo.netlify.app"
                  target="_blank"
                  rel="noreferrer"
                >
                  Open the live demo <ArrowUpRight size={14} aria-hidden="true" />
                </a>
              </div>
            </div>
            <article className="lp-demo-card">
              <div className="lp-card-title">
                <strong>Demo account</strong>
                <span className="lp-live-label">
                  <i /> Live
                </span>
              </div>
              <div className="lp-demo-row">
                <div>
                  <small>EMAIL</small>
                  <strong>owner@cloudpilot.demo</strong>
                </div>
                <CopyButton value="owner@cloudpilot.demo" label="demo email" />
              </div>
              <div className="lp-demo-row">
                <div>
                  <small>PASSWORD</small>
                  <strong>CloudPilot@2026</strong>
                </div>
                <CopyButton value="CloudPilot@2026" label="demo password" />
              </div>
              <div className="lp-demo-row">
                <div>
                  <small>WORKSPACE</small>
                  <strong>Demo Workspace</strong>
                </div>
                <CopyButton value="Demo Workspace" label="demo workspace name" />
              </div>
              <a
                className="lp-github-link"
                href="https://github.com/vamshiearth/CloudPilot"
                target="_blank"
                rel="noreferrer"
              >
                <span className="lp-github-mark" aria-hidden="true">
                  &lt;/&gt;
                </span>
                vamshiearth/CloudPilot on GitHub
                <ArrowUpRight size={14} aria-hidden="true" />
              </a>
            </article>
          </div>
        </Reveal>
      </section>

      {/* -------------------------------- footer -------------------------------- */}
      <footer className="lp-footer">
        <span className="lp-brand lp-brand-footer">
          <span className="lp-brand-mark">
            <Sparkles size={15} aria-hidden="true" />
          </span>
          <span>CloudPilot</span>
        </span>
        <span>CloudPilot — built by Vamshi Kasarla</span>
        <a href="https://github.com/vamshiearth/CloudPilot" target="_blank" rel="noreferrer">
          GitHub <ArrowUpRight size={12} aria-hidden="true" />
        </a>
        <span>© 2026</span>
      </footer>
    </main>
  )
}

export default LandingPage
