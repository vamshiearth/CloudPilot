import { useState } from 'react'
import type { ComponentType } from 'react'
import { FolderMinus, FolderPlus, History, Layers, MailPlus, UserCheck, UserMinus } from 'lucide-react'
import type { AuditEvent } from '../types/audit'
import type { Member, Workspace } from '../types/workspace'
import { ago, clock, dayName, moment, roleName } from './format'
import { Avatar, Empty, Loading, Notice, PageHead, Segments } from './ui'
import { useEvents } from './useEvents'

const PER_PAGE = 50

type Kind = 'all' | 'projects' | 'people' | 'plan'
const KIND: Record<Exclude<Kind, 'all'>, string[]> = {
  projects: ['PROJECT_CREATED', 'PROJECT_DELETED'],
  people: ['INVITATION_CREATED', 'INVITATION_ACCEPTED', 'MEMBER_REMOVED'],
  plan: ['SUBSCRIPTION_CHANGED'],
}

export default function ActivityPage({ workspace }: { workspace: Workspace }) {
  const { members } = workspace
  const { events, total, error, loadOlder } = useEvents(workspace, PER_PAGE)
  const [kind, setKind] = useState<Kind>('all')
  const [loading, setLoading] = useState(false)

  const shown = (events ?? []).filter((event) => kind === 'all' || KIND[kind].includes(event.eventType))
  const days = shown.reduce<{ day: string; events: AuditEvent[] }[]>((groups, event) => {
    const day = dayName(moment(event.occurredAt))
    if (groups.at(-1)?.day === day) groups.at(-1)!.events.push(event)
    else groups.push({ day, events: [event] })
    return groups
  }, [])

  return (
    <>
      <PageHead title="Activity" note="Who added or deleted a project, joined, left or changed the plan. New entries appear by themselves." />
      {error && <Notice tone={events ? 'warm' : 'bad'}>{error}</Notice>}
      <div className="toolbar"><Segments label="Show" value={kind} onChange={setKind} options={[{ value: 'all', label: 'Everything' }, { value: 'projects', label: 'Projects' }, { value: 'people', label: 'People' }, { value: 'plan', label: 'Plan' }]} /></div>
      <div className={shown.length ? 'panel timeline' : undefined} aria-live="polite">
        {!events ? !error && <Loading rows={5} />
          : shown.length === 0 ? <Empty icon={<History size={24} />} title={kind === 'all' ? 'Nothing yet' : 'Nothing of this kind yet'}>{kind === 'all' && 'The first project or invite will show up here.'}</Empty>
            : days.map(({ day, events: ofDay }) => (
              <section key={day}>
                <h2>{day}</h2>
                <ul>{ofDay.map((event) => <EventRow key={event.eventId} event={event} members={members} />)}</ul>
              </section>
            ))}
      </div>
      {events && events.length < total && <button type="button" className="button quiet" disabled={loading} onClick={() => { setLoading(true); void loadOlder().finally(() => setLoading(false)) }}>{loading ? 'Loading…' : 'Show older'}</button>}
    </>
  )
}

const ICON: Record<string, ComponentType<{ size?: number }>> = {
  PROJECT_CREATED: FolderPlus, PROJECT_DELETED: FolderMinus, INVITATION_CREATED: MailPlus, INVITATION_ACCEPTED: UserCheck, MEMBER_REMOVED: UserMinus, SUBSCRIPTION_CHANGED: Layers,
}

/** The server writes a full sentence. The parts in it make a shorter one that starts with the person. */
function inWords({ eventType, description }: AuditEvent): [string, string] {
  const quoted = description.match(/"(.+)"/)?.[1] ?? ''
  const plan = description.match(/ to (\w+)$/)?.[1]?.toLowerCase() ?? ''
  switch (eventType) {
    case 'PROJECT_CREATED': return ['created the project', quoted]
    case 'PROJECT_DELETED': return ['deleted the project', quoted]
    case 'INVITATION_CREATED': return ['invited', quoted]
    case 'INVITATION_ACCEPTED': return ['joined the team', '']
    case 'MEMBER_REMOVED': return ['removed', quoted]
    case 'SUBSCRIPTION_CHANGED': return plan ? ['changed the plan to', plan[0].toUpperCase() + plan.slice(1)] : ['changed the plan', '']
    default: return [description, '']
  }
}

export function EventRow({ event, members, short = false }: { event: AuditEvent; members: Member[]; short?: boolean }) {
  const member = members.find((m) => m.userId === event.actorUserId)
  // Someone who joined and left again is named by the entry itself.
  const email = event.eventType === 'INVITATION_ACCEPTED' ? event.description.match(/"(.+)"/)?.[1] : undefined
  const name = member ? `${member.firstName} ${member.lastName}` : email ?? 'Someone who left'
  const [did, what] = inWords(event)
  const Icon = ICON[event.eventType] ?? History
  const at = moment(event.occurredAt)
  return (
    <li className="event" data-type={event.eventType}>
      <span className="event-face"><Avatar name={name} size={short ? 32 : 38} /><i aria-hidden="true"><Icon size={short ? 11 : 12} /></i></span>
      <span><b title={member && roleName(member.role)}>{member?.firstName ?? name}</b> {did} {what && <b>{what}</b>}</span>
      <time dateTime={event.occurredAt} title={at.toLocaleString('en-US')}>{short ? ago(at) : clock(at)}</time>
    </li>
  )
}
