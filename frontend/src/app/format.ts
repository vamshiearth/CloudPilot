import type { Task } from '../types/workspace'

export const ROLE: Record<string, string> = { OWNER: 'Owner', ADMIN: 'Admin', MEMBER: 'Member' }
export const roleName = (role: string) => ROLE[role] ?? role
/** "an owner", "a member" */
export const aRole = (role: string) => `${role === 'MEMBER' ? 'a' : 'an'} ${roleName(role).toLowerCase()}`

export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export const money = (value: number, digits = 2) =>
  value.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: digits, maximumFractionDigits: digits })

/* ---- moments: the server writes them in UTC, without saying so ---- */

export const moment = (value: string) => new Date(/(Z|[+-]\d\d:?\d\d)$/.test(value) ? value : `${value}Z`)

export const clock = (date: Date) => date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

/* ---- days: a due date is the same day for everyone, wherever they are ---- */

export const dayOf = (value: string) => new Date(`${value.slice(0, 10)}T00:00:00`)

/** "2026-12-25", for this person's own calendar */
export const isoDay = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

export const today = () => new Date(new Date().setHours(0, 0, 0, 0))
export const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
/** Whole days from today. Negative is in the past. */
export const daysFromNow = (date: Date) => Math.round((new Date(date).setHours(0, 0, 0, 0) - today().getTime()) / 86_400_000)

/** The year only shows when the date could be mistaken for another one. */
export const shortDate = (date: Date) =>
  date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: Math.abs(daysFromNow(date)) > 180 ? 'numeric' : undefined })

export const dayName = (date: Date) => {
  const days = daysFromNow(date)
  if (days === 0) return 'Today'
  if (days === -1) return 'Yesterday'
  return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
}

export const ago = (date: Date) => {
  const minutes = Math.floor((Date.now() - date.getTime()) / 60_000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} min ago`
  if (daysFromNow(date) === 0) return clock(date)
  return daysFromNow(date) === -1 ? 'Yesterday' : shortDate(date)
}

/* ---- tasks ---- */

export const isLate = (task: Task) => task.status !== 'DONE' && task.dueDate !== null && daysFromNow(dayOf(task.dueDate)) < 0

/** When a task is due, in as few words as possible. */
export function dueWords(task: Task) {
  if (!task.dueDate) return 'No date'
  const date = dayOf(task.dueDate)
  const days = daysFromNow(date)
  if (task.status !== 'DONE' && days < 0) return days === -1 ? '1 day late' : `${-days} days late`
  if (days === 0) return 'Today'
  if (days === 1) return 'Tomorrow'
  if (days > 1 && days < 7) return date.toLocaleDateString('en-US', { weekday: 'long' })
  return shortDate(date)
}

const WEIGHT: Record<string, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 }

/** What to do first: the earliest date, then the highest priority. */
export const byUrgency = (a: Task, b: Task) =>
  (a.dueDate?.slice(0, 10) ?? '9999').localeCompare(b.dueDate?.slice(0, 10) ?? '9999')
  || (WEIGHT[a.priority] ?? 1) - (WEIGHT[b.priority] ?? 1)
  || a.id - b.id

export const byLatestChange = (a: Task, b: Task) => b.updatedAt.localeCompare(a.updatedAt)
