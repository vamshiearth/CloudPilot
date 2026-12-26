import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, CalendarDays, Check, CircleDollarSign, FolderPlus, ListChecks, PartyPopper, Plus, SquarePlus, UserPlus } from 'lucide-react'
import type { ReactNode } from 'react'
import { getBudget, getCostAnomaly, getDailyCosts } from '../api/costs'
import type { BudgetSummary, CostAnomalyAssessment, DailyCostSummary } from '../api/costs'
import type { Task, Workspace } from '../types/workspace'
import { EventRow } from './ActivityPage'
import { Spark } from './charts'
import { BudgetSheet } from './CostsPage'
import { addDays, byUrgency, count, dueWords, isLate, isoDay, money, today } from './format'
import { ProjectSheet } from './ProjectsPage'
import type { Creating } from './Shell'
import { countBy, nameOf, peopleIn, tasksOf, toggleDone } from './tasks'
import { TEMPLATES } from './templates'
import { Avatar, Empty, Faces, Loading, Mark, PageHead, PriorityIcon, Progress, Ring, Segments, Tick } from './ui'
import { useEvents } from './useEvents'

const greeting = (hour: number) => (hour < 5 ? 'Still up' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening')
const NEXT_SHOWN = 7
const DAYS = 14

type Costs = { budget: BudgetSummary; daily: DailyCostSummary[]; anomaly: CostAnomalyAssessment }

export default function HomePage({ workspace, onNew }: { workspace: Workspace; onNew: (what: Creating) => void }) {
  const { token, user, access, usage, projects, members, can, go } = workspace
  const [costs, setCosts] = useState<Costs | null>(null)
  const [budgeting, setBudgeting] = useState(false)
  const seesCosts = can('BILLING_READ')
  const seesTeam = can('USER_READ')
  const { events, error } = useEvents(workspace, 6, seesTeam)

  // An extra: the page is complete without it, so a failure here only leaves it out.
  const loadCosts = useMemo(() => async () => {
    try {
      const [budget, daily, anomaly] = await Promise.all([getBudget(token), getDailyCosts(token), getCostAnomaly(token)])
      setCosts({ budget, daily, anomaly })
    } catch {
      setCosts(null)
    }
  }, [token])
  useEffect(() => { if (seesCosts) void loadCosts() }, [seesCosts, loadCosts])

  const active = projects.filter((project) => project.status === 'ACTIVE')
  const tasks = useMemo(() => {
    const hidden = new Set(projects.filter((project) => project.status === 'ARCHIVED').map((project) => project.id))
    return workspace.tasks.filter((task) => !hidden.has(task.projectId))
  }, [workspace.tasks, projects])
  const open = tasks.filter((task) => task.status !== 'DONE')
  const late = open.filter(isLate).length
  const week = isoDay(addDays(today(), 7))
  const soon = open.filter((task) => task.dueDate && !isLate(task) && task.dueDate.slice(0, 10) < week)
  const by = countBy(tasks)
  const mine = open.filter((task) => task.assignedTo === access.userId)

  const summary = open.length === 0 ? '' : late ? ` ${count(late, 'task')} ${late === 1 ? 'is' : 'are'} late and ${soon.length} due this week.` : soon.length ? ` ${count(soon.length, 'task')} due this week, nothing late.` : ' Nothing is due this week.'

  return (
    <>
      <PageHead title={`${greeting(new Date().getHours())}, ${user.firstName}`} note={`${new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}.${summary}`}>
        {can('TASK_CREATE') && projects.length > 0 && <button type="button" className={can('PROJECT_CREATE') ? 'button quiet' : 'button'} onClick={() => onNew('task')}><Plus size={17} aria-hidden="true" />New task</button>}
        {can('PROJECT_CREATE') && <button type="button" className="button" onClick={() => onNew('project')}><Plus size={17} aria-hidden="true" />New project</button>}
      </PageHead>

      {can('PROJECT_CREATE') && <Start workspace={workspace} budget={seesCosts ? costs?.budget : undefined} onNew={onNew} onBudget={() => setBudgeting(true)} />}

      {projects.length > 0 && (
        <section className="tiles" aria-label="At a glance">
          <button type="button" className="tile" onClick={() => go({ page: 'tasks' })}>
            <small>Open tasks</small><b>{open.length}</b>
            <Progress {...by} label="All tasks" />
            <em>{by.done} done, {by.doing} in progress</em>
          </button>
          <button type="button" className="tile" onClick={() => go({ page: 'tasks' })}>
            <small>Due in 7 days</small><b>{soon.length}</b>
            <WeekBars tasks={soon} />
            <em data-tone={late ? 'hot' : undefined}>{late ? `${late} already late` : 'Nothing late'}</em>
          </button>
          {seesCosts ? (
            <button type="button" className="tile" onClick={() => go({ page: 'costs' })}>
              <small>Costs this month</small><b>{costs ? money(costs.budget.monthToDateCost, 0) : '–'}</b>
              {costs && costs.daily.length > 1 ? <Spark values={costs.daily.map((day) => day.costAmount)} /> : <span className="flat" aria-hidden="true" />}
              <em data-tone={costs?.anomaly.status === 'ANOMALY_CANDIDATE' ? 'hot' : undefined}>{!costs ? 'Not loaded' : costs.anomaly.status === 'ANOMALY_CANDIDATE' ? `Today is ${costs.anomaly.costPressure.toFixed(1)}× a normal day` : costs.budget.monthlyBudget === null ? 'No budget yet' : `${Math.round(costs.budget.usagePercentage)}% of ${money(costs.budget.monthlyBudget, 0)}`}</em>
            </button>
          ) : (
            <button type="button" className="tile" onClick={() => go({ page: 'tasks' })}>
              <small>Yours</small><b>{mine.length}</b><Progress {...countBy(tasks.filter((task) => task.assignedTo === access.userId))} label="Your tasks" /><em>{mine.length ? `Next: ${dueWords([...mine].sort(byUrgency)[0])}` : 'Nothing assigned to you'}</em>
            </button>
          )}
          {seesTeam ? (
            <button type="button" className="tile" onClick={() => go({ page: 'team' })}>
              <small>Team</small><b>{usage.activeMembers}<s> of {usage.maxMembers}</s></b>
              <Faces names={members.map(nameOf)} size={28} most={6} />
              <em>{usage.pendingInvitations ? `${usage.pendingInvitations} invited` : usage.memberLimitReached ? 'All places used' : `${usage.maxMembers - usage.reservedMemberSlots} places left`}</em>
            </button>
          ) : (
            <button type="button" className="tile" onClick={() => go({ page: 'projects' })}>
              <small>Projects</small><b>{active.length}</b><span className="marks" aria-hidden="true">{active.slice(0, 8).map((project) => <Mark key={project.id} project={project} size={22} />)}</span><em>Active now</em>
            </button>
          )}
        </section>
      )}

      {projects.length > 0 && (
        <div className="home-grid">
          <div>
            <UpNext workspace={workspace} tasks={open} mine={mine} anyDone={by.done > 0} onNew={() => onNew('task')} />
            {members.length > 1 && open.length > 0 && <Load workspace={workspace} tasks={open} />}
          </div>
          <div className="side">
            <section className="panel">
              <header><h2>Projects</h2><button type="button" className="link" onClick={() => go({ page: 'projects' })}>All<span className="sr"> projects</span><ArrowRight size={15} aria-hidden="true" /></button></header>
              {active.length === 0 ? <p className="soft">No active projects.</p> : (
                <ul className="project-lines">
                  {active.slice(0, 5).map((project) => {
                    const own = tasksOf(tasks, project.id)
                    const done = countBy(own).done
                    return (
                      <li key={project.id}>
                        <button type="button" onClick={() => go({ page: 'projects', id: project.id })}>
                          <Mark project={project} size={30} />
                          <span><b>{project.name}</b><small>{own.length ? `${done} of ${count(own.length, 'task')} done` : 'No tasks yet'}</small></span>
                          <Faces names={peopleIn(own.filter((task) => task.status !== 'DONE'))} size={24} most={3} />
                          <Ring part={own.length ? done / own.length : 0} size={34} />
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
            {seesTeam && (
              <section className="panel">
                <header><h2>Latest activity</h2><button type="button" className="link" onClick={() => go({ page: 'activity' })}>All<span className="sr"> activity</span><ArrowRight size={15} aria-hidden="true" /></button></header>
                {events === null ? (error ? <p className="soft">{error}</p> : <Loading rows={3} />) : events.length === 0 ? <p className="soft">Nothing yet. New projects and people show up here.</p> : <ul>{events.slice(0, 6).map((event) => <EventRow key={event.eventId} event={event} members={members} short />)}</ul>}
              </section>
            )}
          </div>
        </div>
      )}
      {projects.length === 0 && !can('PROJECT_CREATE') && <Empty icon={<FolderPlus size={24} />} title="No projects yet">Your admin will add the first one.</Empty>}
      {budgeting && costs && <BudgetSheet token={token} budget={costs.budget} onClose={() => setBudgeting(false)} onSaved={loadCosts} />}
    </>
  )
}

/** One bar for each of the next seven days, starting today. */
function WeekBars({ tasks }: { tasks: Task[] }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(today(), i))
  const counts = days.map((day) => tasks.filter((task) => task.dueDate?.slice(0, 10) === isoDay(day)).length)
  const most = Math.max(3, ...counts)
  return (
    <span className="week-bars" role="img" aria-label={days.map((day, i) => `${day.toLocaleDateString('en-US', { weekday: 'long' })} ${counts[i]}`).join(', ')}>
      {days.map((day, i) => <i key={i} data-none={counts[i] === 0} title={`${day.toLocaleDateString('en-US', { weekday: 'long' })}: ${count(counts[i], 'task')}`}><u style={{ height: `${(counts[i] / most) * 100}%` }} /></i>)}
    </span>
  )
}

/** What to do first, with the next two weeks above it. */
function UpNext({ workspace, tasks, mine, anyDone, onNew }: { workspace: Workspace; tasks: Task[]; mine: Task[]; anyDone: boolean; onNew: () => void }) {
  const { projects, can, go } = workspace
  const [whose, setWhose] = useState<'mine' | 'all'>(mine.length ? 'mine' : 'all')
  const [day, setDay] = useState('')
  const [allShown, setAllShown] = useState(false)
  const from = whose === 'mine' ? mine : tasks
  const list = from.filter((task) => !day || task.dueDate?.slice(0, 10) === day).sort(byUrgency)
  const shown = allShown ? list : list.slice(0, NEXT_SHOWN)

  return (
    <section className="panel up-next">
      <header>
        <h2>Up next</h2>
        <Segments label="Whose tasks" value={whose} onChange={(value) => { setWhose(value); setDay('') }} options={[{ value: 'mine', label: <>Yours<em>{mine.length}</em></> }, { value: 'all', label: <>Everyone’s<em>{tasks.length}</em></> }]} />
      </header>
      <div className="strip" role="group" aria-label="Pick a day">
        {Array.from({ length: DAYS }, (_, i) => {
          const date = addDays(today(), i)
          const iso = isoDay(date)
          const due = from.filter((task) => task.dueDate?.slice(0, 10) === iso)
          return (
            <button type="button" key={iso} aria-pressed={day === iso} data-weekend={date.getDay() % 6 === 0} aria-label={`${i === 0 ? 'Today' : date.toLocaleDateString('en-US', { weekday: 'short' })} ${date.getDate()}, ${date.toLocaleDateString('en-US', { month: 'long' })}: ${count(due.length, 'task')}`} onClick={() => setDay(day === iso ? '' : iso)}>
              <small>{i === 0 ? 'Today' : date.toLocaleDateString('en-US', { weekday: 'short' })}</small>{' '}<b>{date.getDate()}</b>
              <i aria-hidden="true">{due.slice(0, 3).map((task) => { const project = projects.find((p) => p.id === task.projectId); return project && <Mark key={task.id} project={project} size={6} /> })}</i>
            </button>
          )
        })}
      </div>
      {shown.length === 0 ? (
        <Empty icon={day ? <CalendarDays size={22} /> : <PartyPopper size={22} />} title={day ? 'Nothing due that day' : whose === 'mine' ? 'Nothing assigned to you' : anyDone ? 'Everything is done' : 'No tasks yet'} action={!day && whose === 'all' && can('TASK_CREATE') && <button type="button" className="button quiet" onClick={onNew}><Plus size={16} aria-hidden="true" />Add a task</button>}>
          {!day && whose === 'mine' && tasks.length > 0 && 'Open a task and choose yourself under “Who”.'}
        </Empty>
      ) : (
        <ul className="next-tasks">
          {shown.map((task) => {
            const project = projects.find((p) => p.id === task.projectId)
            return (
              <li key={task.id}>
                <Tick done={false} disabled={!can('TASK_UPDATE')} label={`Finish “${task.title}”`} onClick={() => toggleDone(workspace, task)} />
                <button type="button" className="row-open" onClick={() => go({ page: 'tasks', id: task.id })}><b>{task.title}</b>{project && <small><Mark project={project} />{project.name}</small>}</button>
                <span className="fact" title="Priority"><PriorityIcon priority={task.priority} /><span className="sr">{task.priority.toLowerCase()} priority</span></span>
                <span className="due-word" data-late={isLate(task)}>{dueWords(task)}</span>
                {task.assignedToName ? <Avatar name={task.assignedToName} size={26} /> : <span className="nobody" title="Nobody yet" />}
              </li>
            )
          })}
        </ul>
      )}
      {list.length > shown.length && <button type="button" className="link" onClick={() => setAllShown(true)}>Show {list.length - shown.length} more</button>}
    </section>
  )
}

/** How much each person has open, so nobody is buried and nothing is left lying around. */
function Load({ workspace: { members, access, go }, tasks }: { workspace: Workspace; tasks: Task[] }) {
  const rows = [...members.map((member) => ({ id: member.userId as number | null, name: nameOf(member), own: tasks.filter((task) => task.assignedTo === member.userId) })), { id: null, name: 'Nobody yet', own: tasks.filter((task) => task.assignedTo === null) }]
    .filter((row) => row.id !== null || row.own.length > 0)
    .sort((a, b) => Number(a.id === null) - Number(b.id === null) || b.own.length - a.own.length)
  const most = Math.max(...rows.map((row) => row.own.length))
  return (
    <section className="panel">
      <header><h2>Who has what</h2><button type="button" className="link" onClick={() => go({ page: 'tasks' })}>All<span className="sr"> tasks</span><ArrowRight size={15} aria-hidden="true" /></button></header>
      <ul className="load">
        {rows.slice(0, 8).map(({ id, name, own }) => {
          const late = own.filter(isLate).length
          return (
            <li key={id ?? 'nobody'}>
              {id === null ? <span className="nobody" /> : <Avatar name={name} size={26} />}
              <b>{name}{id === access.userId && ' (you)'}</b>
              <i aria-hidden="true"><u style={{ width: `${(own.length / most) * 100}%` }} /></i>
              <span>{own.length ? count(own.length, 'task') : 'Nothing open'}{late > 0 && <em data-tone="hot">{late} late</em>}</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/* ---- the first steps in a new company ---- */

type Step = { name: string; about: string; icon: ReactNode; done: boolean; action?: { name: string; run: () => void } }

function Start({ workspace, budget, onNew, onBudget }: { workspace: Workspace; budget?: BudgetSummary; onNew: (what: Creating) => void; onBudget: () => void }) {
  const { company, projects, tasks, usage, can, go, demo } = workspace
  const key = `cloudpilot_started_${company.id}`
  const [hidden, setHidden] = useState(() => (demo ? projects.length > 0 : localStorage.getItem(key) !== null))
  const [template, setTemplate] = useState<string | null>(null)

  const steps: Step[] = [
    { name: 'Create a project', about: 'It keeps the tasks of one piece of work together.', icon: <FolderPlus size={18} />, done: projects.length > 0, action: { name: 'New project', run: () => onNew('project') } },
    { name: 'Add a task', about: 'Give it a date and someone to do it.', icon: <SquarePlus size={18} />, done: tasks.length > 0, action: projects.length > 0 ? { name: 'New task', run: () => onNew('task') } : undefined },
    { name: 'Finish a task', about: 'Tick it, or move it to Done on the board.', icon: <ListChecks size={18} />, done: tasks.some((task) => task.status === 'DONE'), action: tasks.length > 0 ? { name: 'Open tasks', run: () => go({ page: 'tasks' }) } : undefined },
    ...(can('USER_INVITE') ? [{ name: 'Invite someone', about: 'Send a link. You choose what they can do.', icon: <UserPlus size={18} />, done: usage.reservedMemberSlots > 1, action: { name: 'Invite', run: () => onNew('invite') } }] : []),
    ...(can('BILLING_UPDATE') ? [{ name: 'Set a cloud budget', about: 'See a warning before a month runs over.', icon: <CircleDollarSign size={18} />, done: budget ? budget.monthlyBudget !== null : false, action: budget && { name: 'Set budget', run: onBudget } }] : []),
  ]
  const done = steps.filter((step) => step.done).length
  if (hidden || done === steps.length) return null
  const next = steps.findIndex((step) => !step.done)
  const fresh = projects.length === 0

  function hide() {
    setHidden(true)
    if (!demo) localStorage.setItem(key, 'hidden')
  }

  return (
    <div className="start" data-fresh={fresh}>
      <section className="start-steps">
        <header>
          <Ring part={done / steps.length} size={52}>{done}/{steps.length}</Ring>
          <span><h2>Set up {company.name}</h2><p>{fresh ? 'A few steps, and your team can start.' : `${count(steps.length - done, 'step')} to go.`}</p></span>
          {!fresh && <button type="button" className="link" onClick={hide}>Hide</button>}
        </header>
        <ol>
          {steps.map((step, index) => (fresh || !step.done) && (
            <li key={step.name} data-done={step.done} data-next={index === next}>
              <i aria-hidden="true">{step.done ? <Check size={18} strokeWidth={2.6} /> : step.icon}</i>
              <span><b>{step.name}{step.done && <span className="sr"> (done)</span>}</b><small>{step.about}</small></span>
              {!step.done && step.action && <button type="button" className={index === next ? 'button' : 'button quiet'} onClick={step.action.run}>{step.action.name}</button>}
            </li>
          ))}
        </ol>
      </section>
      {fresh && (
        <section className="start-templates">
          <h2>Or start from a ready-made project</h2>
          <p className="soft">Each one comes with tasks and dates you can change.</p>
          <ul>
            {TEMPLATES.map((t) => (
              <li key={t.name}>
                <button type="button" onClick={() => setTemplate(t.name)}>
                  <b>{t.name}</b><small>{t.about}</small>
                  <span aria-hidden="true">{t.tasks.slice(0, 3).map((task) => <i key={task.title}><PriorityIcon priority={task.priority} />{task.title}</i>)}</span>
                  <em>{t.tasks.length} tasks over {Math.ceil(Math.max(...t.tasks.map((task) => task.inDays)) / 7)} weeks<ArrowRight size={15} aria-hidden="true" /></em>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {template !== null && <ProjectSheet workspace={workspace} project={null} template={template} onClose={() => setTemplate(null)} />}
    </div>
  )
}
