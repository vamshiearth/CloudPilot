import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode, RefObject } from 'react'
import { CalendarDays, FolderKanban, Link2, LockKeyhole, MoveHorizontal } from 'lucide-react'
import { PERMISSION_GROUPS } from '../app/SettingsPage'
import { money, roleName } from '../app/format'
import { Avatar } from '../app/ui'
import { costs, PEOPLE, PERMISSIONS, PERSONAS, PLANS, TENANTS } from '../demo/data'
import type { Role } from '../demo/data'
import type { DemoServer } from '../demo/server'
import { clamp, prefersCalm } from './motion'

/* ---- before and after ---- */

export function Compare() {
  const [at, setAt] = useState(52)
  return (
    <section id="compare" className="wrap">
      <h2 className="rise">Work scattered everywhere. Answers nowhere.</h2>
      <div className="compare rise" style={{ '--at': `${at}%` } as CSSProperties}>
        <div className="tidy"><img src="/img/app-tasks.webp" alt="CloudPilot’s task board: to do, in progress and done in one place" loading="lazy" width="2048" height="1280" /></div>
        <div className="mess" aria-hidden="true">
          <div className="paper sheet-file"><b>status_FINAL_v7.xlsx</b><table><tbody>
            <tr><td>Task</td><td>Owner</td><td>Done?</td><td>Notes</td></tr>
            <tr><td>Size guide</td><td>Dmitri?</td><td>ask</td><td>see v6</td></tr>
            <tr><td>Boot photos</td><td>Rosa</td><td>yes?</td><td /></tr>
            <tr><td>Label printer</td><td>#REF!</td><td /><td>who has this</td></tr>
            <tr><td>Night shift</td><td>Hana</td><td>half</td><td>old date</td></tr>
          </tbody></table></div>
          <div className="paper mail"><b>Re: Re: Fwd: December bill</b><p>Why is this double? Did anyone change something?</p><p>Not me. Ask Hana?</p></div>
          <div className="bubble one">Who has the latest list?</div>
          <div className="bubble two">I think Dmitri. Or the shared drive</div>
          <div className="bubble three">Can someone give me access?</div>
          <div className="sticky">Ask Rosa who can see the customer files</div>
        </div>
        <div className="divider" aria-hidden="true"><i><MoveHorizontal size={24} /></i></div>
        <input type="range" min="4" max="96" value={at} aria-label="Drag to compare before and after CloudPilot" onChange={(event) => setAt(Number(event.target.value))} />
        <span className="tag before">Before</span><span className="tag after">With CloudPilot</span>
      </div>
      <p className="small">Drag to compare.</p>
    </section>
  )
}

/* ---- five steps that pile up ---- */

const Line = ({ icon, title, note }: { icon: ReactNode; title: string; note: string }) => (
  <div className="mini">{icon}<span><b>{title}</b><small>{note}</small></span></div>
)
const Work = ({ name, note, done }: { name: string; note: string; done: number }) => (
  <div className="work"><b>{name}</b><small>{note}</small><i><i style={{ width: `${done}%` }} /></i></div>
)
const ToDo = ({ title, priority, color, due, done = false }: { title: string; priority: string; color: string; due: string; done?: boolean }) => (
  <div className="todo" data-done={done}><b>{title}</b><span><i style={{ background: color }} />{priority}</span><span><CalendarDays size={15} aria-hidden="true" />{due}</span></div>
)

