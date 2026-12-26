import { costs, EARLIER, isoDate, PEOPLE, PERMISSIONS, PLANS, PROJECTS, ROLES, TASKS, TENANTS } from './data'
import type { Person, Role } from './data'

// A stand-in for CloudPilot's server that runs in the visitor's browser. It follows the same
// rules as the Java services: roles, plan limits, one organization never seeing another, and
// history entries that are saved with the change and sent on later.
// Two things differ: waits are shorter, and nothing leaves this browser tab.

export type PartId = 'web' | 'core' | 'redis' | 'postgres' | 'kafka' | 'audit'

/** Where a history entry is: saved and waiting in PostgreSQL, waiting in Kafka, or written down. */
export type Stage = 'postgres' | 'kafka' | 'recorded'

export type HistoryEntry = {
  id: number
  eventId: string
  tenantId: number
  actorUserId: number
  type: string
  resourceType: string
  resourceId: string
  label: string
  description: string
  occurredAt: string
  receivedAt: string | null
  stage: Stage
  /** Was held up because something it needed was off. */
  delayed: boolean
}

export type LogLine = { id: number; part: PartId; level: 'INFO' | 'WARN' | 'ERROR'; text: string }

export type Snapshot = {
  parts: Record<PartId, boolean>
  entries: HistoryEntry[]
  log: LogLine[]
  saved: number
  refused: number
}

type Project = {
  id: number; tenantId: number; name: string; description: string; status: string
  createdBy: number; createdAt: string; updatedAt: string
}
type Task = {
  id: number; tenantId: number; projectId: number; title: string; description: string
  status: string; priority: string; assignedTo: number | null; createdBy: number; dueDate: string | null
  createdAt: string; updatedAt: string
}
type Member = { membershipId: number; personId: number; role: Role; active: boolean; joinedAt: string }
type Invitation = {
  id: number; tenantId: number; email: string; role: Role; status: string
  invitedBy: number; token: string; expiresAt: string; createdAt: string
}

type Reply = { status: number; body?: unknown; type?: string }

class Refusal extends Error {
  status: number
  code: string
  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

const HOUR = 3_600_000
const DAY = 24 * HOUR
const TICK_MS = 1_000
const LONGEST_WAIT_S = 4

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Java's LocalDateTime: UTC, without saying so. */
const localTime = (at = Date.now()) => new Date(at).toISOString().slice(0, 23)

/** A due date is a day, the same one for everyone. */
const dayAt = (at: number) => `${isoDate(new Date(at))}T00:00:00`

export class DemoServer {
  private parts: Record<PartId, boolean> = { web: true, core: true, redis: true, postgres: true, kafka: true, audit: true }
  private projects: Project[] = []
  private tasks: Task[] = []
  private members: Member[] = []
  private invitations: Invitation[] = []
  private plans = new Map<number, string>()
  private budgets = new Map<number, { amount: number; updatedAt: string } | null>()
  private entries: HistoryEntry[] = []
  private log: LogLine[] = []
  private cache = new Set<number>()
  private saved = 0
  private refused = 0
  private ids: Record<string, number> = {}
  private lines = 0
  private entryIds = 0
  private failures = 0
  private retryAt = 0
  private busy = false
  private listeners = new Set<() => void>()
  private view: Snapshot
  private timer: ReturnType<typeof setInterval> | undefined
  private readonly step: number

  constructor({ step = 420 }: { step?: number } = {}) {
    this.step = step
    this.seed()
    this.view = this.take()
  }

  /* ---- what the page around the app uses ---- */

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  snapshot = () => this.view

  setPart(part: PartId, on: boolean) {
    if (this.parts[part] === on) return
    this.parts = { ...this.parts, [part]: on }
    if (on) {
      this.failures = 0
      this.retryAt = 0
      if (part === 'redis') this.cache.clear()
    }
    this.say(part, on ? 'INFO' : 'WARN', on ? 'Started' : 'Stopped')
  }

  startOver() {
    this.parts = { web: true, core: true, redis: true, postgres: true, kafka: true, audit: true }
    this.log = []
    this.saved = this.refused = 0
    this.failures = this.retryAt = 0
    this.cache.clear()
    this.seed()
    this.changed()
  }

