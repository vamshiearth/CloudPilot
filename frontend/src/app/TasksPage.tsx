import { Plus, SquareCheckBig } from 'lucide-react'
import { useState } from 'react'
import type { Workspace } from '../types/workspace'
import { count, isLate } from './format'
import TaskSheet from './TaskSheet'
import TaskViews from './TaskViews'
import { Empty, PageHead } from './ui'

/** The tasks of every project that isn't archived. */
export default function TasksPage({ workspace, taskId }: { workspace: Workspace; taskId?: number }) {
  const { projects, can, go } = workspace
  const [adding, setAdding] = useState(false)
  const archived = new Set(projects.filter((project) => project.status === 'ARCHIVED').map((project) => project.id))
  const tasks = workspace.tasks.filter((task) => !archived.has(task.projectId))
  const open = tasks.filter((task) => task.status !== 'DONE').length
  const late = tasks.filter(isLate).length

  return (
    <>
      <PageHead title="Tasks" note={`${open} open${late ? `, ${late} late` : ''}, ${tasks.length - open} done`}>
        {can('TASK_CREATE') && projects.length > 0 && <button type="button" className="button" onClick={() => setAdding(true)}><Plus size={17} aria-hidden="true" />New task</button>}
      </PageHead>
      {projects.length === 0 ? (
        <Empty icon={<SquareCheckBig size={24} />} title="No tasks yet" action={can('PROJECT_CREATE') && <button type="button" className="button" onClick={() => go({ page: 'projects' })}>Go to projects</button>}>
          {can('PROJECT_CREATE') ? 'Tasks belong to a project, so create a project first.' : 'Tasks belong to a project. Your admin will add the first one.'}
        </Empty>
      ) : <TaskViews workspace={workspace} tasks={tasks} taskId={taskId} onTask={(id) => go({ page: 'tasks', id })} />}
      {adding && <TaskSheet workspace={workspace} start={{ assignedTo: null }} onClose={() => setAdding(false)} />}
      <p className="sr">{count(tasks.length, 'task')} in total</p>
    </>
  )
}
