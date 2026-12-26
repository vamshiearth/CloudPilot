import { Fragment, useEffect, useId, useMemo, useRef, useState } from 'react'
import type { ComponentType, KeyboardEvent, ReactNode } from 'react'
import { CornerDownLeft, FolderPlus, Search, SquarePlus, UserPlus } from 'lucide-react'
import type { Workspace } from '../types/workspace'
import { byUrgency, dueWords, roleName } from './format'
import type { Page } from './route'
import type { Creating } from './Shell'
import { Avatar, Mark, StatusIcon } from './ui'

type Found = { key: string; group: string; icon: ReactNode; title: string; note?: string; open: () => void }

const MOST = 6

/** Finds a project, a task, a person or a screen, or starts something new. */
export default function SearchWindow({ workspace, pages, onNew, onClose }: { workspace: Workspace; pages: { page: Page; name: string; icon: ComponentType<{ size?: number }> }[]; onNew: (what: Creating) => void; onClose: () => void }) {
  const { projects, tasks, members, can, go } = workspace
  const [text, setText] = useState('')
  const [at, setAt] = useState(0)
  const dialog = useRef<HTMLDialogElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const id = useId()

  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
    return () => element?.close()
  }, [])

  const found = useMemo<Found[]>(() => {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean)
    const fits = (...where: (string | null | undefined)[]) => { const all = where.join(' ').toLowerCase(); return words.every((word) => all.includes(word)) }
    const projectOf = new Map(projects.map((project) => [project.id, project]))
    const starts: (Found | false)[] = [
      can('PROJECT_CREATE') && { key: 'new-project', group: 'Start something', icon: <FolderPlus size={18} />, title: 'New project', open: () => onNew('project') },
      can('TASK_CREATE') && projects.length > 0 && { key: 'new-task', group: 'Start something', icon: <SquarePlus size={18} />, title: 'New task', open: () => onNew('task') },
      can('USER_INVITE') && { key: 'invite', group: 'Start something', icon: <UserPlus size={18} />, title: 'Invite someone', open: () => onNew('invite') },
    ]
    const open = tasks.filter((task) => fits(task.title, projectOf.get(task.projectId)?.name, task.assignedToName)).sort((a, b) => Number(a.status === 'DONE') - Number(b.status === 'DONE') || byUrgency(a, b))
    return [
      ...projects.filter((project) => fits(project.name, project.description)).slice(0, MOST).map((project) => ({ key: `p${project.id}`, group: 'Projects', icon: <Mark project={project} size={22} />, title: project.name, note: project.description ?? undefined, open: () => go({ page: 'projects', id: project.id }) })),
      ...open.slice(0, MOST).map((task) => ({ key: `t${task.id}`, group: 'Tasks', icon: <StatusIcon status={task.status} size={19} />, title: task.title, note: [projectOf.get(task.projectId)?.name, task.status !== 'DONE' && task.dueDate && dueWords(task)].filter(Boolean).join(', '), open: () => go({ page: 'tasks', id: task.id }) })),
      ...(words.length ? members.filter((member) => fits(member.firstName, member.lastName, member.email)).slice(0, MOST).map((member) => ({ key: `m${member.userId}`, group: 'People', icon: <Avatar name={`${member.firstName} ${member.lastName}`} size={24} />, title: `${member.firstName} ${member.lastName}`, note: roleName(member.role), open: () => go({ page: 'team' }) })) : []),
      ...starts.filter((start): start is Found => start !== false && fits(start.title)),
      ...pages.filter(({ name }) => fits(name)).map(({ page, name, icon: Icon }) => ({ key: page, group: 'Go to', icon: <Icon size={18} />, title: name, open: () => go({ page }) })),
    ]
  }, [text, projects, tasks, members, can, go, onNew, pages])

  const chosen = Math.min(at, found.length - 1)
  useEffect(() => { list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }) }, [chosen, found])

  function choose(item: Found | undefined) {
    if (!item) return
    onClose()
    item.open()
  }

  function keys(event: KeyboardEvent) {
    const by = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (by && found.length) { event.preventDefault(); setAt((chosen + by + found.length) % found.length) }
    if (event.key === 'Enter') { event.preventDefault(); choose(found[chosen]) }
  }

  return (
    <dialog ref={dialog} className="search" aria-label="Search" onCancel={(event) => { event.preventDefault(); onClose() }} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div>
        <label><Search size={20} aria-hidden="true" /><input role="combobox" aria-expanded="true" aria-controls={`${id}-list`} aria-activedescendant={found[chosen] && `${id}-${found[chosen].key}`} aria-label="Search projects, tasks and people" placeholder="Search projects, tasks and people" value={text} onChange={(event) => { setText(event.target.value); setAt(0) }} onKeyDown={keys} autoFocus /></label>
        <ul ref={list} id={`${id}-list`} role="listbox" aria-label="Results">
          {found.map((item, index) => (
            <Fragment key={item.key}>
              {found[index - 1]?.group !== item.group && <li role="presentation">{item.group}</li>}
              <li id={`${id}-${item.key}`} role="option" aria-selected={index === chosen} onPointerMove={() => setAt(index)} onClick={() => choose(item)}>
                <i aria-hidden="true">{item.icon}</i><span><b>{item.title}</b>{item.note && <small>{item.note}</small>}</span><CornerDownLeft size={15} aria-hidden="true" />
              </li>
            </Fragment>
          ))}
        </ul>
        {found.length === 0 && <p className="soft">Nothing called “{text}”.</p>}
      </div>
    </dialog>
  )
}