  /** Starts sending waiting entries on. */
  start() {
    this.stop()
    this.timer = setInterval(() => void this.move(), Math.min(TICK_MS, this.step * 2))
  }

  stop() {
    clearInterval(this.timer)
  }

  person(id: number): Person {
    return PEOPLE.find((p) => p.id === id) ?? PEOPLE[0]
  }

  /* ---- what the app calls ---- */

  async handle(method: string, url: string, body: unknown, personId: number): Promise<Response> {
    const { pathname, searchParams } = new URL(url, 'http://demo')
    await wait(this.step * (method === 'GET' ? 0.25 : 0.5))
    const reply = await this.route(method, pathname, searchParams, (body ?? {}) as Record<string, string>, personId)
    if (method !== 'GET' && reply.status >= 500) {
      this.refused++
      this.changed()
    }
    const empty = reply.status === 204
    const type = reply.type ?? 'application/json'
    const text = empty ? null : type === 'application/json' ? JSON.stringify(reply.body) : String(reply.body)
    return new Response(text, { status: reply.status, headers: empty ? {} : { 'Content-Type': type } })
  }

  private async route(method: string, path: string, query: URLSearchParams, body: Record<string, string>, personId: number): Promise<Reply> {
    if (!this.parts.core) {
      // What Nginx answers when nothing is listening behind it.
      return { status: 502, type: 'text/html', body: '<html><head><title>502 Bad Gateway</title></head></html>' }
    }
    if (path === '/api/health') return { status: 200, type: 'text/plain', body: 'CloudPilot backend is running' }
    if (!this.parts.postgres) {
      await wait(this.step * 1.5)
      this.say('core', 'ERROR', `${method} ${path} failed: the database did not answer`)
      return { status: 500, body: { timestamp: new Date().toISOString(), status: 500, error: 'Internal Server Error', path } }
    }
    try {
      return this.answer(method, path, query, body, personId)
    } catch (error) {
      if (!(error instanceof Refusal)) throw error
      return { status: error.status, body: { timestamp: localTime(), status: error.status, error: error.code, message: error.message, path } }
    }
  }

