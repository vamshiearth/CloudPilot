import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, ArrowRight, CalendarDays, ChevronLeft, ChevronRight, Columns3, List, Plus, Search, UserRound, X } from 'lucide-react'
import { messageOf } from '../api/client'
import type { Project, Task, TaskFields, TaskStatus, Workspace } from '../types/workspace'
import { addDays, byLatestChange, byUrgency, count, dueWords, isLate, isoDay, shortDate, today, dayOf } from './format'
import { byWhen, COLUMNS, peopleFor, PRIORITY, statusName, toggleDone } from './tasks'
import TaskSheet from './TaskSheet'
import { Avatar, Empty, Mark, Pick, PriorityIcon, Segments, StatusIcon, Tick } from './ui'

type View = 'board' | 'list' | 'calendar'
type Start = Partial<TaskFields> & { projectId?: number }
type Shared = { workspace: Workspace; tasks: Task[]; projectId?: number; projectOf: (task: Task) => Project | undefined; open: (task: Task) => void; start: (from: Start) => void }

const VIEW = 'cloudpilot_tasks'
const DONE_SHOWN = 15

/** The same tasks as a board, a list or a calendar, with one set of filters. */
export default function TaskViews({ workspace, tasks, projectId, taskId, onTask }: { workspace: Workspace; tasks: Task[]; projectId?: number; taskId?: number; onTask?: (id?: number) => void }) {
  const { projects, user, can, demo, tasks: all } = workspace
  const [view, setView] = useState<View>(() => (demo ? 'board' : (localStorage.getItem(VIEW) as View | null) ?? 'board'))
  const [text, setText] = useState('')
  const [only, setOnly] = useState('')
  const [who, setWho] = useState('')
  const [priority, setPriority] = useState('')
  const [picked, setPicked] = useState<number | undefined>()
  const [starting, setStarting] = useState<Start | null>(null)

  const openId = onTask ? taskId : picked
  const setOpen = onTask ?? setPicked
  const shownTask = openId === undefined ? undefined : all.find((task) => task.id === openId)
  const byId = useMemo(() => new Map(projects.map((project) => [project.id, project])), [projects])
  const people = useMemo(() => {
    const known = new Map(peopleFor(workspace).map((person) => [person.id, person.name]))
    for (const task of tasks) if (task.assignedTo && task.assignedToName) known.set(task.assignedTo, task.assignedToName)
    return [...known]
  }, [workspace, tasks])

  const words = text.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = tasks.filter((task) =>
    (!only || task.projectId === Number(only))
    && (!who || (who === 'none' ? task.assignedTo === null : task.assignedTo === Number(who)))
    && (!priority || task.priority === priority)
    && words.every((word) => `${task.title} ${task.description ?? ''}`.toLowerCase().includes(word)))
  const filtered = Boolean(only || who || priority || words.length)

  function changeView(next: View) {
    setView(next)
    if (!demo) localStorage.setItem(VIEW, next)
  }
  function clear() { setText(''); setOnly(''); setWho(''); setPriority('') }

  const shared: Shared = {
    workspace, tasks: shown, projectId, projectOf: (task) => byId.get(task.projectId), open: (task) => setOpen(task.id),
    start: (from) => setStarting({ projectId: projectId ?? (only ? Number(only) : undefined), assignedTo: who && who !== 'none' ? Number(who) : null, ...(priority && { priority }), ...from }),
  }

  return (
    <>
      <div className="toolbar" role="group" aria-label="Filter tasks">
        <label className="find"><Search size={16} aria-hidden="true" /><input type="search" aria-label="Find a task" placeholder="Find a task" value={text} onChange={(event) => setText(event.target.value)} /></label>
        {projectId === undefined && projects.length > 1 && <Pick label="Project" tone={only && 'on'} value={only} onChange={setOnly} options={[{ value: '', label: 'All projects' }, ...projects.map((project) => ({ value: String(project.id), label: project.name }))]} />}
        <Pick label="Person" tone={who && 'on'} value={who} onChange={setWho} options={[{ value: '', label: 'Everyone' }, { value: String(user.id), label: 'Mine' }, { value: 'none', label: 'Nobody yet' }, ...people.filter(([id]) => id !== user.id).map(([id, name]) => ({ value: String(id), label: name }))]} />
        <Pick label="Priority" tone={priority && 'on'} value={priority} onChange={setPriority} options={[{ value: '', label: 'Any priority' }, ...Object.entries(PRIORITY).map(([value, label]) => ({ value, label }))]} />
        {filtered && <button type="button" className="link" onClick={clear}><X size={15} aria-hidden="true" />Clear</button>}
        <Segments label="Show as" value={view} onChange={changeView} options={[
          { value: 'board', title: 'Board', label: <><Columns3 size={16} aria-hidden="true" /><span>Board</span></> },
          { value: 'list', title: 'List', label: <><List size={16} aria-hidden="true" /><span>List</span></> },
          { value: 'calendar', title: 'Calendar', label: <><CalendarDays size={16} aria-hidden="true" /><span>Calendar</span></> },
        ]} />
      </div>
      <p className="sr" role="status">{filtered ? `${count(shown.length, 'task')} found` : ''}</p>
      {filtered && shown.length === 0 && view !== 'calendar' ? <Empty title="No task fits these filters" action={<button type="button" className="button quiet" onClick={clear}>Clear the filters</button>} />
        : view === 'board' ? <Board {...shared} /> : view === 'list' ? <TaskList {...shared} /> : <Calendar {...shared} />}
      {shownTask && <TaskSheet key={shownTask.id} workspace={workspace} task={shownTask} onClose={() => setOpen(undefined)} />}
      {openId !== undefined && !shownTask && <Missing onClose={() => setOpen(undefined)} />}
      {starting && can('TASK_CREATE') && <TaskSheet workspace={workspace} start={starting} fixedProject={projectId !== undefined} onClose={() => setStarting(null)} />}
    </>
  )
}

