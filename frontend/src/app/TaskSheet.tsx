import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link2, Trash2 } from 'lucide-react'
import { messageOf } from '../api/client'
import type { Task, TaskFields, TaskStatus, Workspace } from '../types/workspace'
import { addDays, isoDay, moment, shortDate, today } from './format'
import { pathOf } from './route'
import { COLUMNS, peopleFor, PRIORITY } from './tasks'
import { Confirm, Field, Notice, Sheet } from './ui'

type Start = Partial<TaskFields> & { projectId?: number }

/** Everything about one task. Without a task it makes a new one, starting from what is already known. */
export default function TaskSheet({ workspace, task, start = {}, fixedProject = false, onClose }: { workspace: Workspace; task?: Task; start?: Start; fixedProject?: boolean; onClose: () => void }) {
  const { can, projects, addTask, saveTask, removeTask, say, demo } = workspace
  const active = projects.filter((project) => project.status === 'ACTIVE')
  const from = task ?? start
  const [title, setTitle] = useState(from.title ?? '')
  const [description, setDescription] = useState(from.description ?? '')
  const [status, setStatus] = useState<TaskStatus>(from.status ?? 'TODO')
  const [priority, setPriority] = useState(from.priority ?? 'MEDIUM')
  const [due, setDue] = useState(from.dueDate?.slice(0, 10) ?? '')
  const [who, setWho] = useState(from.assignedTo ?? null)
  const [projectId, setProjectId] = useState(from.projectId ?? (active[0] ?? projects[0])?.id)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')
  const readOnly = task !== undefined && !can('TASK_UPDATE')
  const project = projects.find((p) => p.id === projectId)

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!title.trim()) return setError('Give the task a title.')
    setSaving(true)
    setError('')
    // Keep the time of day of a date that was not changed here.
    const dueDate = due === '' ? null : task?.dueDate?.slice(0, 10) === due ? task.dueDate : `${due}T00:00:00`
    const fields: TaskFields = { title: title.trim(), description, status, priority, dueDate, assignedTo: who }
    try {
      if (task) await saveTask(task, fields)
      else {
        await addTask(projectId, fields)
        say(`Added to ${project?.name}`)
      }
      onClose()
    } catch (problem) {
      setError(messageOf(problem))
      setSaving(false)
    }
  }

  async function copyLink() {
    if (!task) return
    try {
      await navigator.clipboard.writeText(window.location.origin + pathOf({ page: 'tasks', id: task.id }))
      say('Link copied')
    } catch {
      setError('Copying is blocked here.')
    }
  }

  if (deleting && task) {
    return (
      <Confirm title="Delete this task?" action="Delete task" onClose={() => setDeleting(false)} onConfirm={async () => { await removeTask(task); say('Task deleted'); onClose() }}>
        “{task.title}” will be gone for everyone. This can’t be undone.
      </Confirm>
    )
  }

  const soon = [['Today', 0], ['Tomorrow', 1], ['Next week', 7]] as const
  return (
    <Sheet title={task ? 'Task' : 'New task'} onClose={onClose} wide>
      <form onSubmit={(event) => void save(event)}>
        <fieldset disabled={readOnly || saving}>
          <Field label="Title">{(id) => <input id={id} value={title} maxLength={255} onChange={(event) => setTitle(event.target.value)} autoFocus={!task} required />}</Field>
          <Field label="Details">{(id) => <textarea id={id} rows={4} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Links, notes, what done looks like" />}</Field>
          <div className="field-row">
            {!task && !fixedProject && (
              <Field label="Project">{(id) => (
                <select id={id} value={projectId} onChange={(event) => setProjectId(Number(event.target.value))}>
                  {(active.length ? active : projects).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              )}</Field>
            )}
            <Field label="Who">{(id) => (
              <select id={id} value={who ?? ''} onChange={(event) => setWho(event.target.value === '' ? null : Number(event.target.value))}>
                <option value="">Nobody yet</option>
                {peopleFor(workspace, task).map((person) => <option key={person.id} value={person.id}>{person.name}{person.id === workspace.user.id ? ' (you)' : ''}</option>)}
              </select>
            )}</Field>
            <Field label="Status">{(id) => (
              <select id={id} value={status} onChange={(event) => setStatus(event.target.value as TaskStatus)}>
                {COLUMNS.map((c) => <option key={c.status} value={c.status}>{c.name}</option>)}
              </select>
            )}</Field>
            <Field label="Priority">{(id) => (
              <select id={id} value={priority} onChange={(event) => setPriority(event.target.value)}>
                {Object.entries(PRIORITY).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
              </select>
            )}</Field>
          </div>
          <Field label="Due">{(id) => (
            <div className="due">
              <input id={id} type="date" value={due} onChange={(event) => setDue(event.target.value)} />
              {!readOnly && <span className="chips">{soon.map(([name, days]) => { const day = isoDay(addDays(today(), days)); return <button type="button" key={name} aria-pressed={due === day} onClick={() => setDue(due === day ? '' : day)}>{name}</button> })}</span>}
            </div>
          )}</Field>
        </fieldset>
        {task && <p className="sheet-note">{project ? `In ${project.name}. ` : ''}Added by {task.createdByName} on {shortDate(moment(task.createdAt))}.</p>}
        {error && <Notice>{error}</Notice>}
        <div className="sheet-actions">
          {task && can('TASK_DELETE') && <button type="button" className="button quiet" onClick={() => setDeleting(true)}><Trash2 size={16} aria-hidden="true" />Delete</button>}
          {task && !demo && <button type="button" className="button quiet left" onClick={() => void copyLink()}><Link2 size={16} aria-hidden="true" />Copy link</button>}
          {!readOnly && <button type="submit" className="button" disabled={saving}>{saving ? 'Saving…' : task ? 'Save changes' : 'Add task'}</button>}
        </div>
      </form>
    </Sheet>
  )
}
