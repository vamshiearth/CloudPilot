import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { api, messageOf } from '../api/client'
import { readJson, waitForServer, WAKING_MESSAGE } from '../api/server'
import type { User } from '../types/workspace'
import { aRole } from './format'
import { Field, Logo, Notice } from './ui'
import './app.css'

/** The form on one side, the app on the other. */
export function AuthFrame({ title, note, onBack, children }: { title: string; note?: ReactNode; onBack?: () => void; children?: ReactNode }) {
  return (
    <main className="auth">
      <section>
        <header><Logo />{onBack && <button type="button" className="link" onClick={onBack}><ArrowLeft size={16} aria-hidden="true" />Back to the website</button>}</header>
        <div className="auth-form">
          <h1>{title}</h1>
          {note && <p className="auth-note">{note}</p>}
          {children}
        </div>
      </section>
      <div className="auth-view" aria-hidden="true"><img src="/img/app-home.webp" alt="" width="2048" height="1280" /></div>
    </main>
  )
}

/** Runs a form once the server is up, and turns a failure into a message. */
function useSubmit(send: () => Promise<void>) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [waking, setWaking] = useState(false)
  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      await waitForServer(() => setWaking(true))
      setWaking(false)
      await send()
    } catch (problem) {
      setError(messageOf(problem))
    } finally {
      setWaking(false)
      setBusy(false)
    }
  }
  const messages = <>{waking && <Notice tone="info">{WAKING_MESSAGE}</Notice>}{error && <Notice>{error}</Notice>}</>
  return { submit: (event: FormEvent) => void submit(event), busy, messages }
}

