import { useEffect, useId, useRef, useState } from 'react'
import type { CSSProperties, FormEvent, KeyboardEvent, ReactNode } from 'react'
import { Check, ChevronsUpDown, X } from 'lucide-react'
import { messageOf } from '../api/client'
import type { Project, TaskStatus } from '../types/workspace'

const PAIRS = [
  ['#ffd9c9', '#7a2a10'], ['#cfe0ff', '#123a8c'], ['#d6f0dc', '#14532b'],
  ['#eadcff', '#4a2391'], ['#ffe7ad', '#6b4700'], ['#cdeff0', '#0d4b50'],
]

/** Initials on a colour that stays the same for the same person. */
export function Avatar({ name, size = 30 }: { name: string; size?: number }) {
  const words = name.trim().split(/\s+/)
  const letters = (words.length > 1 ? words[0][0] + words[words.length - 1][0] : name.slice(0, 2)).toUpperCase()
  const [background, color] = PAIRS[[...name].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 997, 7) % PAIRS.length]
  return <span className="avatar" aria-hidden="true" title={name} style={{ width: size, height: size, fontSize: size * 0.37, background, color }}>{letters}</span>
}

/** A few people in a row. */
export function Faces({ names, size = 26, most = 4 }: { names: string[]; size?: number; most?: number }) {
  if (names.length === 0) return null
  const shown = names.length > most ? names.slice(0, most - 1) : names
  return (
    <span className="faces">
      <span className="sr">{names.join(', ')}</span>
      {shown.map((name, i) => <Avatar key={name + i} name={name} size={size} />)}
      {names.length > shown.length && <span className="avatar more" aria-hidden="true" style={{ width: size, height: size, fontSize: size * 0.38 }}>+{names.length - shown.length}</span>}
    </span>
  )
}

export function Logo() {
  return <span className="logo"><i aria-hidden="true" />CloudPilot</span>
}

/* Checked for colour blindness on both backgrounds. The project's name is always next to it. */
const HUES = ['#2f5bff', '#0c9a6b', '#e0562f', '#8b4fe0', '#c98a00', '#d6417f', '#0a93b8', '#6d7a2f']
export const hueOf = (projectId: number) => HUES[projectId % HUES.length]

/** A project's own colour, so its tasks are easy to spot anywhere. */
export function Mark({ project, size = 10 }: { project: Pick<Project, 'id' | 'name'>; size?: number }) {
  return <span className="mark" aria-hidden="true" style={{ width: size, height: size, fontSize: size * 0.46, background: hueOf(project.id) }}>{size > 18 ? [...project.name.trim()][0]?.toUpperCase() : null}</span>
}

export function PageHead({ title, note, before, children }: { title: string; note?: ReactNode; before?: ReactNode; children?: ReactNode }) {
  return (
    <header className="page-head">
      {before}
      <div>
        <h1>{title}</h1>
        {note && <p>{note}</p>}
      </div>
      {children && <div className="page-actions">{children}</div>}
    </header>
  )
}

export function Bar({ part, label, tone }: { part: number; label: string; tone?: 'hot' | 'warm' }) {
  const percent = Math.max(0, Math.min(100, Math.round(part * 100)))
  return (
    <span className="bar" data-tone={tone} role="progressbar" aria-label={label} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ width: `${percent}%` }} />
    </span>
  )
}

/** How much is done, in progress and still to do, as one bar. */
export function Progress({ todo, doing, done, label }: { todo: number; doing: number; done: number; label: string }) {
  const parts = [['done', done], ['doing', doing], ['todo', todo]] as const
  return (
    <span className="progress" role="img" aria-label={`${label}: ${done} done, ${doing} in progress, ${todo} to do`}>
      {todo + doing + done === 0 ? <i data-part="todo" style={{ flexGrow: 1 }} /> : parts.map(([part, n]) => n > 0 && <i key={part} data-part={part} style={{ flexGrow: n }} />)}
    </span>
  )
}

