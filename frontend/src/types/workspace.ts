import type { Route } from '../app/route'

export type User = {
  id: number
  email: string
  firstName: string
  lastName: string
  status: string
  tenantId: number | null
  tenantName: string | null
}

export type Access = { userId: number; email: string; tenantId: number; role: string; permissions: string[] }

export type Company = { id: number; name: string; slug: string; status: string }

/** A company the signed-in person can open. */
export type OwnCompany = { id: number; name: string; role: string }

export type ProjectStatus = 'ACTIVE' | 'COMPLETED' | 'ARCHIVED'

export type Project = {
  id: number
  name: string
  description: string | null
  status: ProjectStatus
  createdBy: number
  createdByEmail: string
  createdAt: string
  updatedAt: string
}

export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'DONE'

export type Task = {
  id: number
  projectId: number
  title: string
  description: string | null
  status: TaskStatus
  priority: string
  assignedTo: number | null
  assignedToName: string | null
  createdBy: number
  createdByName: string
  createdByEmail: string
  dueDate: string | null
  createdAt: string
  updatedAt: string
}

/** What a person can fill in or change. */
export type TaskFields = Pick<Task, 'title' | 'description' | 'status' | 'priority' | 'dueDate' | 'assignedTo'>

export type Member = {
  membershipId: number
  userId: number
  email: string
  firstName: string
  lastName: string
  role: string
  status: string
  joinedAt: string
}

export type Usage = {
  planName: string
  displayName: string
  currentProjects: number
  maxProjects: number
  activeMembers: number
  pendingInvitations: number
  reservedMemberSlots: number
  maxMembers: number
  projectLimitReached: boolean
  memberLimitReached: boolean
  features: string[]
}

export type Loaded = {
  access: Access
  company: Company
  companies: OwnCompany[]
  usage: Usage
  projects: Project[]
  tasks: Task[]
  /** Empty for people who may not see the team. */
  members: Member[]
}

/** What every screen shares. The shell loads it. */
export type Workspace = Loaded & {
  token: string
  user: User
  /** Inside the front page's demo. */
  demo: boolean
  can: (permission: string) => boolean
  /** Loads everything again. Call it after a change that is not listed here. */
  refresh: () => Promise<void>
  addTask: (projectId: number, fields: Partial<TaskFields> & { title: string }) => Promise<Task>
  /** Shows the change at once and saves it. Puts it back, with a message, when saving fails. */
  changeTask: (task: Task, changes: Partial<TaskFields>, said?: string) => Promise<void>
  /** The same, but a failure is thrown, so a form can show it. */
  saveTask: (task: Task, changes: Partial<TaskFields>) => Promise<void>
  removeTask: (task: Task) => Promise<void>
  /** A short message at the bottom of the screen. */
  say: (text: string, undo?: () => void) => void
  go: (route: Route) => void
}
