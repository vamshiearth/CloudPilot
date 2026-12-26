import { Check, ExternalLink, LogOut, Minus, Monitor, Moon, Sun } from 'lucide-react'
import type { Workspace } from '../types/workspace'
import { aRole, count, roleName } from './format'
import { Avatar, PageHead, Segments } from './ui'

export type Theme = 'light' | 'dark' | 'system'

export const PERMISSION_GROUPS: [string, [string, string][]][] = [
  ['Projects', [['PROJECT_READ', 'See projects'], ['PROJECT_CREATE', 'Create'], ['PROJECT_UPDATE', 'Edit'], ['PROJECT_DELETE', 'Delete']]],
  ['Tasks', [['TASK_READ', 'See tasks'], ['TASK_CREATE', 'Add'], ['TASK_UPDATE', 'Move and edit'], ['TASK_DELETE', 'Delete']]],
  ['People', [['USER_READ', 'See the team'], ['USER_INVITE', 'Invite'], ['USER_REMOVE', 'Remove'], ['ROLE_ASSIGN', 'Change roles']]],
  ['Company', [['BILLING_READ', 'See plan and costs'], ['BILLING_UPDATE', 'Change plan and budget']]],
]

// Grafana and Prometheus run next to the app only in the Kubernetes set-up, which uses this port.
const HAS_MONITORING = ['localhost', '127.0.0.1'].includes(window.location.hostname) && window.location.port === '30000'

export default function SettingsPage({ workspace: { user, access, company, usage, can, go, demo }, theme, onTheme, onSignOut }: { workspace: Workspace; theme: Theme; onTheme: (theme: Theme) => void; onSignOut: () => void }) {
  return (
    <>
      <PageHead title="Settings" />
      <div className="settings">
        <section className="setting">
          <div><h2>You</h2><p>How your team sees you.</p></div>
          <div className="line">
            <span className="who"><Avatar name={`${user.firstName} ${user.lastName}`} size={56} /><span><b>{user.firstName} {user.lastName}</b><small>{user.email}</small></span></span>
            {!demo && <button type="button" className="button quiet" onClick={onSignOut}><LogOut size={16} aria-hidden="true" />Sign out</button>}
          </div>
        </section>
        <section className="setting">
          <div><h2>Look</h2><p>Only on this device.</p></div>
          <Segments label="Look" value={theme} onChange={onTheme} options={[
            { value: 'light', label: <><Sun size={16} aria-hidden="true" />Light</> },
            { value: 'dark', label: <><Moon size={16} aria-hidden="true" />Dark</> },
            { value: 'system', label: <><Monitor size={16} aria-hidden="true" />Like my device</> },
          ]} />
        </section>
        <section className="setting">
          <div><h2>Company</h2><p>What everyone here shares.</p></div>
          <dl>
            <div><dt>Name</dt><dd>{company.name}</dd></div>
            <div><dt>Short name</dt><dd>{company.slug}</dd></div>
            <div><dt>Plan</dt><dd>{usage.displayName}, up to {count(usage.maxMembers, 'person', 'people')} and {count(usage.maxProjects, 'project')}{can('BILLING_READ') && <button type="button" className="link" onClick={() => go({ page: 'plan' })}>See plans</button>}</dd></div>
          </dl>
        </section>
        <section className="setting">
          <div><h2>What you can do</h2><p>You’re {aRole(access.role)}. The server checks this on every request.</p></div>
          <div className="access" aria-label={`What ${roleName(access.role)} can do`}>
            {PERMISSION_GROUPS.map(([group, permissions]) => (
              <div key={group}><h3>{group}</h3><ul>{permissions.map(([permission, name]) => <li key={permission} data-can={can(permission)}>{can(permission) ? <Check size={15} aria-hidden="true" /> : <Minus size={15} aria-hidden="true" />}{name}<span className="sr">{can(permission) ? ': yes' : ': no'}</span></li>)}</ul></div>
            ))}
          </div>
        </section>
        {HAS_MONITORING && !demo && (
          <section className="setting">
            <div><h2>On this computer</h2><p>Metrics of the running system.</p></div>
            <div className="line start-line">
              <a className="button quiet" href="http://localhost:30091" target="_blank" rel="noreferrer">Grafana<ExternalLink size={15} aria-hidden="true" /></a>
              <a className="button quiet" href="http://localhost:30090" target="_blank" rel="noreferrer">Prometheus<ExternalLink size={15} aria-hidden="true" /></a>
            </div>
          </section>
        )}
      </div>
    </>
  )
}