  private answer(method: string, path: string, query: URLSearchParams, body: Record<string, string>, personId: number): Reply {
    const me = this.person(personId)
    const tenantId = me.tenantId
    const role = this.members.find((m) => m.personId === me.id && m.active)?.role ?? me.role
    const need = (permission: string) => {
      if (!PERMISSIONS[role].includes(permission)) throw new Refusal(403, 'ACCESS_DENIED', 'You do not have permission to perform this action')
    }
    const ok = (value: unknown, status = 200): Reply => ({ status, body: value })
    const required = (name: string) => {
      const value = String(body[name] ?? '').trim()
      if (!value) throw new Refusal(400, 'VALIDATION_ERROR', `${name}: must not be blank`)
      return value
    }
    const request = `${method} ${path.replace(/\/\d+/g, '/#')}`
    const first = Number(path.match(/\d+/)?.[0] ?? 0)

    switch (request) {
      case 'GET /api/auth/me':
        return ok({ id: me.id, email: me.email, firstName: me.firstName, lastName: me.lastName, status: 'ACTIVE', tenantId, tenantName: this.tenant(tenantId).name })
      case 'GET /api/auth/context':
        return ok({ userId: me.id, email: me.email, tenantId, role, permissions: PERMISSIONS[role] })
      case 'GET /api/auth/companies':
        return ok([{ id: tenantId, name: this.tenant(tenantId).name, role }])
      case 'GET /api/tenants/current': {
        const { id, name, slug } = this.tenant(tenantId)
        return ok({ id, name, slug, status: 'ACTIVE' })
      }

      case 'GET /api/projects':
        need('PROJECT_READ')
        return ok(this.projects.filter((p) => p.tenantId === tenantId).map((p) => this.showProject(p)))
      case 'POST /api/projects': {
        need('PROJECT_CREATE')
        const name = required('name')
        const plan = this.plan(tenantId)
        if (this.projects.filter((p) => p.tenantId === tenantId).length >= plan.maxProjects) {
          throw new Refusal(409, 'PLAN_LIMIT_EXCEEDED', `${plan.displayName} plan allows a maximum of ${plan.maxProjects} projects. Upgrade your plan to create more projects.`)
        }
        const project: Project = { id: this.next('project'), tenantId, name, description: body.description ?? '', status: 'ACTIVE', createdBy: me.id, createdAt: localTime(), updatedAt: localTime() }
        this.projects.push(project)
        this.record(me, 'PROJECT_CREATED', 'PROJECT', project.id, name, `Project "${name}" was created`)
        return ok(this.showProject(project), 201)
      }
      case 'GET /api/projects/#':
        need('PROJECT_READ')
        return ok(this.showProject(this.project(first, tenantId)))
      case 'PUT /api/projects/#': {
        need('PROJECT_UPDATE')
        const project = this.project(first, tenantId)
        Object.assign(project, { name: required('name'), description: body.description ?? '', status: required('status').toUpperCase(), updatedAt: localTime() })
        this.savedOnly()
        return ok(this.showProject(project))
      }
      case 'DELETE /api/projects/#': {
        need('PROJECT_DELETE')
        const project = this.project(first, tenantId)
        if (query.get('withTasks') === 'true') this.tasks = this.tasks.filter((t) => t.projectId !== project.id)
        else if (this.tasks.some((t) => t.projectId === project.id)) throw new Refusal(409, 'PROJECT_HAS_TASKS', 'Project cannot be deleted while it still contains tasks')
        this.projects = this.projects.filter((p) => p !== project)
        this.record(me, 'PROJECT_DELETED', 'PROJECT', project.id, project.name, `Project "${project.name}" was deleted`)
        return { status: 204 }
      }

      case 'GET /api/tasks':
        need('TASK_READ')
        return ok(this.tasks.filter((t) => t.tenantId === tenantId).map((t) => this.showTask(t)))
      case 'GET /api/projects/#/tasks':
        need('TASK_READ')
        this.project(first, tenantId)
        return ok(this.tasks.filter((t) => t.projectId === first).map((t) => this.showTask(t)))
      case 'POST /api/projects/#/tasks': {
        need('TASK_CREATE')
        const project = this.project(first, tenantId)
        const task: Task = { id: this.next('task'), tenantId, projectId: project.id, title: required('title'), description: body.description ?? '', status: 'TODO', priority: (body.priority || 'MEDIUM').toUpperCase(), assignedTo: this.assignee(body.assignedTo, tenantId), createdBy: me.id, dueDate: body.dueDate || null, createdAt: localTime(), updatedAt: localTime() }
        this.tasks.push(task)
        this.savedOnly()
        return ok(this.showTask(task), 201)
      }
      case 'GET /api/tasks/#':
        need('TASK_READ')
        return ok(this.showTask(this.task(first, tenantId)))
      case 'PUT /api/tasks/#': {
        need('TASK_UPDATE')
        const task = this.task(first, tenantId)
        const assignedTo = Number(body.assignedTo) || null
        if (assignedTo !== task.assignedTo) task.assignedTo = this.assignee(body.assignedTo, tenantId)
        Object.assign(task, { title: required('title'), description: body.description ?? '', status: required('status').toUpperCase(), priority: (body.priority || task.priority).toUpperCase(), dueDate: body.dueDate || null, updatedAt: localTime() })
        this.savedOnly()
        return ok(this.showTask(task))
      }
      case 'DELETE /api/tasks/#': {
        need('TASK_DELETE')
        const task = this.task(first, tenantId)
        this.tasks = this.tasks.filter((t) => t !== task)
        this.savedOnly()
        return { status: 204 }
      }

      case 'GET /api/tenants/current/members':
        need('USER_READ')
        return ok(this.membersOf(tenantId).map((m) => this.showMember(m)))
      case 'GET /api/tenants/current/roles':
        need('ROLE_READ')
        return ok(ROLES)
      case 'PUT /api/tenants/current/members/#/role': {
        need('ROLE_ASSIGN')
        if (this.plan(tenantId).name === 'FREE') throw new Refusal(403, 'FEATURE_NOT_AVAILABLE', 'ADVANCED_RBAC is not available on your current subscription plan.')
        const member = this.member(first, tenantId)
        const wanted = required('role').toUpperCase() as Role
        if (wanted === 'OWNER' && role !== 'OWNER') throw new Refusal(403, 'ACCESS_DENIED', 'Only an OWNER can assign the OWNER role')
        if (member.role === 'OWNER' && wanted !== 'OWNER' && this.owners(tenantId) <= 1) throw new Refusal(409, 'CONFLICT', 'The organization must have at least one OWNER')
        member.role = wanted
        this.savedOnly()
        return ok(this.showMember(member))
      }
      case 'DELETE /api/tenants/current/members/#': {
        need('USER_REMOVE')
        const member = this.member(first, tenantId)
        const person = this.person(member.personId)
        if (person.id === me.id) throw new Refusal(403, 'ACCESS_DENIED', 'You cannot remove your own membership')
        if (member.role === 'OWNER' && role !== 'OWNER') throw new Refusal(403, 'ACCESS_DENIED', 'Only an OWNER can remove another OWNER')
        member.active = false
        for (const task of this.tasks) if (task.tenantId === tenantId && task.assignedTo === person.id && task.status !== 'DONE') task.assignedTo = null
        this.record(me, 'MEMBER_REMOVED', 'MEMBERSHIP', member.membershipId, person.email, `Member "${person.email}" was removed from the tenant`)
        return { status: 204 }
      }

      case 'GET /api/tenants/current/invitations':
        need('USER_READ')
        return ok(this.pending(tenantId).map((i) => this.showInvitation(i)))
      case 'POST /api/tenants/current/invitations': {
        need('USER_INVITE')
        const email = required('email').toLowerCase()
        const wanted = required('role').toUpperCase() as Role
        if (wanted === 'OWNER' && role !== 'OWNER') throw new Refusal(403, 'ACCESS_DENIED', 'Only an OWNER can invite another OWNER')
        if (this.pending(tenantId).some((i) => i.email === email)) throw new Refusal(409, 'INVITATION_CONFLICT', 'A pending invitation already exists for this email')
        if (this.membersOf(tenantId).some((m) => this.person(m.personId).email === email)) throw new Refusal(409, 'INVITATION_CONFLICT', 'This user is already a member of the organization')
        const plan = this.plan(tenantId)
        if (this.membersOf(tenantId).length + this.pending(tenantId).length >= plan.maxMembers) {
          throw new Refusal(409, 'PLAN_LIMIT_EXCEEDED', `${plan.displayName} plan allows a maximum of ${plan.maxMembers} members. Upgrade your plan to add more members.`)
        }
        const invitation: Invitation = { id: this.next('invitation'), tenantId, email, role: wanted, status: 'PENDING', invitedBy: me.id, token: crypto.randomUUID(), expiresAt: localTime(Date.now() + 7 * DAY), createdAt: localTime() }
        this.invitations.push(invitation)
        this.record(me, 'INVITATION_CREATED', 'INVITATION', invitation.id, email, `Invitation was created for "${email}" with role ${wanted}`)
        return ok({ invitation: this.showInvitation(invitation), invitationUrl: `http://localhost:5173/invite/${invitation.token}` }, 201)
      }
      case 'DELETE /api/tenants/current/invitations/#': {
        need('USER_INVITE')
        const invitation = this.pending(tenantId).find((i) => i.id === first)
        if (!invitation) throw new Refusal(409, 'INVITATION_CONFLICT', 'Pending invitation not found')
        invitation.status = 'REVOKED'
        this.savedOnly()
        return { status: 204 }
      }

      case 'GET /api/tenants/current/subscription':
        return ok(this.usage(tenantId))
      case 'GET /api/tenants/current/subscription/plans':
        need('BILLING_READ')
        return ok(PLANS)
      case 'PUT /api/tenants/current/subscription/plan': {
        need('BILLING_UPDATE')
        const wanted = required('plan').toUpperCase()
        const before = this.plan(tenantId).name
        if (!PLANS.some((p) => p.name === wanted)) throw new Refusal(400, 'BAD_REQUEST', `Active subscription plan not found: ${wanted}`)
        if (wanted !== before) {
          this.plans.set(tenantId, wanted)
          this.record(me, 'SUBSCRIPTION_CHANGED', 'TENANT', tenantId, `${before} to ${wanted}`, `Subscription changed from ${before} to ${wanted}`)
        }
        return ok(this.usage(tenantId))
      }

      case 'GET /api/audit/events': {
        need('USER_READ')
        if (!this.parts.audit) throw new Refusal(503, 'AUDIT_SERVICE_UNAVAILABLE', 'Audit Service is currently unavailable')
        const size = Number(query.get('size') ?? 10)
        const page = Number(query.get('page') ?? 0)
        const all = this.entries.filter((e) => e.tenantId === tenantId && e.stage === 'recorded').sort((a, b) => b.id - a.id)
        const totalPages = Math.ceil(all.length / size)
        const events = all.slice(page * size, page * size + size).map((e) => ({
          id: e.id, eventId: e.eventId, tenantId: e.tenantId, actorUserId: e.actorUserId, eventType: e.type, resourceType: e.resourceType,
          resourceId: e.resourceId, description: e.description, eventData: '{}', occurredAt: e.occurredAt, receivedAt: e.receivedAt,
        }))
        return ok({ events, page, size, totalElements: all.length, totalPages, first: page === 0, last: page >= totalPages - 1 })
      }

      case 'PUT /api/costs/budget': {
        need('BILLING_UPDATE')
        const amount = Number(body.monthlyBudget)
        if (!(amount > 0)) throw new Refusal(400, 'VALIDATION_ERROR', 'monthlyBudget: must be greater than 0')
        this.budgets.set(tenantId, { amount: Math.round(amount * 100) / 100, updatedAt: new Date().toISOString() })
        this.savedOnly()
        return ok(costs(tenantId, this.budgets.get(tenantId) ?? null).budget)
      }
      default: {
        const cost = path.match(/^\/api\/costs\/(summary|daily|services|insights|anomaly|budget)$/)
        if (method === 'GET' && cost) {
          need('BILLING_READ')
          return ok(costs(tenantId, this.budgets.get(tenantId) ?? null)[cost[1] as 'summary'])
        }
        return { status: 404, body: { status: 404, error: 'Not Found', path } }
      }
    }
  }