const Missing = ({ onClose }: { onClose: () => void }) => (
  <div className="notice" data-tone="info" role="status">This task isn’t here any more. It may have been deleted. <button type="button" className="link" onClick={onClose}>Close</button></div>
)

function Due({ task }: { task: Task }) {
  if (!task.dueDate) return null
  return <span className="due-word" data-late={isLate(task)} title={shortDate(dayOf(task.dueDate))}><CalendarDays size={14} aria-hidden="true" />{dueWords(task)}</span>
}

const Who = ({ task, size = 25 }: { task: Task; size?: number }) => task.assignedToName
  ? <><span className="sr">For {task.assignedToName}</span><Avatar name={task.assignedToName} size={size} /></>
  : <span className="nobody" title="Nobody yet" style={{ width: size, height: size }}><UserRound size={size * 0.52} aria-hidden="true" /><span className="sr">Nobody yet</span></span>

/* ---- board ---- */

/** Three columns. Drag a card, use its arrows, or open it to change anything. */
function Board({ workspace, tasks, projectId, projectOf, open, start }: Shared) {
  const { can, changeTask, say } = workspace
  const [over, setOver] = useState<TaskStatus | null>(null)
  const [allDone, setAllDone] = useState(false)
  const canMove = can('TASK_UPDATE')

  function move(task: Task, status: TaskStatus) {
    if (task.status === status) return
    void changeTask(task, { status })
    say(`Moved to ${statusName(status)}`, () => void changeTask({ ...task, status }, { status: task.status }))
  }

  return (
    <div className="board">
      {COLUMNS.map(({ status, name }, column) => {
        const inColumn = tasks.filter((task) => task.status === status).sort(status === 'DONE' ? byLatestChange : byUrgency)
        const cards = status === 'DONE' && !allDone ? inColumn.slice(0, DONE_SHOWN) : inColumn
        return (
          <section
            key={status}
            className="column"
            aria-label={name}
            data-over={over === status}
            onDragOver={(event) => { if (canMove) { event.preventDefault(); setOver(status) } }}
            onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setOver(null) }}
            onDrop={(event) => {
              event.preventDefault()
              setOver(null)
              const task = tasks.find((t) => t.id === Number(event.dataTransfer.getData('text/plain')))
              if (task) move(task, status)
            }}
          >
            <h2><StatusIcon status={status} />{name}<span>{inColumn.length}</span></h2>
            <ul>
              {cards.map((task) => {
                const project = projectOf(task)
                return (
                  <li key={task.id} className="task" data-done={status === 'DONE'} draggable={canMove} onDragStart={(event) => { event.dataTransfer.setData('text/plain', String(task.id)); event.dataTransfer.effectAllowed = 'move' }}>
                    {projectId === undefined && project && <small><Mark project={project} />{project.name}</small>}
                    <button type="button" className="task-open" onClick={() => open(task)}>{task.title}</button>
                    <div className="task-facts">
                      <span title={`${PRIORITY[task.priority]} priority`}><PriorityIcon priority={task.priority} />{PRIORITY[task.priority] ?? task.priority}</span>
                      <Due task={task} />
                      <Who task={task} />
                    </div>
                    {canMove && (
                      <div className="task-moves">
                        {column > 0 && <button type="button" aria-label={`Move “${task.title}” back to ${COLUMNS[column - 1].name}`} onClick={() => move(task, COLUMNS[column - 1].status)}><ArrowLeft size={15} aria-hidden="true" /></button>}
                        {column < 2 && <button type="button" aria-label={`Move “${task.title}” to ${COLUMNS[column + 1].name}`} onClick={() => move(task, COLUMNS[column + 1].status)}><ArrowRight size={15} aria-hidden="true" /></button>}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
            {cards.length < inColumn.length && <button type="button" className="add-task" onClick={() => setAllDone(true)}>Show all {inColumn.length}</button>}
            {cards.length === 0 && <p className="column-empty">{status === 'TODO' ? 'Nothing waiting' : status === 'IN_PROGRESS' ? 'Move a task here when someone starts on it' : 'Finished tasks land here'}</p>}
            {can('TASK_CREATE') && status !== 'DONE' && <QuickAdd workspace={workspace} status={status} projectId={projectId} start={start} />}
          </section>
        )
      })}
    </div>
  )
}

/** Type a title and press Enter, again and again. On the page with every project it opens the full form. */
function QuickAdd({ workspace, status, projectId, start }: { workspace: Workspace; status: TaskStatus; projectId?: number; start: (from: Start) => void }) {
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)

  async function add(event: FormEvent) {
    event.preventDefault()
    if (!title.trim() || projectId === undefined) return
    setBusy(true)
    try {
      await workspace.addTask(projectId, { title: title.trim(), status })
      setTitle('')
    } catch (problem) {
      workspace.say(messageOf(problem))
    } finally {
      setBusy(false)
    }
  }

  if (!open) return <button type="button" className="add-task" onClick={() => (projectId === undefined ? start({ status }) : setOpen(true))}><Plus size={16} aria-hidden="true" />Add a task</button>
  return (
    <form className="quick" onSubmit={(event) => void add(event)}>
      <input aria-label={`New task in ${statusName(status)}`} placeholder="What needs doing? Press Enter" value={title} maxLength={255} readOnly={busy} autoFocus onChange={(event) => setTitle(event.target.value)} onKeyDown={(event) => { if (event.key === 'Escape') setOpen(false) }} onBlur={() => { if (!title.trim()) setOpen(false) }} />
    </form>
  )
}

/* ---- list ---- */

function TaskList({ workspace, tasks, projectId, projectOf, open, start }: Shared) {
  const { can, changeTask } = workspace
  const [allDone, setAllDone] = useState(false)
  const canChange = can('TASK_UPDATE')
  if (tasks.length === 0) return <Empty title="No tasks yet" action={can('TASK_CREATE') && <button type="button" className="button" onClick={() => start({})}><Plus size={16} aria-hidden="true" />Add a task</button>} />
  return (
    <div className="task-list">
      {byWhen(tasks).map((group) => {
        const done = group.name === 'Done'
        const rows = [...group.tasks].sort(done ? byLatestChange : byUrgency).slice(0, done && !allDone ? DONE_SHOWN : undefined)
        return (
          <section key={group.name}>
            <h2 data-tone={group.tone}>{group.name}<span>{group.tasks.length}</span></h2>
            <ul>
              {rows.map((task) => {
                const project = projectOf(task)
                return (
                  <li key={task.id} data-done={done}>
                    <Tick done={done} disabled={!canChange} label={done ? `Open “${task.title}” again` : `Finish “${task.title}”`} onClick={() => toggleDone(workspace, task)} />
                    <button type="button" className="row-open" onClick={() => open(task)}><b>{task.title}</b>{projectId === undefined && project && <small><Mark project={project} />{project.name}</small>}</button>
                    <Pick label={`Status of “${task.title}”`} disabled={!canChange} value={task.status} icon={<StatusIcon status={task.status} size={15} />} onChange={(status) => void changeTask(task, { status: status as TaskStatus })} options={COLUMNS.map((column) => ({ value: column.status, label: column.name }))} />
                    <span className="fact" title={`${PRIORITY[task.priority]} priority`}><PriorityIcon priority={task.priority} />{PRIORITY[task.priority] ?? task.priority}</span>
                    <span className="fact when"><Due task={task} /></span>
                    <Who task={task} size={28} />
                  </li>
                )
              })}
            </ul>
            {rows.length < group.tasks.length && <button type="button" className="link" onClick={() => setAllDone(true)}>Show all {group.tasks.length}</button>}
          </section>
        )
      })}
    </div>
  )
}

/* ---- calendar ---- */

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const PER_DAY = 3

/** Tasks on the day they are due. Drag one to another day to change its date. */
function Calendar({ workspace, tasks, projectOf, open, start }: Shared) {
  const { can, changeTask, say } = workspace
  const [month, setMonth] = useState(() => new Date(today().getFullYear(), today().getMonth(), 1))
  const [chosen, setChosen] = useState(() => isoDay(today()))
  const [over, setOver] = useState('')
  const canMove = can('TASK_UPDATE')
  const first = addDays(month, -month.getDay())
  const weeks = Math.ceil((month.getDay() + new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()) / 7)
  const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(first, i))
  const byDay = useMemo(() => {
    const map = new Map<string, Task[]>()
    for (const task of tasks) if (task.dueDate) map.set(task.dueDate.slice(0, 10), [...(map.get(task.dueDate.slice(0, 10)) ?? []), task])
    for (const list of map.values()) list.sort((a, b) => Number(a.status === 'DONE') - Number(b.status === 'DONE') || byUrgency(a, b))
    return map
  }, [tasks])
  const undated = tasks.filter((task) => !task.dueDate && task.status !== 'DONE')
  const step = (by: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + by, 1))

  function moveTo(task: Task, day: string) {
    if (task.dueDate?.slice(0, 10) === day) return
    const dueDate = `${day}T00:00:00`
    void changeTask(task, { dueDate })
    say(`Due ${shortDate(dayOf(day))}`, () => void changeTask({ ...task, dueDate }, { dueDate: task.dueDate }))
  }

  const chip = (task: Task) => {
    const project = projectOf(task)
    return (
      <button type="button" key={task.id} className="day-task" data-done={task.status === 'DONE'} data-late={isLate(task)} draggable={canMove} title={project && `${task.title}, ${project.name}`} onClick={() => open(task)} onDragStart={(event) => { event.dataTransfer.setData('text/plain', String(task.id)); event.dataTransfer.effectAllowed = 'move' }}>
        {project && <Mark project={project} size={8} />}<span>{task.title}</span>
      </button>
    )
  }

  return (
    <div className="calendar">
      <header>
        <h2>{month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</h2>
        <button type="button" className="button quiet" onClick={() => { setMonth(new Date(today().getFullYear(), today().getMonth(), 1)); setChosen(isoDay(today())) }}>Today</button>
        <button type="button" className="round" aria-label="Month before" onClick={() => step(-1)}><ChevronLeft size={18} aria-hidden="true" /></button>
        <button type="button" className="round" aria-label="Month after" onClick={() => step(1)}><ChevronRight size={18} aria-hidden="true" /></button>
      </header>
      <div className="weekdays" aria-hidden="true">{WEEKDAYS.map((name) => <span key={name}>{name.slice(0, 3)}</span>)}</div>
      <ol className="days">
        {days.map((date) => {
          const day = isoDay(date)
          const due = byDay.get(day) ?? []
          return (
            <li
              key={day}
              data-other={date.getMonth() !== month.getMonth()}
              data-today={day === isoDay(today())}
              data-chosen={day === chosen}
              data-over={over === day}
              onDragOver={(event) => { if (canMove) { event.preventDefault(); setOver(day) } }}
              onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setOver('') }}
              onDrop={(event) => { event.preventDefault(); setOver(''); const task = tasks.find((t) => t.id === Number(event.dataTransfer.getData('text/plain'))); if (task) moveTo(task, day) }}
            >
              <button type="button" className="day" aria-label={`${date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}: ${count(due.length, 'task')}`} aria-pressed={day === chosen} onClick={() => setChosen(day)}><b>{date.getDate()}</b><i aria-hidden="true">{due.slice(0, 4).map((task) => { const project = projectOf(task); return project && <Mark key={task.id} project={project} size={6} /> })}</i></button>
              <div>{due.slice(0, due.length > PER_DAY ? PER_DAY - 1 : PER_DAY).map(chip)}{due.length > PER_DAY && <button type="button" className="day-more" onClick={() => setChosen(day)}>{due.length - PER_DAY + 1} more</button>}</div>
              {can('TASK_CREATE') && workspace.projects.length > 0 && <button type="button" className="day-add" aria-label={`Add a task for ${shortDate(date)}`} onClick={() => start({ dueDate: `${day}T00:00:00` })}><Plus size={14} aria-hidden="true" /></button>}
            </li>
          )
        })}
      </ol>
      <div className="day-lists">
        <section><h3>{dayOf(chosen).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</h3>{(byDay.get(chosen) ?? []).length === 0 ? <p className="soft">Nothing due.</p> : byDay.get(chosen)!.map(chip)}</section>
        {undated.length > 0 && <section><h3>No date yet</h3>{undated.slice(0, 12).map(chip)}{canMove && <p className="soft">Drag one onto a day to plan it.</p>}</section>}
      </div>
    </div>
  )
}
