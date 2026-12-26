import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ComponentType, FormEvent } from 'react'
import { ChartSpline, Check, ChevronsUpDown, Ellipsis, FolderKanban, History, House, Layers, LogOut, Search, Settings2, SquareCheckBig, Users } from 'lucide-react'
import { api, messageOf, session } from '../api/client'
import type { OwnCompany, User, Workspace } from '../types/workspace'
import ActivityPage from './ActivityPage'
import { signIn } from './AuthPages'
import type { SignedIn } from './AuthPages'
import CostsPage from './CostsPage'
import { count, isLate, roleName } from './format'
import HomePage from './HomePage'
import PlanPage from './PlanPage'
import ProjectPage from './ProjectPage'
import ProjectsPage, { ProjectSheet } from './ProjectsPage'
import { useRoute } from './route'
import type { Page } from './route'
import SearchWindow from './Search'
import SettingsPage from './SettingsPage'
import type { Theme } from './SettingsPage'
import TaskSheet from './TaskSheet'
import TasksPage from './TasksPage'
import TeamPage, { InviteSheet } from './TeamPage'
import { Avatar, Bar, Field, Loading, Logo, Menu, Notice, Sheet } from './ui'
import { useWorkspace } from './useWorkspace'
import './app.css'

type Icon = ComponentType<{ size?: number; 'aria-hidden'?: boolean }>
export type Creating = 'project' | 'task' | 'invite'

const PAGES: { page: Page; name: string; icon: Icon; needs?: string; group: 'work' | 'company' }[] = [
  { page: 'home', name: 'Home', icon: House, group: 'work' },
  { page: 'projects', name: 'Projects', icon: FolderKanban, needs: 'PROJECT_READ', group: 'work' },
  { page: 'tasks', name: 'Tasks', icon: SquareCheckBig, needs: 'TASK_READ', group: 'work' },
  { page: 'team', name: 'Team', icon: Users, needs: 'USER_READ', group: 'company' },
  { page: 'costs', name: 'Costs', icon: ChartSpline, needs: 'BILLING_READ', group: 'company' },
  { page: 'activity', name: 'Activity', icon: History, needs: 'USER_READ', group: 'company' },
  { page: 'plan', name: 'Plan', icon: Layers, needs: 'BILLING_READ', group: 'company' },
  { page: 'settings', name: 'Settings', icon: Settings2, group: 'company' },
]
/** How many screens fit in the bar at the bottom of a phone, next to "More". */
const IN_BAR = 4

type ShellProps = {
  user: User
  token: string
  onSignOut: () => void
  /** Signed in again, or signed in to another company. */
  onSignedIn: (signedIn: SignedIn) => void
  /** Inside the front page's demo: no sign-out, no links to local tools, nothing remembered. */
  demo?: boolean
}

type Message = { id: number; text: string; undo?: () => void }

