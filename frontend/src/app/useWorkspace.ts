import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, ApiError, messageOf } from '../api/client'
import type { Access, Company, Loaded, Member, OwnCompany, Project, Task, TaskFields, Usage } from '../types/workspace'

const RETRY_MS = 3_000
/** How often to look for what teammates changed, while the page is in front. */
const LOOK_AGAIN_MS = 60_000

async function load(token: string): Promise<Loaded> {
  const [access, company, companies, usage, projects, tasks] = await Promise.all([
    api<Access>(token, '/auth/context'),
    api<Company>(token, '/tenants/current'),
    api<OwnCompany[]>(token, '/auth/companies'),
    api<Usage>(token, '/tenants/current/subscription'),
    api<Project[]>(token, '/projects'),
    api<Task[]>(token, '/tasks'),
  ])
  const members = access.permissions.includes('USER_READ') ? await api<Member[]>(token, '/tenants/current/members') : []
  return { access, company, companies, usage, members, tasks, projects: projects.sort((a, b) => b.id - a.id) }
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const fieldsOf = ({ title, description, status, priority, dueDate, assignedTo }: Task): TaskFields => ({ title, description, status, priority, dueDate, assignedTo })

/** The company's data, and the few changes that should feel instant. */
export function useWorkspace(token: string, say: (text: string) => void) {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [offline, setOffline] = useState(false)
  const newest = useRef(0)
  const saving = useRef(0)
  const saves = useRef(0)
  const loadedAt = useRef(0)

  /** Keeps what is on the screen when the server can't be reached, and never overwrites a newer change with an older answer. */
  const refresh = useCallback(async () => {
    const turn = ++newest.current
    while (turn === newest.current) {
      const before = saves.current
      try {
        const next = await load(token)
        if (turn !== newest.current) return
        if (saving.current > 0 || before !== saves.current) { await wait(150); continue }
        loadedAt.current = Date.now()
        setLoaded(next)
        setOffline(false)
      } catch (problem) {
        // An expired sign-in has its own window.
        if (turn === newest.current && !(problem instanceof ApiError && problem.status === 401)) setOffline(true)
      }
      return
    }
  }, [token])

  useEffect(() => { void refresh() }, [refresh])

  useEffect(() => {
    if (!offline) return
    const timer = setInterval(() => void refresh(), RETRY_MS)
    return () => clearInterval(timer)
  }, [offline, refresh])

  useEffect(() => {
    const look = () => { if (!document.hidden && Date.now() - loadedAt.current > LOOK_AGAIN_MS) void refresh() }
    const timer = setInterval(look, LOOK_AGAIN_MS / 4)
    document.addEventListener('visibilitychange', look)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', look) }
  }, [refresh])

  const setTasks = useCallback((change: (tasks: Task[]) => Task[]) => setLoaded((now) => now && { ...now, tasks: change(now.tasks) }), [])

  const write = useCallback(async <T,>(send: () => Promise<T>) => {
    saving.current++
    saves.current++
    try {
      return await send()
    } finally {
      saving.current--
      saves.current++
    }
  }, [])

  const actions = useMemo(() => {
    const saveTask = async (task: Task, changes: Partial<TaskFields>) => {
      const saved = await write(() => api<Task>(token, `/tasks/${task.id}`, { method: 'PUT', body: { ...fieldsOf(task), ...changes }, failed: 'The task was not saved. Please try again in a moment.' }))
      setTasks((tasks) => tasks.map((t) => (t.id === task.id ? saved : t)))
    }
    return {
      saveTask,
      async changeTask(task: Task, changes: Partial<TaskFields>, said?: string) {
        setTasks((tasks) => tasks.map((t) => (t.id === task.id ? { ...t, ...changes } : t)))
        try {
          await saveTask(task, changes)
          if (said) say(said)
        } catch (problem) {
          setTasks((tasks) => tasks.map((t) => (t.id === task.id ? task : t)))
          say(messageOf(problem))
          // Someone else may have deleted it.
          if (problem instanceof ApiError && problem.status === 404) void refresh()
        }
      },
      async addTask(projectId: number, { status = 'TODO', ...fields }: Partial<TaskFields> & { title: string }) {
        return write(async () => {
          let task = await api<Task>(token, `/projects/${projectId}/tasks`, { method: 'POST', body: fields, failed: 'The task was not added. Please try again in a moment.' })
          // A new task always starts in To do.
          if (status !== 'TODO') task = await api<Task>(token, `/tasks/${task.id}`, { method: 'PUT', body: { ...fieldsOf(task), status } })
          setTasks((tasks) => [...tasks, task])
          return task
        })
      },
      async removeTask(task: Task) {
        await write(() => api(token, `/tasks/${task.id}`, { method: 'DELETE', failed: 'The task was not deleted. Please try again in a moment.' }))
        setTasks((tasks) => tasks.filter((t) => t.id !== task.id))
      },
    }
  }, [token, say, refresh, setTasks, write])

  return { loaded, offline, refresh, ...actions }
}
