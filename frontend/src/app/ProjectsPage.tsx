import { useState } from 'react'
import type { FormEvent } from 'react'
import { CalendarDays, FolderKanban, Plus, Search } from 'lucide-react'
import { api, messageOf } from '../api/client'
import type { Project, ProjectStatus, Workspace } from '../types/workspace'
import { addDays, byUrgency, count, dueWords, isLate, isoDay, today } from './format'
import { countBy, peopleIn, tasksOf } from './tasks'
import { TEMPLATES } from './templates'
import { Empty, Faces, Field, Mark, Notice, PageHead, Pick, Progress, Segments, Sheet } from './ui'

export const PROJECT_STATUS: Record<ProjectStatus, string> = { ACTIVE: 'Active', COMPLETED: 'Completed', ARCHIVED: 'Archived' }

type Order = 'new' | 'name' | 'due'

export default function ProjectsPage({ workspace, onNew }: { workspace: Workspace; onNew: () => void }) {
  const { projects, tasks, usage, can, go } = workspace
  const [status, setStatus] = useState<ProjectStatus>('ACTIVE')
  const [text, setText] = useState('')
  const [order, setOrder] = useState<Order>('new')
  const left = usage.maxProjects - usage.currentProjects

  const cards = projects
    .filter((project) => project.status === status && `${project.name} ${project.description ?? ''}`.toLowerCase().includes(text.trim().toLowerCase()))
    .map((project) => {
      const own = tasksOf(tasks, project.id)
      const open = own.filter((task) => task.status !== 'DONE').sort(byUrgency)
      return { project, own, next: open.find((task) => task.dueDate), late: open.filter(isLate).length, people: peopleIn(open) }
    })
    .sort((a, b) => order === 'name' ? a.project.name.localeCompare(b.project.name)
      : order === 'due' ? (a.next?.dueDate ?? '9999').localeCompare(b.next?.dueDate ?? '9999')
        : b.project.id - a.project.id)

  return (
    <>
      <PageHead title="Projects" note={`${usage.currentProjects} of ${usage.maxProjects} on the ${usage.displayName} plan`}>
        {can('PROJECT_CREATE') && <button type="button" className="button" onClick={onNew}><Plus size={17} aria-hidden="true" />New project</button>}
      </PageHead>
      {projects.length === 0 ? (
        <Empty icon={<FolderKanban size={24} />} title="No projects yet">{can('PROJECT_CREATE') ? 'A project keeps its tasks together. Start empty, or pick a ready-made list of tasks.' : 'Your admin will add the first one.'}</Empty>
      ) : (
        <>
          <div className="toolbar" role="group" aria-label="Filter projects">
            <Segments label="Status" value={status} onChange={setStatus} options={(Object.keys(PROJECT_STATUS) as ProjectStatus[]).map((value) => ({ value, label: <>{PROJECT_STATUS[value]}<em>{projects.filter((project) => project.status === value).length}</em></> }))} />
            <label className="find"><Search size={16} aria-hidden="true" /><input type="search" aria-label="Find a project" placeholder="Find a project" value={text} onChange={(event) => setText(event.target.value)} /></label>
            <Pick label="Order" value={order} onChange={(value) => setOrder(value as Order)} options={[{ value: 'new', label: 'Newest first' }, { value: 'due', label: 'Due next' }, { value: 'name', label: 'By name' }]} />
          </div>
          {cards.length === 0 ? <Empty title={text ? `No project called “${text}”` : status === 'COMPLETED' ? 'Nothing completed yet' : status === 'ARCHIVED' ? 'Nothing archived' : 'No active projects'}>{!text && status !== 'ACTIVE' && 'Open a project to change its status.'}</Empty> : (
            <ul className="project-cards">
              {cards.map(({ project, own, next, late, people }) => {
                const by = countBy(own)
                return (
                  <li key={project.id} className="project-card">
                    <Mark project={project} size={38} />
                    <h2><button type="button" onClick={() => go({ page: 'projects', id: project.id })}>{project.name}</button></h2>
                    <p>{project.description || 'No description'}</p>
                    <Progress {...by} label={project.name} />
                    <footer>
                      <span>{own.length ? `${by.done} of ${count(own.length, 'task')} done` : 'No tasks yet'}</span>
                      {late > 0 ? <span className="due-word" data-late="true"><CalendarDays size={14} aria-hidden="true" />{late} late</span> : next && <span className="due-word" title={next.title}><CalendarDays size={14} aria-hidden="true" />{dueWords(next)}</span>}
                      <Faces names={people} />
                    </footer>
                  </li>
                )
              })}
              {status === 'ACTIVE' && !text && can('PROJECT_CREATE') && (
                left > 0 ? <li className="project-card ghost"><button type="button" onClick={onNew}><Plus size={22} aria-hidden="true" /><b>Add another</b><small>{left} left on {usage.displayName}</small></button></li>
                  : <li className="project-card ghost"><button type="button" onClick={() => go({ page: can('BILLING_READ') ? 'plan' : 'projects' })}><b>All {usage.maxProjects} projects used</b><small>{can('BILLING_READ') ? 'See bigger plans' : 'Ask an owner for a bigger plan'}</small></button></li>
              )}
            </ul>
          )}
        </>
      )}
    </>
  )
}