const STEPS: { tone: string; title: string; text: string; picture: ReactNode }[] = [
  {
    tone: 'ink', title: 'Create your workspace', text: 'Name your company and you’re in. Your work stays separate from everyone else’s from the first click.',
    picture: <><div className="typing"><small>Company name</small><b>Tidewater Outfitters</b><i /></div><div className="mini"><LockKeyhole size={20} aria-hidden="true" />Only your team can see this workspace</div></>,
  },
  {
    tone: 'blue', title: 'Invite your team', text: 'Pick a role and send a link. People land in the right place with the right access.',
    picture: <><Line icon={<Avatar name="Lena Moss" size={44} />} title="lena@tidewater.example" note="Joins as a member" /><Line icon={<Link2 size={22} aria-hidden="true" />} title="Invite link copied" note="Works for one person" /></>,
  },
  {
    tone: 'sky', title: 'Plan projects', text: 'Give each piece of work a home. Start empty, or pick a ready-made list of tasks with dates.',
    picture: <><Work name="Winter catalogue" note="New photos, prices and size guides" done={40} /><Work name="Warehouse scanners" note="Replace paper pick lists" done={25} /><Work name="Returns portal" note="Print a return label without calling us" done={25} /></>,
  },
  {
    tone: 'sand', title: 'Track tasks', text: 'Give each task a person and a date. Follow it on a board, in a list or on a calendar.',
    picture: <><ToDo title="Test scanners in the cold store" priority="High" color="#ff5a36" due="Dec 30" /><ToDo title="Write the size guide" priority="Medium" color="#f0a500" due="Dec 28" /><ToDo title="Photograph the boot range" priority="High" color="#ff5a36" due="Dec 19" done /></>,
  },
  {
    tone: 'ink', title: 'Look back in Activity', text: 'See who created a project, who joined and who left, with a name and a time.',
    picture: <><Line icon={<Avatar name="Rosa Ibarra" size={44} />} title="Rosa created a project" note="Returns portal, 09:41" /><Line icon={<Avatar name="Hana Okafor" size={44} />} title="Hana invited someone" note="lena@tidewater.example, 09:12" /><Line icon={<Avatar name="Dmitri Vale" size={44} />} title="Dmitri joined the team" note="08:55" /></>,
  },
]

export function Steps() {
  const pile = useRef<HTMLOListElement>(null)
  useEffect(() => {
    if (prefersCalm()) return
    const shrink = () => {
      const cards = [...pile.current!.children] as HTMLElement[]
      const { top, bottom } = pile.current!.getBoundingClientRect()
      if (top > window.innerHeight || bottom < 0) return
      // Look at all of them first, then change them, so the browser lays out the page only once.
      const tops = cards.map((card) => card.getBoundingClientRect().top)
      const height = cards[0].offsetHeight
      cards.slice(0, -1).forEach((card, i) => {
        const covered = clamp(1 - (tops[i + 1] - tops[i] - 16) / (height * 0.9))
        card.style.transform = `scale(${(1 - covered * 0.045).toFixed(4)})`
      })
    }
    window.addEventListener('scroll', shrink, { passive: true })
    return () => window.removeEventListener('scroll', shrink)
  }, [])
  return (
    <section id="steps" className="wrap steps">
      <h2 className="rise">Running in five steps.</h2>
      <ol ref={pile}>
        {STEPS.map(({ tone, title, text, picture }, i) => (
          <li key={title} className="step" data-tone={tone} style={{ '--i': i } as CSSProperties}><div><h3>{title}</h3><p>{text}</p></div><div className="picture">{picture}</div></li>
        ))}
      </ol>
    </section>
  )
}

/* ---- the app itself, without an account ---- */

/** True once the page has been still for a moment. Starting the app takes a while, and that shouldn't be felt while scrolling. */
function useQuietMoment(near: RefObject<HTMLElement | null>) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (ready) return
    let timer = 0
    const wait = () => { clearTimeout(timer); timer = window.setTimeout(() => setReady(true), 400) }
    const listen = () => { clearTimeout(later); observer.disconnect(); wait(); window.addEventListener('scroll', wait, { passive: true }) }
    const later = window.setTimeout(listen, 5000)
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) listen() })
    observer.observe(near.current!)
    return () => { clearTimeout(later); clearTimeout(timer); observer.disconnect(); window.removeEventListener('scroll', wait) }
  }, [near, ready])
  return ready
}