export function Ring({ part, size = 44, children }: { part: number; size?: number; children?: ReactNode }) {
  const r = size / 2 - 3
  const round = 2 * Math.PI * r
  return (
    <span className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} />
        <circle className="on" cx={size / 2} cy={size / 2} r={r} strokeDasharray={`${Math.max(0, Math.min(1, part)) * round} ${round}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      {children && <span>{children}</span>}
    </span>
  )
}

/** Three bars, like a phone's signal: more bars, more urgent. */
export function PriorityIcon({ priority }: { priority: string }) {
  const bars = { HIGH: 3, MEDIUM: 2, LOW: 1 }[priority] ?? 2
  return <svg className="priority" data-priority={priority} width="15" height="14" viewBox="0 0 15 14" aria-hidden="true">{[0, 1, 2].map((i) => <rect key={i} x={i * 5.2} y={9 - i * 4} width="3.8" height={5 + i * 4} rx="1.2" data-on={i < bars} />)}</svg>
}

export function StatusIcon({ status, size = 17 }: { status: TaskStatus; size?: number }) {
  return (
    <svg className="status" data-status={status} width={size} height={size} viewBox="0 0 18 18" aria-hidden="true">
      <circle cx="9" cy="9" r="7.2" />
      {status === 'IN_PROGRESS' && <path d="M9 5a4 4 0 0 1 0 8Z" />}
      {status === 'DONE' && <path className="tick" d="m5.9 9.3 2.2 2.2 4.1-4.6" />}
    </svg>
  )
}

export function Notice({ children, tone = 'bad' }: { children: ReactNode; tone?: 'bad' | 'good' | 'info' | 'warm' }) {
  return <div className="notice" data-tone={tone} role={tone === 'bad' ? 'alert' : 'status'}>{children}</div>
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: (id: string) => ReactNode }) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children(id)}
      {hint && <small>{hint}</small>}
    </div>
  )
}

type Option = { value: string; label: string; disabled?: boolean }

/** A select that looks like a pill. */
export function Pick({ label, value, options, onChange, disabled, tone, icon }: { label: string; value: string; options: Option[]; onChange: (value: string) => void; disabled?: boolean; tone?: string; icon?: ReactNode }) {
  return (
    <span className="pick" data-tone={tone} data-icon={Boolean(icon)}>
      {icon}
      <select aria-label={label} value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => <option key={option.value} value={option.value} disabled={option.disabled}>{option.label}</option>)}
      </select>
      <ChevronsUpDown size={14} aria-hidden="true" />
    </span>
  )
}

/** A few choices next to each other, one of them chosen. */
export function Segments<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: ReactNode; title?: string }[]; onChange: (value: T) => void }) {
  function move(event: KeyboardEvent<HTMLDivElement>) {
    const by = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key]
    if (!by) return
    event.preventDefault()
    const at = (options.findIndex((o) => o.value === value) + by + options.length) % options.length
    onChange(options[at].value)
    ;(event.currentTarget.children[at] as HTMLElement).focus()
  }
  return (
    <div className="segments" role="radiogroup" aria-label={label} onKeyDown={move}>
      {options.map((option) => (
        <button type="button" key={option.value} role="radio" aria-checked={option.value === value} aria-label={option.title} title={option.title} tabIndex={option.value === value ? 0 : -1} onClick={() => onChange(option.value)}>{option.label}</button>
      ))}
    </div>
  )
}

/** A short list that opens under a button. */
export function Menu({ label, className, trigger, children, up = false }: { label: string; className?: string; trigger: ReactNode; children: (close: () => void) => ReactNode; up?: boolean }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    box.current?.querySelector<HTMLElement>('[role^="menuitem"]')?.focus()
    const outside = (event: Event) => { if (!box.current?.contains(event.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  function keys(event: KeyboardEvent) {
    if (!open) return
    if (event.key === 'Escape' || event.key === 'Tab') {
      setOpen(false)
      if (event.key === 'Escape') { event.stopPropagation(); button.current?.focus() }
      return
    }
    const by = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (!by) return
    event.preventDefault()
    const items = [...(box.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])]
    items[(items.indexOf(document.activeElement as HTMLElement) + by + items.length) % items.length]?.focus()
  }

  return (
    <div ref={box} className={`menu-box ${className ?? ''}`} onKeyDown={keys}>
      <button ref={button} type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>{trigger}</button>
      {open && <div className="menu" role="menu" aria-label={label} data-up={up}>{children(() => { setOpen(false); button.current?.focus() })}</div>}
    </div>
  )
}

/** A window over the page. Escape, the close button and a click outside all close it. */
export function Sheet({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useId()
  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
    return () => element?.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      className="sheet"
      data-wide={wide}
      aria-labelledby={heading}
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}
    >
      <div className="sheet-body">
        <header>
          <h2 id={heading}>{title}</h2>
          <button type="button" className="round" aria-label="Close" onClick={onClose}><X size={18} aria-hidden="true" /></button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

/** Asks before something that can't be undone. */
export function Confirm({ title, children, action, onConfirm, onClose, danger = true }: { title: string; children: ReactNode; action: string; onConfirm: () => Promise<void>; onClose: () => void; danger?: boolean }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function confirm(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await onConfirm()
      onClose()
    } catch (problem) {
      setError(messageOf(problem))
      setBusy(false)
    }
  }
  return (
    <Sheet title={title} onClose={onClose}>
      <form onSubmit={(event) => void confirm(event)}>
        <div className="sheet-text">{children}</div>
        {error && <Notice>{error}</Notice>}
        <div className="sheet-actions">
          <button type="button" className="button quiet" onClick={onClose}>Cancel</button>
          <button type="submit" className={danger ? 'button danger' : 'button'} disabled={busy}>{busy ? 'One moment…' : action}</button>
        </div>
      </form>
    </Sheet>
  )
}

/** What a screen shows before there is anything on it. */
export const Empty = ({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) => (
  <div className="empty">{icon && <i aria-hidden="true">{icon}</i>}<b>{title}</b>{children && <p>{children}</p>}{action}</div>
)

export const Loading = ({ rows = 3 }: { rows?: number }) => (
  <div className="loading" role="status"><span className="sr">Loading</span>{Array.from({ length: rows }, (_, i) => <i key={i} style={{ '--i': i } as CSSProperties} />)}</div>
)

/** The round button that finishes a task. */
export function Tick({ done, label, onClick, disabled }: { done: boolean; label: string; onClick: () => void; disabled?: boolean }) {
  return <button type="button" className="tick-button" aria-label={label} aria-pressed={done} disabled={disabled} onClick={onClick}><Check size={13} strokeWidth={3} aria-hidden="true" /></button>
}
