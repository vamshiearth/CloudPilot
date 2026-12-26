import { lazy, Suspense, useEffect, useState } from 'react'
import { api } from './api/client'
import { waitForServer, wakeServer, WAKING_MESSAGE } from './api/server'
import { AuthFrame, CreateAccountPage, InvitePage, rememberCompany, SignInPage } from './app/AuthPages'
import type { SignedIn } from './app/AuthPages'
import { routeAt } from './app/route'
import Shell from './app/Shell'
import LandingPage from './landing/LandingPage'
import type { User } from './types/workspace'

const DemoApp = lazy(() => import('./demo/DemoApp'))
const TOKEN = 'cloudpilot_token'

type Screen = 'website' | 'signIn' | 'create'
const PATH: Record<Screen, string> = { website: '/', signIn: '/login', create: '/register' }
/** An address inside the app asks for a sign-in first, and opens after it. */
const screenAt = (path: string): Screen =>
  (Object.keys(PATH) as Screen[]).find((screen) => PATH[screen] === path) ?? (routeAt(path) ? 'signIn' : 'website')
const TITLE = document.title

/** The front page shows the app in a window of its own, at /demo/app. */
export default function App() {
  if (window.location.pathname === '/demo/app') return <Suspense fallback={null}><DemoApp /></Suspense>
  const invitation = window.location.pathname.match(/^\/invite\/([^/]+)$/)?.[1]
  return invitation ? <InvitePage token={decodeURIComponent(invitation)} /> : <CloudPilot />
}

function CloudPilot() {
  const [screen, setScreen] = useState(() => screenAt(window.location.pathname))
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN))
  const [user, setUser] = useState<User | null>(null)
  const [newEmail, setNewEmail] = useState('')
  const [waking, setWaking] = useState(false)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [ended, setEnded] = useState(false)

  // Stay signed in after a reload.
  useEffect(() => {
    if (user) return
    if (!token) return wakeServer()
    async function restore() {
      await waitForServer(() => setWaking(true))
      setWaking(false)
      const response = await fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } })
      if (response.status === 401 || response.status === 403) {
        // Back to this address after signing in again.
        setEnded(true)
        setScreen('signIn')
        return forget()
      }
      setUser(await api<User>(token!, '/auth/me'))
    }
    restore().catch((problem) => {
      setWaking(false)
      setError(problem instanceof Error ? problem.message : 'CloudPilot can’t be reached right now.')
    })
  }, [token, user, attempt])

  useEffect(() => {
    const follow = () => setScreen(screenAt(window.location.pathname))
    window.addEventListener('popstate', follow)
    return () => window.removeEventListener('popstate', follow)
  }, [])

  function go(next: Screen) {
    if (next !== screen) window.history.pushState(null, '', PATH[next])
    setScreen(next)
    window.scrollTo(0, 0)
  }

  function forget() {
    localStorage.removeItem(TOKEN)
    setToken(null)
    setUser(null)
    document.title = TITLE
  }

  function signOut() {
    forget()
    window.history.replaceState(null, '', '/')
    setScreen('website')
  }

  function enter({ token: fresh, ...signedIn }: SignedIn) {
    localStorage.setItem(TOKEN, fresh)
    rememberCompany(signedIn.tenantId)
    setNewEmail('')
    setUser(signedIn)
    setToken(fresh)
  }

  if (token && user) return <Shell key={user.tenantId} user={user} token={token} onSignOut={signOut} onSignedIn={enter} />
  if (token && error) {
    return (
      <AuthFrame title="CloudPilot can’t be reached" note={error}>
        <button type="button" className="button large" onClick={() => { setError(''); setAttempt((n) => n + 1) }}>Try again</button>
      </AuthFrame>
    )
  }
  if (token) return <AuthFrame title="One moment" note={waking ? WAKING_MESSAGE : 'Opening your workspace.'} />
  if (screen === 'signIn') {
    return (
      <SignInPage
        email={newEmail}
        notice={newEmail ? 'Your account is ready. Sign in to open your workspace.' : ended ? 'Your sign-in ran out. Sign in to carry on.' : undefined}
        onSignedIn={(signedIn) => {
          if (!routeAt(window.location.pathname)) window.history.replaceState(null, '', '/')
          enter(signedIn)
        }}
        onCreate={() => go('create')}
        onBack={() => go('website')}
      />
    )
  }
  if (screen === 'create') return <CreateAccountPage onCreated={(email) => { setNewEmail(email); go('signIn') }} onSignIn={() => go('signIn')} onBack={() => go('website')} />
  return <LandingPage onSignIn={() => go('signIn')} onStart={() => go('create')} />
}