  /* ---- saving, and sending history entries on ---- */

  /** The change and its history entry are saved together, like CloudPilotEventProducer does. */
  private record(me: Person, type: string, resourceType: string, resourceId: number, label: string, description: string) {
    this.saved++
    const id = ++this.entryIds
    this.entries = [...this.entries, {
      id, eventId: crypto.randomUUID(), tenantId: me.tenantId, actorUserId: me.id, type, resourceType,
      resourceId: String(resourceId), label, description, occurredAt: new Date().toISOString(), receivedAt: null,
      stage: 'postgres', delayed: !this.parts.kafka || !this.parts.audit,
    }]
    this.say('postgres', 'INFO', `Saved "${label}" and its history entry together`)
    this.forgetUsage(me.tenantId)
  }

  private savedOnly() {
    this.saved++
    this.changed()
  }

  /** OutboxPublisher and AuditKafkaConsumer: oldest first, one after another, and never past a failure. */
  private async move() {
    if (this.busy) return
    this.busy = true
    try {
      const { core, postgres, kafka, audit } = this.parts
      const waiting = this.entries.filter((e) => e.stage === 'postgres')
      if (waiting.length && core && postgres && Date.now() >= this.retryAt) {
        if (!kafka) {
          const seconds = Math.min(LONGEST_WAIT_S, 2 ** Math.min(this.failures++, 6))
          this.retryAt = Date.now() + seconds * 1000
          this.hold('postgres')
          this.say('core', 'WARN', `Kafka did not accept the event. ${waiting.length} ${waiting.length === 1 ? 'stays' : 'stay'} in the outbox. Next try in ${seconds}s`)
        } else {
          for (const entry of waiting) {
            if (!this.parts.kafka || !this.parts.core || !this.parts.postgres) break
            this.failures = 0
            this.place(entry.id, 'kafka')
            this.say('core', 'INFO', `Sent "${entry.label}" to Kafka`)
            await wait(this.step)
          }
        }
      } else if (waiting.length) this.hold('postgres')

      const queued = this.entries.filter((e) => e.stage === 'kafka')
      if (queued.length && kafka && audit) {
        for (const entry of queued) {
          if (!this.parts.kafka || !this.parts.audit) break
          this.place(entry.id, 'recorded')
          this.say('audit', 'INFO', `${entry.type} audit persisted: "${entry.label}"`)
          await wait(this.step)
        }
      } else if (queued.length) this.hold('kafka')
    } finally {
      this.busy = false
    }
  }

