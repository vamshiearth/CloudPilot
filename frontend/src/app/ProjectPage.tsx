import { useState } from 'react'
import { ArrowLeft, Pencil, Plus, Trash2 } from 'lucide-react'
import { api, messageOf } from '../api/client'
import type { ProjectStatus, Workspace } from '../types/workspace'
import { byUrgency, count, dueWords, isLate, moment, shortDate } from './format'
import { ProjectSheet, PROJECT_STATUS } from './ProjectsPage'
import { countBy, peopleIn, tasksOf } from './tasks'
import TaskSheet from './TaskSheet'
import TaskViews from './TaskViews'
import { Confirm, Empty, Faces, Mark, PageHead, Pick, Progress } from './ui'

export default function ProjectPage({ workspace, projectId }: { workspace: Workspace; projectId: number }) {
  const { token, projects, members, can, refresh, say, go } = workspace
  const [open, setOpen] = useState<'edit' | 'delete' | 'task' | null>(null)
  const [status, setStatus] = useState<ProjectStatus | null>(null)
  const project = projects.find((p) => p.id === projectId)
  const back = <button type="button" className="link back" onClick={() => go({ page: 'projects' })}><ArrowLeft size={16} aria-hidden="true" />All projects</button>
  if (!project) return <>{back}<Empty title="This project isn’t here">It may have been deleted.</Empty></>

  const tasks = tasksOf(workspace.tasks, projectId)
  const by = countBy(tasks)
  const late = tasks.filter(isLate).length
  const next = tasks.filter((task) => task.status !== 'DONE' && task.dueDate).sort(byUrgency)[0]
  const people = peopleIn(tasks)
  const author = members.find((member) => member.userId === project.createdBy)

  async function changeStatus(wanted: ProjectStatus) {
    if (!project) return
    setStatus(wanted)
    try {
      await api(token, `/projects/${projectId}`, { method: 'PUT', body: { name: project.name, description: project.description, status: wanted }, failed: 'The status was not changed.' })
      await refresh()
      say(`${project.name} is ${PROJECT_STATUS[wanted].toLowerCase()}`)
    } catch (problem) {
      say(messageOf(problem))
    } finally {
      setStatus(null)
    }
  }

  return (
    <>
      {back}
      <PageHead before={<Mark project={project} size={52} />} title={project.name} note={project.description || undefined}>
        {can('TASK_CREATE') && <button type="button" className="button" onClick={() => setOpen('task')}><Plus size={17} aria-hidden="true" />New task</button>}
        {can('PROJECT_UPDATE') && <button type="button" className="button quiet" onClick={() => setOpen('edit')}><Pencil size={16} aria-hidden="true" />Edit</button>}
        {can('PROJECT_DELETE') && <button type="button" className="button quiet" onClick={() => setOpen('delete')}><Trash2 size={16} aria-hidden="true" />Delete</button>}
      </PageHead>
      <dl className="facts">
        <div className="grow"><dt>Progress</dt><dd>{tasks.length ? `${by.done} of ${count(tasks.length, 'task')} done` : 'No tasks yet'}<Progress {...by} label={project.name} /></dd></div>
        <div><dt>Status</dt><dd>{can('PROJECT_UPDATE') ? <Pick label="Project status" value={status ?? project.status} disabled={status !== null} onChange={(value) => void changeStatus(value as ProjectStatus)} options={Object.entries(PROJECT_STATUS).map(([value, label]) => ({ value, label }))} /> : PROJECT_STATUS[project.status]}</dd></div>
        <div><dt>{late ? 'Late' : 'Due next'}</dt><dd data-tone={late ? 'hot' : undefined}>{late ? count(late, 'task') : next ? dueWords(next) : 'Nothing planned'}</dd></div>
        {people.length > 0 && <div><dt>Working on it</dt><dd><Faces names={people} size={28} /></dd></div>}
        <div><dt>Created</dt><dd>{shortDate(moment(project.createdAt))}{author && ` by ${author.firstName}`}</dd></div>
      </dl>
      <TaskViews workspace={workspace} tasks={tasks} projectId={projectId} />
      {open === 'edit' && <ProjectSheet workspace={workspace} project={project} onClose={() => setOpen(null)} />}
      {open === 'task' && <TaskSheet workspace={workspace} start={{ projectId }} fixedProject onClose={() => setOpen(null)} />}
      {open === 'delete' && (
        <Confirm
          title="Delete this project?"
          action={tasks.length ? `Delete it with ${count(tasks.length, 'task')}` : 'Delete project'}
          onClose={() => setOpen(null)}
          onConfirm={async () => {
            await api(token, `/projects/${projectId}?withTasks=${tasks.length > 0}`, { method: 'DELETE', failed: 'The project was not deleted. Please try again in a moment.' })
            go({ page: 'projects' })
            say(`${project.name} is deleted`)
            await refresh()
          }}
        >
          “{project.name}” {tasks.length ? `and its ${count(tasks.length, 'task')}` : ''} will be gone for everyone. This can’t be undone.{tasks.length > 0 && ' To keep the tasks, archive the project instead.'}
        </Confirm>
      )}
    </>
  )
}
