import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Check, Link2, Minus, UserPlus, Users } from 'lucide-react'
import { api, messageOf } from '../api/client'
import type { Member, Workspace } from '../types/workspace'
import { aRole, count, moment, roleName, shortDate } from './format'
import { PERMISSION_GROUPS } from './SettingsPage'
import { nameOf } from './tasks'
import { Avatar, Confirm, Empty, Field, Notice, PageHead, Pick, Sheet } from './ui'

type Role = { id: number; name: string; description: string }
type Invitation = { id: number; email: string; role: string; status: string; invitedBy: string; expiresAt: string; createdAt: string }

const CAN_DO: Record<string, string> = {
  OWNER: 'Everything, including plan and budget',
  ADMIN: 'People, projects and tasks',
  MEMBER: 'Tasks, and see projects',
}
const ROLES = ['OWNER', 'ADMIN', 'MEMBER']
/** The same as RbacProvisioningService on the server, which has the last word. */
const NOT_FOR: Record<string, string[]> = {
  OWNER: [],
  ADMIN: ['BILLING_READ', 'BILLING_UPDATE'],
  MEMBER: ['PROJECT_CREATE', 'PROJECT_UPDATE', 'PROJECT_DELETE', 'TASK_DELETE', 'USER_READ', 'USER_INVITE', 'USER_REMOVE', 'ROLE_ASSIGN', 'BILLING_READ', 'BILLING_UPDATE'],
}

/** The API does not know which address this page is served from. */
const linkFrom = (invitationUrl: string) => window.location.origin + new URL(invitationUrl).pathname

async function invite(token: string, email: string, role: string) {
  const { invitationUrl } = await api<{ invitationUrl: string }>(token, '/tenants/current/invitations', { method: 'POST', body: { email, role }, failed: 'The invitation was not created.' })
  return linkFrom(invitationUrl)
}