export function TryIt({ server }: { server: DemoServer }) {
  const [as, setAs] = useState(PERSONAS[0])
  const [round, setRound] = useState(0)
  const person = server.person(as)
  const section = useRef<HTMLElement>(null)
  const ready = useQuietMoment(section)
  return (
    <section id="try" className="try" ref={section} data-dark>
      <div className="wrap">
        <div className="heading">
          <h2 className="rise">Go on, use it.</h2>
          <p className="lead">This is the real app with a made-up company in it. Add a project, move a task, or see it through someone else’s eyes. Nothing leaves this page.</p>
        </div>
        <div className="people" role="radiogroup" aria-label="Use it as">
          {PERSONAS.map((id) => {
            const { firstName, lastName, role, tenantId } = server.person(id)
            return (
              <button type="button" key={id} role="radio" aria-checked={as === id} onClick={() => setAs(id)}>
                <Avatar name={`${firstName} ${lastName}`} size={40} /><span><b>{firstName} {lastName}</b><small>{roleName(role)} at {TENANTS.find((t) => t.id === tenantId)?.name}</small></span>
              </button>
            )
          })}
          <button type="button" className="again" onClick={() => { server.startOver(); setRound(round + 1) }}>Start over</button>
        </div>
        <div className="screen">{ready && <iframe key={`${as}-${round}`} src={`/demo/app?as=${as}`} title={`CloudPilot, signed in as ${person.firstName}`} />}</div>
      </div>
    </section>
  )
}

/* ---- roles ---- */

export function Roles() {
  const [role, setRole] = useState<Role>('OWNER')
  const { firstName, lastName } = PEOPLE.find((person) => person.role === role)!
  const all = PERMISSION_GROUPS.flatMap(([, permissions]) => permissions)
  const allowed = all.filter(([permission]) => PERMISSIONS[role].includes(permission)).length
  return (
    <section id="team" className="wrap split">
      <div>
        <h2 className="rise">Everyone sees what they should.</h2>
        <p className="lead">Pick a role to see what that person can do. The server checks it on every request, so hiding a button is never the only lock.</p>
        <div className="choose" role="radiogroup" aria-label="Role">
          {(['OWNER', 'ADMIN', 'MEMBER'] as const).map((value) => <button type="button" key={value} role="radio" aria-checked={role === value} onClick={() => setRole(value)}>{roleName(value)}</button>)}
        </div>
      </div>
      <div className="allowed" aria-live="polite">
        <Line icon={<Avatar name={`${firstName} ${lastName}`} size={56} />} title={`${firstName} ${lastName}`} note={`Can do ${allowed} of ${all.length} things`} />
        {PERMISSION_GROUPS.map(([group, permissions]) => (
          <div key={group}><h3>{group}</h3><ul>
            {permissions.map(([permission, name]) => { const yes = PERMISSIONS[role].includes(permission); return <li key={permission} data-yes={yes}>{name}<span className="sr">{yes ? ': yes' : ': no'}</span></li> })}
          </ul></div>
        ))}
      </div>
    </section>
  )
}

/* ---- costs, with the same limits as the server: 75% to watch, 90% high, 100% over ---- */

// The same days the app shows for Tidewater, so both parts of the page agree.
const DAYS = costs(1, null, new Date(2026, 11, 25)).daily.filter((day) => day.date.startsWith('2026-12')).map((day) => day.costAmount)
const SPENT = DAYS.reduce((total, day) => total + day, 0)
const EXPECTED = (SPENT / DAYS.length) * 31