async function post(path: string, body: unknown, failed: string) {
  const response = await fetch(`/api${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const text = response.ok && response.status === 204 ? null : await readJson(response)
  if (!response.ok) throw new Error(text?.message || failed)
  return text
}

export type SignedIn = User & { token: string }

const LAST_COMPANY = 'cloudpilot_company'
export const rememberCompany = (id: number | null) => { if (id !== null) localStorage.setItem(LAST_COMPANY, String(id)) }

/** Someone in several companies comes back to the one they had open last. */
export async function signIn(email: string, password: string, company: number | null = Number(localStorage.getItem(LAST_COMPANY)) || null): Promise<SignedIn> {
  const signedIn: SignedIn = await post('/auth/login', { email, password }, 'You could not be signed in.')
  if (company === null || signedIn.tenantId === company) return signedIn
  // They may have left it since. Then the one the server picked is fine.
  return api<SignedIn>(signedIn.token, '/auth/company', { method: 'POST', body: { tenantId: company } }).catch(() => signedIn)
}

type SignInProps = { email: string; notice?: ReactNode; onSignedIn: (signedIn: SignedIn) => void; onCreate: () => void; onBack: () => void }

export function SignInPage({ email: known, notice, onSignedIn, onCreate, onBack }: SignInProps) {
  const [email, setEmail] = useState(known)
  const [password, setPassword] = useState('')
  const { submit, busy, messages } = useSubmit(async () => {
    onSignedIn(await signIn(email, password))
  })
  return (
    <AuthFrame title="Welcome back" note={<>New here? <button type="button" className="link" onClick={onCreate}>Create an account</button></>} onBack={onBack}>
      <form onSubmit={submit}>
        {notice && <Notice tone="good">{notice}</Notice>}
        <Field label="Email">{(id) => <input id={id} type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} autoFocus={!known} required />}</Field>
        <Field label="Password">{(id) => <input id={id} type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} autoFocus={Boolean(known)} required />}</Field>
        {messages}
        <button type="submit" className="button large" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </AuthFrame>
  )
}

export function CreateAccountPage({ onCreated, onSignIn, onBack }: { onCreated: (email: string) => void; onSignIn: () => void; onBack: () => void }) {
  const [form, setForm] = useState({ firstName: '', lastName: '', organizationName: '', email: '', password: '' })
  const set = (name: keyof typeof form) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [name]: event.target.value }))
  const { submit, busy, messages } = useSubmit(async () => {
    const { email } = await post('/auth/register', form, 'The account was not created.')
    onCreated(email)
  })
  return (
    <AuthFrame title="Create your workspace" note={<>Free for 3 people and 3 projects. Already have an account? <button type="button" className="link" onClick={onSignIn}>Sign in</button></>} onBack={onBack}>
      <form onSubmit={submit}>
        <div className="field-row">
          <Field label="First name">{(id) => <input id={id} autoComplete="given-name" value={form.firstName} onChange={set('firstName')} autoFocus required />}</Field>
          <Field label="Last name">{(id) => <input id={id} autoComplete="family-name" value={form.lastName} onChange={set('lastName')} required />}</Field>
        </div>
        <Field label="Company name">{(id) => <input id={id} autoComplete="organization" maxLength={255} value={form.organizationName} onChange={set('organizationName')} required />}</Field>
        <Field label="Email">{(id) => <input id={id} type="email" autoComplete="email" value={form.email} onChange={set('email')} required />}</Field>
        <Field label="Password" hint="At least 8 characters.">{(id) => <input id={id} type="password" autoComplete="new-password" minLength={8} maxLength={72} value={form.password} onChange={set('password')} required />}</Field>
        {messages}
        <button type="submit" className="button large" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
      </form>
    </AuthFrame>
  )
}

type Invitation = { email: string; organizationName: string; role: string; status: string; expiresAt: string; hasAccount: boolean }

export function InvitePage({ token }: { token: string }) {
  const [invitation, setInvitation] = useState<Invitation | null>(null)
  const [problem, setProblem] = useState('')
  const [joined, setJoined] = useState(false)
  const [form, setForm] = useState({ firstName: '', lastName: '', password: '' })
  const set = (name: keyof typeof form) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [name]: event.target.value }))
  const path = `/invitations/${encodeURIComponent(token)}`
  const home = () => window.location.assign('/login')

  useEffect(() => {
    async function load() {
      await waitForServer()
      const response = await fetch(`/api${path}`)
      const data = await readJson(response)
      if (!response.ok) throw new Error(data.message || 'The invitation could not be loaded.')
      setInvitation(data)
    }
    load().catch((error) => setProblem(messageOf(error)))
  }, [path])

  const { submit, busy, messages } = useSubmit(async () => {
    const response = await fetch(`/api${path}/accept`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
    if (!response.ok) {
      const data = await readJson(response).catch(() => null)
      throw new Error(data?.message || 'You could not be added to the team. Please try again in a moment.')
    }
    setJoined(true)
  })

  if (problem) return <AuthFrame title="This invitation doesn’t work" note={problem}><button type="button" className="button large" onClick={home}>Go to sign in</button></AuthFrame>
  if (!invitation) return <AuthFrame title="One moment" note="Looking up your invitation." />
  if (joined) return <AuthFrame title={`You’re in ${invitation.organizationName}`} note={`Sign in with ${invitation.email} to get started.`}><button type="button" className="button large" onClick={home}>Go to sign in</button></AuthFrame>

  return (
    <AuthFrame title={`Join ${invitation.organizationName}`} note={`You’re invited as ${aRole(invitation.role)}, with ${invitation.email}.${invitation.hasAccount ? ' You already have a CloudPilot account, so use its password.' : ''}`}>
      <form onSubmit={submit}>
        {!invitation.hasAccount && (
          <div className="field-row">
            <Field label="First name">{(id) => <input id={id} autoComplete="given-name" maxLength={255} value={form.firstName} onChange={set('firstName')} autoFocus required />}</Field>
            <Field label="Last name">{(id) => <input id={id} autoComplete="family-name" maxLength={255} value={form.lastName} onChange={set('lastName')} required />}</Field>
          </div>
        )}
        <Field label="Password" hint={invitation.hasAccount ? undefined : 'At least 8 characters.'}>{(id) => <input id={id} type="password" autoComplete={invitation.hasAccount ? 'current-password' : 'new-password'} minLength={8} maxLength={72} value={form.password} onChange={set('password')} autoFocus={invitation.hasAccount} required />}</Field>
        {messages}
        <button type="submit" className="button large" disabled={busy}>{busy ? 'Joining…' : 'Join the team'}</button>
      </form>
    </AuthFrame>
  )
}