  private place(id: number, stage: Stage) {
    this.entries = this.entries.map((e) => (e.id === id ? { ...e, stage, receivedAt: stage === 'recorded' ? new Date().toISOString() : null } : e))
    this.changed()
  }

  private hold(stage: Stage) {
    if (!this.entries.some((e) => e.stage === stage && !e.delayed)) return
    this.entries = this.entries.map((e) => (e.stage === stage ? { ...e, delayed: true } : e))
    this.changed()
  }

  /* ---- plan usage: Redis first, PostgreSQL when Redis is off ---- */

  private usage(tenantId: number) {
    if (!this.parts.redis) this.say('core', 'WARN', 'Redis unavailable while reading subscription usage. Falling back to PostgreSQL')
    else if (!this.cache.has(tenantId)) this.cache.add(tenantId)
    const plan = this.plan(tenantId)
    const currentProjects = this.projects.filter((p) => p.tenantId === tenantId).length
    const activeMembers = this.membersOf(tenantId).length
    const pendingInvitations = this.pending(tenantId).length
    return {
      planName: plan.name, displayName: plan.displayName, currentProjects, maxProjects: plan.maxProjects, activeMembers, pendingInvitations,
      reservedMemberSlots: activeMembers + pendingInvitations, maxMembers: plan.maxMembers, projectLimitReached: currentProjects >= plan.maxProjects,
      memberLimitReached: activeMembers + pendingInvitations >= plan.maxMembers, features: plan.name === 'FREE' ? [] : ['ADVANCED_RBAC'],
    }
  }