export function Costs() {
  const [budget, setBudget] = useState(420)
  const slider = useId()
  const spent = (SPENT / budget) * 100
  const expected = (EXPECTED / budget) * 100
  const [tone, verdict] = spent >= 100 ? ['bad', `Over budget by ${money(SPENT - budget)} already.`]
    : expected >= 100 ? ['bad', `At this pace you’ll go over by ${money(EXPECTED - budget)}.`]
      : spent >= 90 ? ['warn', 'High: over 90% is spent.']
        : spent >= 75 ? ['warn', 'Watch: over 75% is spent.']
          : ['good', 'Healthy: you’ll finish under budget.']
  return (
    <section id="costs" className="costs" data-dark>
      <div className="wrap">
        <h2 className="rise">Set a budget. Get no surprises.</h2>
        <div className="cost-row">
          <CostChart budget={budget} />
          <div className="control">
            <label htmlFor={slider}>Monthly budget</label>
            <output htmlFor={slider}>${budget}</output>
            <input id={slider} type="range" min="200" max="600" step="10" value={budget} onChange={(event) => setBudget(Number(event.target.value))} />
            <dl>
              <div><dt>Spent so far</dt><dd>{money(SPENT)} ({Math.round(spent)}%)</dd></div>
              <div><dt>Expected this month</dt><dd>{money(EXPECTED)} ({Math.round(expected)}%)</dd></div>
            </dl>
            <p className="verdict" data-tone={tone} role="status">{verdict}</p>
          </div>
        </div>
        <p className="small">For now, CloudPilot shows these warnings on sample costs. It can’t read your own cloud bill yet.</p>
      </div>
    </section>
  )
}

function CostChart({ budget }: { budget: number }) {
  const svg = useRef<SVGSVGElement>(null)
  const [{ width, height }, setSize] = useState({ width: 800, height: 420 })
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => setSize({ width: svg.current!.clientWidth, height: svg.current!.clientHeight }))
    observer.observe(svg.current!)
    return () => observer.disconnect()
  }, [])
  const floor = height - 30
  const x = (day: number) => (day / 31) * width
  const y = (total: number) => floor - (total / 620) * (floor - 30)
  const totals = DAYS.reduce<number[]>((sums, day) => [...sums, sums[sums.length - 1] + day], [0])
  const line = totals.map((total, day) => `${day ? 'L' : 'M'}${x(day)} ${y(total)}`).join('')
  const over = EXPECTED > budget
  const today = DAYS.length
  return (
    <svg ref={svg} className="spend" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Spending in December, adding up to about 291 dollars by December 25">
      <defs><linearGradient id="spend-fill" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#7f9fff" stopOpacity=".5" /><stop offset="1" stopColor="#7f9fff" stopOpacity="0" /></linearGradient></defs>
      <path d={`${line}L${x(today)} ${floor}L0 ${floor}Z`} fill="url(#spend-fill)" />
      <path d={line} fill="none" stroke="#fff" strokeWidth="4" strokeLinejoin="round" />
      <path d={`M${x(today)} ${y(SPENT)}L${x(31)} ${y(EXPECTED)}`} stroke={over ? '#ff8a6b' : '#fff'} strokeWidth="4" strokeDasharray="2 10" strokeLinecap="round" />
      <path d={`M0 ${y(budget)}H${width}`} stroke={over ? '#ff6a45' : '#7ee2a5'} strokeWidth="2" />
      <text x="0" y={y(budget) - 12} fill={over ? '#ffb09b' : '#a9f0c5'} fontSize="17">Budget ${budget}</text>
      <circle cx={x(today)} cy={y(SPENT)} r="16" fill="#fff" opacity=".18" /><circle cx={x(today)} cy={y(SPENT)} r="7" fill="#fff" />
      <text x="0" y={height - 6}>Dec 1</text><text x={x(today)} y={height - 6} textAnchor="middle">Today</text>
      {width > 500 && <text x={width} y={height - 6} textAnchor="end">Dec 31</text>}
    </svg>
  )
}

/* ---- one company can't see another ---- */

const OWEN = 4