export function ProjectSheet({ workspace, project, template: startWith = '', onClose }: { workspace: Workspace; project: Project | null; template?: string; onClose: () => void }) {
  const { token, usage, can, refresh, say, go } = workspace
  const [name, setName] = useState(project?.name ?? startWith)
  const [description, setDescription] = useState(project?.description ?? '')
  const [status, setStatus] = useState<ProjectStatus>(project?.status ?? 'ACTIVE')
  const [template, setTemplate] = useState(startWith)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const chosen = TEMPLATES.find((t) => t.name === template)
  const full = !project && usage.projectLimitReached

  function pick(next: string) {
    // The name follows the choice until someone types their own.
    if (name === '' || name === template) setName(next)
    setTemplate(next)
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!name.trim()) return setError('Give the project a name.')
    setSaving(true)
    setError('')
    try {
      const body = { name: name.trim(), description: description.trim() }
      const saved = await api<Project>(token, project ? `/projects/${project.id}` : '/projects', {
        method: project ? 'PUT' : 'POST',
        body: project ? { ...body, status } : body,
        failed: 'The project was not saved. Please try again in a moment.',
      })
      if (!project) {
        const missing = await addTasks(saved.id)
        await refresh()
        go({ page: 'projects', id: saved.id })
        say(missing ? `The project is there, but ${count(missing, 'task')} could not be added` : `${saved.name} is ready`)
      } else {
        await refresh()
        say('Project saved')
      }
      onClose()
    } catch (problem) {
      setError(messageOf(problem))
      setSaving(false)
    }
  }

  /** One after another, so they keep their order. Returns how many failed. */
  async function addTasks(projectId: number) {
    const tasks = chosen?.tasks ?? []
    for (const [index, { title, priority, inDays }] of tasks.entries()) {
      try {
        await api(token, `/projects/${projectId}/tasks`, { method: 'POST', body: { title, priority, description: '', dueDate: `${isoDay(addDays(today(), inDays))}T00:00:00` } })
      } catch {
        return tasks.length - index
      }
    }
    return 0
  }

  return (
    <Sheet title={project ? 'Edit project' : 'New project'} onClose={onClose} wide={!project}>
      <form onSubmit={(event) => void save(event)}>
        {full && <Notice tone="warm">All {usage.maxProjects} projects on {usage.displayName} are used. {can('BILLING_UPDATE') ? <button type="button" className="link" onClick={() => { onClose(); go({ page: 'plan' }) }}>See bigger plans</button> : 'Ask an owner for a bigger plan, or delete a project you no longer need.'}</Notice>}
        <Field label="Project name">{(id) => <input id={id} value={name} maxLength={255} onChange={(event) => setName(event.target.value)} placeholder="Returns portal" autoFocus required />}</Field>
        <Field label="What is it for?">{(id) => <textarea id={id} rows={project ? 3 : 2} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Let customers print a return label without calling us." />}</Field>
        {project && (
          <Field label="Status" hint="Completed and archived projects still count toward your plan.">{(id) => <select id={id} value={status} onChange={(event) => setStatus(event.target.value as ProjectStatus)}>{Object.entries(PROJECT_STATUS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>}</Field>
        )}
        {!project && (
          <fieldset className="templates">
            <legend>Start with</legend>
            <label><input type="radio" name="template" checked={template === ''} onChange={() => pick('')} /><span><b>An empty board</b><small>Add your own tasks</small></span></label>
            {TEMPLATES.map((t) => <label key={t.name}><input type="radio" name="template" checked={template === t.name} onChange={() => pick(t.name)} /><span><b>{t.name}</b><small>{t.tasks.length} tasks with dates</small></span></label>)}
          </fieldset>
        )}
        {chosen && <ol className="preview" aria-label={`Tasks in ${chosen.name}`}>{chosen.tasks.map((task) => <li key={task.title}>{task.title}<small>{dueWords({ status: 'TODO', dueDate: isoDay(addDays(today(), task.inDays)) } as Parameters<typeof dueWords>[0])}</small></li>)}</ol>}
        {error && <Notice>{error}</Notice>}
        <div className="sheet-actions"><button type="submit" className="button" disabled={saving}>{saving ? (chosen ? 'Adding the tasks…' : 'Saving…') : project ? 'Save changes' : 'Create project'}</button></div>
      </form>
    </Sheet>
  )
}