  private forgetUsage(tenantId: number) {
    if (this.parts.redis) this.cache.delete(tenantId)
    else this.say('core', 'WARN', 'Redis unavailable while evicting subscription cache. Continuing without it')
  }

  /* ---- lookups: always inside one organization ---- */

  private tenant(id: number) { return TENANTS.find((t) => t.id === id) ?? TENANTS[0] }
  private plan(tenantId: number) { return PLANS.find((p) => p.name === this.plans.get(tenantId)) ?? PLANS[0] }
  private membersOf(tenantId: number) { return this.members.filter((m) => m.active && this.person(m.personId).tenantId === tenantId) }
  private owners(tenantId: number) { return this.membersOf(tenantId).filter((m) => m.role === 'OWNER').length }
  private pending(tenantId: number) { return this.invitations.filter((i) => i.tenantId === tenantId && i.status === 'PENDING') }

  private project(id: number, tenantId: number) {
    const project = this.projects.find((p) => p.id === id && p.tenantId === tenantId)
    if (!project) throw new Refusal(404, 'RESOURCE_NOT_FOUND', `Project not found with id: ${id}`)
    return project
  }

  private task(id: number, tenantId: number) {
    const task = this.tasks.find((t) => t.id === id && t.tenantId === tenantId)
    if (!task) throw new Refusal(404, 'RESOURCE_NOT_FOUND', `Task not found with id: ${id}`)
    return task
  }

  private assignee(id: unknown, tenantId: number) {
    if (!id) return null
    if (!this.membersOf(tenantId).some((m) => m.personId === Number(id))) throw new Refusal(400, 'BAD_REQUEST', 'A task can only go to someone in your team')
    return Number(id)
  }

  private member(id: number, tenantId: number) {
    const member = this.membersOf(tenantId).find((m) => m.membershipId === id)
    if (!member) throw new Refusal(404, 'NOT_FOUND', 'Active membership not found')
    return member
  }

  /** One project of another company, for the page's "try to read it" example. */
  foreignProject(personId: number) {
    const project = this.projects.find((p) => p.tenantId !== this.person(personId).tenantId)
    return project ? { id: project.id, owner: this.tenant(project.tenantId).name } : null
  }

  /* ---- replies, in the shape the Java records have ---- */

  private showProject({ tenantId: _tenant, ...p }: Project) {
    void _tenant
    return { ...p, createdByEmail: this.person(p.createdBy).email }
  }