export default function TeamPage({ workspace, onInvite }: { workspace: Workspace; onInvite: () => void }) {
  const { token, access, members, tasks, usage, can, refresh, say } = workspace
  const [roles, setRoles] = useState<Role[]>([])
  const [invitations, setInvitations] = useState<Invitation[]>([])
  const [removing, setRemoving] = useState<Member | null>(null)
  const [cancelling, setCancelling] = useState<Invitation | null>(null)
  const [link, setLink] = useState<{ email: string; role: string; url: string } | null>(null)
  const [busy, setBusy] = useState<number | null>(null)
  const [error, setError] = useState('')
  const seesRoles = can('ROLE_READ')

  const load = useCallback(async () => {
    try {
      const [pending, all] = await Promise.all([
        api<Invitation[]>(token, '/tenants/current/invitations', { failed: 'The invitations could not be loaded.' }),
        seesRoles ? api<Role[]>(token, '/tenants/current/roles', { failed: 'The roles could not be loaded.' }) : [],
      ])
      setInvitations(pending.sort((a, b) => b.id - a.id))
      setRoles(all)
      setError('')
    } catch (problem) {
      setError(messageOf(problem))
    }
  }, [token, seesRoles])

  // Again when an invitation was added or used, here or by someone else.
  useEffect(() => { void load() }, [load, usage.pendingInvitations, members.length])

  const isOwner = access.role === 'OWNER'
  const owners = members.filter((member) => member.role === 'OWNER').length
  const planHasRoles = usage.features.includes('ADVANCED_RBAC')
  const canAssign = can('ROLE_ASSIGN') && planHasRoles
  const left = usage.maxMembers - usage.reservedMemberSlots

  async function changeRole(member: Member, role: string) {
    setBusy(member.membershipId)
    setError('')
    try {
      await api(token, `/tenants/current/members/${member.membershipId}/role`, { method: 'PUT', body: { role }, failed: 'The role was not changed.' })
      await refresh()
      say(`${member.firstName} is now ${aRole(role)}`)
    } catch (problem) {
      setError(messageOf(problem))
    } finally {
      setBusy(null)
    }
  }

  /** A link is shown once. For a lost one, the old invitation makes place for a new one. */
  async function newLink({ id, email, role }: Invitation) {
    setBusy(id)
    setError('')
    try {
      await api(token, `/tenants/current/invitations/${id}`, { method: 'DELETE', failed: 'The old invitation could not be replaced.' })
      setLink({ email, role, url: await invite(token, email, role) })
    } catch (problem) {
      setError(messageOf(problem))
    } finally {
      setBusy(null)
      await Promise.all([load(), refresh()])
    }
  }

  return (
    <>
      <PageHead title="Team" note={`${count(usage.activeMembers, 'person', 'people')}${usage.pendingInvitations ? `, ${usage.pendingInvitations} invited` : ''}. ${left > 0 ? `${count(left, 'place')} left` : 'No places left'} on the ${usage.displayName} plan.`}>
        {can('USER_INVITE') && <button type="button" className="button" onClick={onInvite}><UserPlus size={17} aria-hidden="true" />Invite someone</button>}
      </PageHead>
      {error && <Notice>{error}</Notice>}

      <section className="panel flush">
        <div className="scroll">
          <table className="people">
            <thead><tr><th>Name</th><th>Role</th><th className="wide">Open tasks</th><th className="wide">Can manage</th><th className="wide">Joined</th><th><span className="sr">Remove</span></th></tr></thead>
            <tbody>
              {members.map((member) => {
                const name = nameOf(member)
                const removable = can('USER_REMOVE') && member.userId !== access.userId && (member.role !== 'OWNER' || (isOwner && owners > 1))
                const lastOwner = member.role === 'OWNER' && owners === 1
                const open = tasks.filter((task) => task.assignedTo === member.userId && task.status !== 'DONE').length
                return (
                  <tr key={member.membershipId}>
                    <td><span className="who"><Avatar name={name} size={40} /><span><b>{name}{member.userId === access.userId && <em>You</em>}</b><small>{member.email}</small></span></span></td>
                    <td>{canAssign && !lastOwner && (member.role !== 'OWNER' || isOwner) ? (
                      <Pick label={`Role of ${name}`} tone={member.role} value={member.role} disabled={busy !== null} onChange={(role) => void changeRole(member, role)}
                        options={(roles.length ? roles : [{ id: 0, name: member.role, description: '' }]).map((role) => ({ value: role.name, label: roleName(role.name), disabled: role.name === 'OWNER' && !isOwner }))} />
                    ) : <span className="pill" data-tone={member.role} title={lastOwner ? 'A company always keeps one owner' : undefined}>{roleName(member.role)}</span>}</td>
                    <td className="wide number">{open || <span className="soft">None</span>}</td>
                    <td className="wide">{CAN_DO[member.role]}</td>
                    <td className="wide">{shortDate(moment(member.joinedAt))}</td>
                    <td className="end">{removable && <button type="button" className="link" aria-label={`Remove ${name}`} onClick={() => setRemoving(member)}>Remove</button>}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      {members.length === 1 && invitations.length === 0 && can('USER_INVITE') && <Empty icon={<Users size={24} />} title="It’s just you for now" action={<button type="button" className="button quiet" onClick={onInvite}><UserPlus size={16} aria-hidden="true" />Invite someone</button>}>You choose what each person can see and change.</Empty>}

      {invitations.length > 0 && (
        <section className="panel">
          <header><h2>Waiting to join</h2></header>
          <ul className="invites">
            {invitations.map((invitation) => {
              const until = moment(invitation.expiresAt)
              const over = until.getTime() < Date.now()
              return (
                <li key={invitation.id}>
                  <Avatar name={invitation.email} size={40} />
                  <span><b>{invitation.email}</b><small data-tone={over ? 'hot' : undefined}>{over ? `The link ran out on ${shortDate(until)}` : `Invited by ${members.find((member) => member.email === invitation.invitedBy)?.firstName ?? invitation.invitedBy}. The link works until ${shortDate(until)}`}</small></span>
                  <span className="pill" data-tone={invitation.role}>{roleName(invitation.role)}</span>
                  {can('USER_INVITE') && (invitation.role !== 'OWNER' || isOwner) && (
                    <span className="invite-actions">
                      <button type="button" className="button quiet" disabled={busy !== null} onClick={() => void newLink(invitation)}><Link2 size={15} aria-hidden="true" />New link</button>
                      <button type="button" className="link" aria-label={`Cancel the invitation for ${invitation.email}`} onClick={() => setCancelling(invitation)}>Cancel</button>
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <section className="panel flush">
        <header><h2>What each role can do</h2>{can('ROLE_ASSIGN') && <p className="soft">{planHasRoles ? 'Change a role in the list above.' : 'On Free, a role is set in the invite. Starter and Pro let you change it later.'}</p>}</header>
        <div className="roles">
          {PERMISSION_GROUPS.map(([group, permissions]) => (
            <table key={group}>
              <thead><tr><th>{group}</th>{ROLES.map((role) => <th key={role}>{roleName(role)}</th>)}</tr></thead>
              <tbody>
                {permissions.map(([permission, name]) => <tr key={permission}><td>{name}</td>{ROLES.map((role) => { const yes = !NOT_FOR[role].includes(permission); return <td key={role} data-can={yes}>{yes ? <Check size={16} aria-hidden="true" /> : <Minus size={16} aria-hidden="true" />}<span className="sr">{yes ? 'Yes' : 'No'}</span></td> })}</tr>)}
              </tbody>
            </table>
          ))}
        </div>
      </section>

      {link && <LinkSheet {...link} onClose={() => setLink(null)} />}
      {removing && (
        <Confirm title={`Remove ${removing.firstName}?`} action="Remove from team" onClose={() => setRemoving(null)} onConfirm={async () => {
          await api(token, `/tenants/current/members/${removing.membershipId}`, { method: 'DELETE', failed: 'This person was not removed.' })
          await refresh()
          say(`${removing.firstName} is no longer in the team`)
        }}>
          {nameOf(removing)} loses access straight away. Their open tasks go back to nobody. Everything they added stays.
        </Confirm>
      )}
      {cancelling && (
        <Confirm title="Cancel this invitation?" action="Cancel invitation" onClose={() => setCancelling(null)} onConfirm={async () => {
          await api(token, `/tenants/current/invitations/${cancelling.id}`, { method: 'DELETE', failed: 'The invitation was not cancelled.' })
          await Promise.all([load(), refresh()])
          say('Invitation cancelled')
        }}>
          The link for {cancelling.email} stops working.
        </Confirm>
      )}
    </>
  )
}

export function InviteSheet({ workspace, onClose }: { workspace: Workspace; onClose: () => void }) {
  const { token, access, usage, can, refresh, go } = workspace
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('MEMBER')
  const [url, setUrl] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  async function send(event: FormEvent) {
    event.preventDefault()
    setSending(true)
    setError('')
    try {
      setUrl(await invite(token, email.trim(), role))
      void refresh()
    } catch (problem) {
      setError(messageOf(problem))
    } finally {
      setSending(false)
    }
  }

  if (url) return <LinkSheet email={email} role={role} url={url} onClose={onClose} />
  return (
    <Sheet title="Invite someone" onClose={onClose}>
      <form onSubmit={(event) => void send(event)}>
        {usage.memberLimitReached && <Notice tone="warm">All {usage.maxMembers} places on {usage.displayName} are used. {can('BILLING_UPDATE') ? <button type="button" className="link" onClick={() => { onClose(); go({ page: 'plan' }) }}>See bigger plans</button> : 'Ask an owner for a bigger plan.'}</Notice>}
        <Field label="Email">{(id) => <input id={id} type="email" value={email} maxLength={255} onChange={(event) => setEmail(event.target.value)} placeholder="lena@company.com" autoFocus required />}</Field>
        <fieldset className="choices">
          <legend>Role</legend>
          {[...ROLES].reverse().filter((name) => name !== 'OWNER' || access.role === 'OWNER').map((name) => (
            <label key={name}>
              <input type="radio" name="role" value={name} checked={role === name} onChange={() => setRole(name)} />
              <span><b>{roleName(name)}</b><small>{CAN_DO[name]}</small></span>
            </label>
          ))}
        </fieldset>
        {error && <Notice>{error}</Notice>}
        <div className="sheet-actions"><button type="submit" className="button" disabled={sending}>{sending ? 'Creating…' : 'Create invite link'}</button></div>
      </form>
    </Sheet>
  )
}

function LinkSheet({ email, role, url, onClose }: { email: string; role: string; url: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      setError('Copying is blocked here. Select the link and copy it yourself.')
    }
  }
  return (
    <Sheet title="Send them this link" onClose={onClose}>
      <p className="sheet-text">{email} can use it once, within 7 days, to join as {aRole(role)}. CloudPilot doesn’t send emails, so pass it on yourself.</p>
      <Field label="Invitation link">{(id) => <input id={id} readOnly value={url} onFocus={(event) => event.target.select()} />}</Field>
      {error && <Notice>{error}</Notice>}
      <div className="sheet-actions"><button type="button" className="button" onClick={() => void copy()}>{copied ? <Check size={17} aria-hidden="true" /> : <Link2 size={17} aria-hidden="true" />}{copied ? 'Copied' : 'Copy link'}</button></div>
    </Sheet>
  )
}
