import { useEffect, useState } from 'react'
import { getAuditEvents } from '../api/auditApi'
import { messageOf } from '../api/client'
import type { AuditEvent } from '../types/audit'
import type { Workspace } from '../types/workspace'

/** Often enough to feel live, seldom enough for a full team to stay within the server's request limit. */
const LOOK_AGAIN_MS = 15_000
const DEMO_MS = 3_000
/** An entry arrives a moment after its change is saved. */
const AFTER_A_CHANGE_MS = [1_500, 4_000]

/** The latest history entries, kept up to date while the page is in front. */
export function useEvents({ token, demo, projects, members, usage }: Workspace, size: number, on = true) {
  const [events, setEvents] = useState<AuditEvent[] | null>(null)
  const [total, setTotal] = useState(0)
  const [error, setError] = useState('')
  const changes = [projects.length, members.length, usage.pendingInvitations, usage.planName].join()

  useEffect(() => {
    if (!on) return
    let gone = false
    async function look() {
      if (document.hidden) return
      try {
        const page = await getAuditEvents(token, 0, size)
        if (gone) return
        setEvents((known) => {
          const fresh = new Set(page.events.map((event) => event.eventId))
          return [...page.events, ...(known ?? []).filter((event) => !fresh.has(event.eventId))]
        })
        setTotal(page.totalElements)
        setError('')
      } catch (problem) {
        if (!gone) setError(messageOf(problem))
      }
    }
    void look()
    const soon = AFTER_A_CHANGE_MS.map((ms) => setTimeout(() => void look(), ms))
    const timer = setInterval(() => void look(), demo ? DEMO_MS : LOOK_AGAIN_MS)
    return () => { gone = true; soon.forEach(clearTimeout); clearInterval(timer) }
  }, [token, size, on, demo, changes])

  /** Adds the entries before the ones already here. New arrivals move the pages, so none is added twice. */
  async function loadOlder() {
    const known = events ?? []
    try {
      const page = await getAuditEvents(token, Math.floor(known.length / size), size)
      const have = new Set(known.map((event) => event.eventId))
      setEvents([...known, ...page.events.filter((event) => !have.has(event.eventId))])
      setTotal(page.totalElements)
    } catch (problem) {
      setError(messageOf(problem))
    }
  }

  return { events, total, error, loadOlder }
}