  private showTask({ tenantId: _tenant, ...t }: Task) {
    void _tenant
    return { ...t, assignedToName: t.assignedTo === null ? null : this.fullName(t.assignedTo), createdByName: this.fullName(t.createdBy), createdByEmail: this.person(t.createdBy).email }
  }

  private fullName(id: number) {
    const { firstName, lastName } = this.person(id)
    return `${firstName} ${lastName}`
  }

  private showMember(m: Member) {
    const { id, email, firstName, lastName } = this.person(m.personId)
    return { membershipId: m.membershipId, userId: id, email, firstName, lastName, role: m.role, status: 'ACTIVE', joinedAt: m.joinedAt }
  }

  private showInvitation({ id, email, role, status, invitedBy, expiresAt, createdAt }: Invitation) {
    return { id, email, role, status, invitedBy: this.person(invitedBy).email, expiresAt, createdAt }
  }

  /* ---- start state ---- */

  /** Every table counts its own rows. */
  private next(table: string) {
    return (this.ids[table] = (this.ids[table] ?? 0) + 1)
  }

  private seed() {
    this.ids = {}
    this.projects = PROJECTS.map((p) => {
      const at = localTime(Date.now() - p.daysAgo * DAY)
      return { id: this.next('project'), tenantId: p.tenantId, name: p.name, description: p.description, status: p.status ?? 'ACTIVE', createdBy: p.by, createdAt: at, updatedAt: at }
    })
    this.tasks = TASKS.map(([index, title, status, priority, dueIn, by, to]) => {
      const project = this.projects[index]
      return { id: this.next('task'), tenantId: project.tenantId, projectId: project.id, title, description: '', status, priority, assignedTo: to, createdBy: by, dueDate: dueIn === null ? null : dayAt(Date.now() + dueIn * DAY), createdAt: project.createdAt, updatedAt: project.createdAt }
    })
    this.members = PEOPLE.map((p) => ({ membershipId: this.next('member'), personId: p.id, role: p.role, active: true, joinedAt: localTime(Date.now() - (EARLIER.find(([who, type]) => who === p.id && type === 'INVITATION_ACCEPTED')?.[4] ?? 40 * 24) * HOUR) }))
    this.invitations = [{
      id: this.next('invitation'), tenantId: 1, email: 'lena@tidewater.example', role: 'MEMBER', status: 'PENDING', invitedBy: 3, token: crypto.randomUUID(),
      expiresAt: localTime(Date.now() + 6 * DAY), createdAt: localTime(Date.now() - 2 * HOUR),
    }]
    this.plans = new Map(TENANTS.map((t) => [t.id, t.plan]))
    this.budgets = new Map(TENANTS.map((t) => [t.id, t.budget ? { amount: t.budget, updatedAt: new Date(Date.now() - 6 * DAY).toISOString() } : null]))
    const past = [
      ...PROJECTS.map((p, i) => ({ by: p.by, type: 'PROJECT_CREATED', resourceType: 'PROJECT', resourceId: this.projects[i].id, label: p.name, description: `Project "${p.name}" was created`, hoursAgo: p.daysAgo * 24 })),
      ...EARLIER.map(([by, type, label, description, hoursAgo]) => ({ by, type, resourceType: type.split('_')[0], resourceId: 1, label, description, hoursAgo })),
    ].sort((a, b) => b.hoursAgo - a.hoursAgo)
    this.entries = past.map(({ by, type, resourceType, resourceId, label, description, hoursAgo }) => {
      const at = new Date(Date.now() - hoursAgo * HOUR).toISOString()
      return {
        id: ++this.entryIds, eventId: crypto.randomUUID(), tenantId: this.person(by).tenantId, actorUserId: by, type, resourceType,
        resourceId: String(resourceId), label, description, occurredAt: at, receivedAt: at, stage: 'recorded' as Stage, delayed: false,
      }
    })
  }

  private say(part: PartId, level: LogLine['level'], text: string) {
    this.log = [...this.log.slice(-39), { id: ++this.lines, part, level, text }]
    this.changed()
  }

  private take(): Snapshot {
    return { parts: this.parts, entries: this.entries, log: this.log, saved: this.saved, refused: this.refused }
  }

  private changed() {
    this.view = this.take()
    this.listeners.forEach((listener) => listener())
  }
}