export function Privacy({ server }: { server: DemoServer }) {
  const [answer, setAnswer] = useState('')
  const [hit, setHit] = useState(0)
  const wanted = server.foreignProject(OWEN)
  async function tryToOpen() {
    setAnswer('')
    setHit((n) => n + 1)
    const reply = await server.handle('GET', `/api/projects/${wanted!.id}`, undefined, OWEN)
    setAnswer(reply.status === 404 ? '404: Project not found. Owen can’t even tell that it exists.' : `${reply.status}: no answer while a part of CloudPilot is off.`)
  }
  return (
    <section id="privacy" className="wrap split">
      <div>
        <h2 className="rise">Your data stays yours.</h2>
        <p className="lead">Many companies use CloudPilot, and none can see into another. If someone asks for a project that isn’t theirs, the answer is the same as for one that doesn’t exist.</p>
        <button type="button" className="go" onClick={() => void tryToOpen()}>Let Owen try to open it</button>
      </div>
      <div className="rooms" key={hit} data-hit={hit > 0}>
        <div><small>Juniper Dental</small><Line icon={<Avatar name="Owen Brandt" size={44} />} title="Owen Brandt" note="Owner" /><div className="request">Open Tidewater’s project</div></div>
        <i aria-hidden="true" />
        <div><small>Tidewater Outfitters</small><Line icon={<FolderKanban size={26} aria-hidden="true" />} title="Returns portal" note="Project" /><Line icon={<FolderKanban size={26} aria-hidden="true" />} title="Winter catalogue" note="Project" /></div>
        <p role="status" data-shown={answer !== ''}>{answer}</p>
      </div>
    </section>
  )
}

/* ---- plans ---- */

const PITCH: Record<string, string> = {
  FREE: 'Projects, tasks, team, costs and activity.',
  STARTER: 'Everything in Free, and you can change roles at any time.',
  PRO: 'Everything in Starter, for larger teams.',
}

export function Plans({ onStart }: { onStart: () => void }) {
  const [people, setPeople] = useState(3)
  const slider = useId()
  const fits = PLANS.find((plan) => people <= plan.maxMembers)
  return (
    <section id="plans" className="wrap">
      <h2 className="rise">Start free. Grow into more.</h2>
      <div className="how-many"><label htmlFor={slider}>People on your team</label><output htmlFor={slider}>{people}</output><input id={slider} type="range" min="1" max="50" value={people} onChange={(event) => setPeople(Number(event.target.value))} /></div>
      <div className="plans">
        {PLANS.map((plan) => (
          <article key={plan.id} data-fits={plan === fits}>
            <h3>{plan.displayName}</h3>
            <p className="huge">{plan.maxMembers}<small>people</small></p>
            <p className="huge">{plan.maxProjects}<small>projects</small></p>
            <p>{PITCH[plan.name]}</p>
          </article>
        ))}
      </div>
      <p className="start"><button type="button" className="go" onClick={onStart}>Start free</button><span>Everyone starts on Free. You can change plan inside the app.</span></p>
    </section>
  )
}

/* ---- questions ---- */

const QUESTIONS: [string, string][] = [
  ['What is CloudPilot?', 'One place for a team to plan projects, manage people and access, watch cloud costs, and see who changed what.'],
  ['Can other companies see our work?', 'No. The server decides which company you belong to from your sign-in, never from the address or a form, and every request is limited to it.'],
  ['Can it read our cloud bill?', 'Not yet. Budgets, warnings and charts work, but on sample costs. Connecting a cloud account isn’t possible today.'],
  ['What happens when I reach a plan’s limit?', 'Nothing is deleted. You can’t add more people or projects until you change your plan.'],
  ['What if part of CloudPilot goes down?', 'If the cache, the message queue or the history service stops, people can keep saving. If the main database stops, saves are refused with a clear message, and nothing is half saved.'],
  ['Can I run it on my own servers?', 'Yes. It starts with one Docker command, and files for Kubernetes are included.'],
]

export function Questions() {
  return (
    <section id="questions" className="wrap split questions">
      <h2 className="rise">Good questions.</h2>
      <div>{QUESTIONS.map(([question, answer], i) => <details key={question} open={i === 0}><summary>{question}</summary><p>{answer}</p></details>)}</div>
    </section>
  )
}