/** The app once you're signed in: the menu, and one screen at a time. */
export default function Shell({ user, token, onSignOut, onSignedIn, demo = false }: ShellProps) {
  const [route, go] = useRoute(demo)
  const [message, setMessage] = useState<Message | null>(null)
  const [searching, setSearching] = useState(false)
  const [creating, setCreating] = useState<Creating | null>(null)
  const [expired, setExpired] = useState(false)
  const [theme, setTheme] = useState<Theme>(() => (demo ? 'light' : (localStorage.getItem('cloudpilot_theme') as Theme | null) ?? 'light'))
  const [darkDevice, setDarkDevice] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches)
  const main = useRef<HTMLElement>(null)

  const say = useCallback((text: string, undo?: () => void) => setMessage({ id: Date.now() + Math.random(), text, undo }), [])
  const { loaded, offline, refresh, addTask, changeTask, saveTask, removeTask } = useWorkspace(token, say)

  const can = useCallback((permission: string) => loaded?.access.permissions.includes(permission) ?? false, [loaded])
  const workspace = useMemo<Workspace | null>(
    () => loaded && { ...loaded, token, user, demo, can, refresh, addTask, changeTask, saveTask, removeTask, say, go },
    [loaded, token, user, demo, can, refresh, addTask, changeTask, saveTask, removeTask, say, go],
  )

  useEffect(() => {
    if (demo) return
    session.expired = () => setExpired(true)
    return () => { session.expired = () => {} }
  }, [demo])

  useEffect(() => {
    const device = matchMedia('(prefers-color-scheme: dark)')
    const follow = () => setDarkDevice(device.matches)
    device.addEventListener('change', follow)
    return () => device.removeEventListener('change', follow)
  }, [])

  const ready = loaded !== null
  useEffect(() => {
    if (!ready) return
    function keys(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearching((open) => !open)
      }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [ready])

  const pages = PAGES.filter(({ needs }) => !needs || can(needs))
  // Someone may open an address their role does not include.
  const allowed = !loaded || pages.some(({ page }) => page === route.page)
  const page = allowed ? route.page : 'home'
  // A task opens over the tasks page, so it is the same place.
  const place = page === 'projects' && route.id !== undefined ? `project ${route.id}` : page

  useEffect(() => {
    main.current?.scrollTo(0, 0)
    if (!demo) window.scrollTo(0, 0)
  }, [place, demo])

  const projectName = page === 'projects' ? loaded?.projects.find((project) => project.id === route.id)?.name : undefined
  useEffect(() => {
    if (!demo) document.title = `${projectName ?? PAGES.find((p) => p.page === page)?.name} · CloudPilot`
  }, [demo, page, projectName])

  function changeTheme(next: Theme) {
    setTheme(next)
    if (!demo) localStorage.setItem('cloudpilot_theme', next)
  }

  async function openCompany({ id }: OwnCompany) {
    try {
      const signedIn = await api<SignedIn>(token, '/auth/company', { method: 'POST', body: { tenantId: id }, failed: 'This company could not be opened.' })
      go({ page: 'home' })
      onSignedIn(signedIn)
    } catch (problem) {
      say(messageOf(problem))
    }
  }

  const name = `${user.firstName} ${user.lastName}`
  const late = loaded?.tasks.filter(isLate).length ?? 0
  const badge = (target: Page) => (target === 'tasks' && late > 0 ? <em className="badge" title={`${count(late, 'task')} late`}>{late}<span className="sr"> late</span></em> : null)
  const link = ({ page: target, name: label, icon: Icon }: (typeof PAGES)[number], index: number) => (
    <button type="button" key={target} title={label} data-spare={pages.length > IN_BAR + 1 && index >= IN_BAR} aria-current={page === target ? 'page' : undefined} onClick={() => go({ page: target })}>
      <Icon size={18} aria-hidden /><span>{label}</span>{badge(target)}
    </button>
  )

  return (
    <div className="app" data-theme={theme === 'system' ? (darkDevice ? 'dark' : 'light') : theme}>
      <aside>
        <Logo />
        {loaded ? (
          <Menu label="Company menu" className="company" trigger={<><i aria-hidden="true">{[...loaded.company.name.trim()][0]?.toUpperCase()}</i><span><b>{loaded.company.name}</b><small>{loaded.usage.displayName} plan</small><i className="sr">, company menu</i></span><ChevronsUpDown size={15} aria-hidden="true" /></>}>
            {(close) => (
              <>
                {loaded.companies.map((own) => (
                  <button type="button" key={own.id} role="menuitemradio" aria-checked={own.id === loaded.company.id} onClick={() => { close(); if (own.id !== loaded.company.id) void openCompany(own) }}>
                    <i className="initial" aria-hidden="true">{[...own.name.trim()][0]?.toUpperCase()}</i><span><b>{own.name}</b><small>{roleName(own.role)}</small></span>{own.id === loaded.company.id && <Check size={16} aria-hidden="true" />}
                  </button>
                ))}
                <hr />
                {can('BILLING_READ') && <button type="button" role="menuitem" onClick={() => { close(); go({ page: 'plan' }) }}><Layers size={16} aria-hidden="true" />Plan and limits</button>}
                <button type="button" role="menuitem" onClick={() => { close(); go({ page: 'settings' }) }}><Settings2 size={16} aria-hidden="true" />Settings</button>
                {!demo && <button type="button" role="menuitem" onClick={onSignOut}><LogOut size={16} aria-hidden="true" />Sign out</button>}
              </>
            )}
          </Menu>
        ) : <div className="company waiting" />}
        {loaded && <button type="button" className="search-button" title="Search" onClick={() => setSearching(true)}><Search size={17} aria-hidden="true" /><span>Search</span><kbd aria-hidden="true">{/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K'}</kbd></button>}
        <nav aria-label="Main navigation">
          <div>{pages.filter((p) => p.group === 'work').map((p) => link(p, pages.indexOf(p)))}</div>
          <div>{pages.filter((p) => p.group === 'company').map((p) => link(p, pages.indexOf(p)))}</div>
          {pages.length > IN_BAR + 1 && (
            <Menu label="More" className="more-pages" up trigger={<><Ellipsis size={18} aria-hidden="true" /><span>More</span></>}>
              {(close) => (
                <>
                  <button type="button" role="menuitem" onClick={() => { close(); setSearching(true) }}><Search size={17} aria-hidden="true" />Search</button>
                  {pages.slice(IN_BAR).map(({ page: target, name: label, icon: Icon }) => <button type="button" key={target} role="menuitem" onClick={() => { close(); go({ page: target }) }}><Icon size={17} aria-hidden />{label}</button>)}
                </>
              )}
            </Menu>
          )}
        </nav>
        {loaded && can('BILLING_READ') && (
          <button type="button" className="limits" onClick={() => go({ page: 'plan' })}>
            <span>Projects<b>{loaded.usage.currentProjects} of {loaded.usage.maxProjects}</b></span>
            <Bar part={loaded.usage.currentProjects / loaded.usage.maxProjects} label="Projects used" tone={loaded.usage.projectLimitReached ? 'hot' : undefined} />
            <span>People<b>{loaded.usage.reservedMemberSlots} of {loaded.usage.maxMembers}</b></span>
            <Bar part={loaded.usage.reservedMemberSlots / loaded.usage.maxMembers} label="Places used" tone={loaded.usage.memberLimitReached ? 'hot' : undefined} />
          </button>
        )}
        <button type="button" className="me" onClick={() => go({ page: 'settings' })}><Avatar name={name} size={34} /><span><b>{name}</b><small>{loaded ? roleName(loaded.access.role) : ''}</small><i className="sr">, open settings</i></span></button>
      </aside>

      <main ref={main}>
        <div className="page" key={place}>
          {offline && <Notice tone="warm">CloudPilot can’t reach its server right now. Trying again in a few seconds.</Notice>}
          {!workspace ? !offline && <Loading rows={4} />
            : page === 'projects' && route.id !== undefined ? <ProjectPage workspace={workspace} projectId={route.id} />
              : page === 'projects' ? <ProjectsPage workspace={workspace} onNew={() => setCreating('project')} />
                : page === 'tasks' ? <TasksPage workspace={workspace} taskId={route.id} />
                  : page === 'team' ? <TeamPage workspace={workspace} onInvite={() => setCreating('invite')} />
                    : page === 'costs' ? <CostsPage workspace={workspace} />
                      : page === 'activity' ? <ActivityPage workspace={workspace} />
                        : page === 'plan' ? <PlanPage workspace={workspace} />
                          : page === 'settings' ? <SettingsPage workspace={workspace} theme={theme} onTheme={changeTheme} onSignOut={onSignOut} />
                            : <HomePage workspace={workspace} onNew={setCreating} />}
        </div>
      </main>

      {workspace && searching && <SearchWindow workspace={workspace} pages={pages} onNew={setCreating} onClose={() => setSearching(false)} />}
      {workspace && creating === 'project' && <ProjectSheet workspace={workspace} project={null} onClose={() => setCreating(null)} />}
      {workspace && creating === 'invite' && <InviteSheet workspace={workspace} onClose={() => setCreating(null)} />}
      {workspace && creating === 'task' && <TaskSheet workspace={workspace} start={{}} onClose={() => setCreating(null)} />}
      {expired && <SignInAgain user={user} onSignedIn={(signedIn) => { setExpired(false); onSignedIn(signedIn) }} onSignOut={onSignOut} onClose={() => setExpired(false)} />}
      <Said message={message} onDone={() => setMessage(null)} />
    </div>
  )
}

/** A short message that leaves by itself, unless you point at it. */
function Said({ message, onDone }: { message: Message | null; onDone: () => void }) {
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (!message || held) return
    const timer = setTimeout(onDone, message.undo ? 7_000 : 4_500)
    return () => clearTimeout(timer)
  }, [message, held, onDone])
  return (
    <div className="said" role="status">
      {message && (
        <div key={message.id} onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}>
          {message.text}
          {message.undo && <button type="button" onClick={() => { message.undo?.(); onDone() }}>Undo</button>}
        </div>
      )}
    </div>
  )
}

/** Keeps everything on the screen, also a half-written form, while someone signs in again. */
function SignInAgain({ user, onSignedIn, onSignOut, onClose }: { user: User; onSignedIn: (signedIn: SignedIn) => void; onSignOut: () => void; onClose: () => void }) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      onSignedIn(await signIn(user.email, password, user.tenantId))
    } catch (problem) {
      setError(messageOf(problem))
      setBusy(false)
    }
  }
  return (
    <Sheet title="Sign in again" onClose={onClose}>
      <form onSubmit={(event) => void submit(event)}>
        <p className="sheet-text">A sign-in lasts an hour. Everything on your screen is still here.</p>
        <Field label="Email">{(id) => <input id={id} type="email" autoComplete="username" value={user.email} readOnly />}</Field>
        <Field label="Password">{(id) => <input id={id} type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} autoFocus required />}</Field>
        {error && <Notice>{error}</Notice>}
        <div className="sheet-actions">
          <button type="button" className="button quiet left" onClick={onSignOut}>Sign out</button>
          <button type="submit" className="button" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </div>
      </form>
    </Sheet>
  )
}
