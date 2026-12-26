import type { AuditEventPage } from '../types/audit'
import { api, ApiError } from './client'

export async function getAuditEvents(token: string, page = 0, size = 10): Promise<AuditEventPage> {
  try {
    return await api<AuditEventPage>(token, `/audit/events?page=${page}&size=${size}`, { failed: 'The history could not be loaded.' })
  } catch (problem) {
    // Entries are saved with the change itself and sent on later, so an outage here loses nothing.
    if (problem instanceof ApiError && problem.status === 503) throw new Error('The history service isn’t answering right now. Nothing is lost: entries wait and arrive later.')
    throw problem
  }
}
