import type { Member, Task, TaskStatus, Workspace } from '../types/workspace'
import { daysFromNow, dayOf, isLate } from './format'

export const COLUMNS: { status: TaskStatus; name: string }[] = [
  { status: 'TODO', name: 'To do' },
  { status: 'IN_PROGRESS', name: 'In progress' },
  { status: 'DONE', name: 'Done' },
]
export const statusName = (status: TaskStatus) => COLUMNS.find((column) => column.status === status)!.name
export const PRIORITY: Record<string, string> = { HIGH: 'High', MEDIUM: 'Medium', LOW: 'Low' }

export const nameOf = (member: Pick<Member, 'firstName' | 'lastName'>) => `${member.firstName} ${member.lastName}`

/** Who a task can go to. People who may not see the team can still take a task themselves. */
export function peopleFor({ members, user, access }: Workspace, task?: Task) {
  const people = members.length ? members.map((member) => ({ id: member.userId, name: nameOf(member) })) : [{ id: access.userId, name: nameOf(user) }]
  if (task?.assignedTo && task.assignedToName && !people.some((person) => person.id === task.assignedTo)) people.push({ id: task.assignedTo, name: task.assignedToName })
  return people
}

export const countBy = (tasks: Task[]) => ({
  todo: tasks.filter((task) => task.status === 'TODO').length,
  doing: tasks.filter((task) => task.status === 'IN_PROGRESS').length,
  done: tasks.filter((task) => task.status === 'DONE').length,
})

export const tasksOf = (tasks: Task[], projectId: number) => tasks.filter((task) => task.projectId === projectId)

/** The people who have something to do in a list of tasks, each once. */
export const peopleIn = (tasks: Task[]) => [...new Set(tasks.flatMap((task) => task.assignedToName ?? []))]

/** Finishes a task or opens it again, with a way back. */
export function toggleDone({ changeTask, say }: Workspace, task: Task) {
  const status = task.status === 'DONE' ? 'TODO' : 'DONE'
  void changeTask(task, { status })
  if (status === 'DONE') say(`“${task.title}” is done`, () => void changeTask({ ...task, status }, { status: task.status }))
}

type Group = { name: string; tone?: 'hot'; tasks: Task[] }

/** Splits tasks by when they are due. Empty groups are left out. */
export function byWhen(tasks: Task[]): Group[] {
  const days = (task: Task) => (task.dueDate ? daysFromNow(dayOf(task.dueDate)) : Infinity)
  const open = tasks.filter((task) => task.status !== 'DONE')
  const groups: Group[] = [
    { name: 'Late', tone: 'hot', tasks: open.filter(isLate) },
    { name: 'Today', tasks: open.filter((task) => days(task) === 0) },
    { name: 'Next 7 days', tasks: open.filter((task) => days(task) > 0 && days(task) <= 7) },
    { name: 'Later', tasks: open.filter((task) => days(task) > 7 && days(task) < Infinity) },
    { name: 'No date', tasks: open.filter((task) => days(task) === Infinity) },
    { name: 'Done', tasks: tasks.filter((task) => task.status === 'DONE') },
  ]
  return groups.filter((group) => group.tasks.length > 0)
}
