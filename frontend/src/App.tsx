import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { LogIn, RefreshCw, X } from 'lucide-react'
import Dashboard from './Dashboard'
import InviteAcceptancePage from './InviteAcceptancePage'
import RegisterPage from './RegisterPage'
import './App.css'
import LandingPage from './LandingPage'
import { readJson, waitForServer, wakeServer, WAKING_MESSAGE } from './api/server'

type User = {
  id: number
  email: string
  firstName: string
  lastName: string
  status: string
  tenantId: number | null
  tenantName: string | null
}

type LoginResponse = User & {
  token: string
}

function App() {
  const inviteMatch = window.location.pathname.match(/^\/invite\/([^/]+)$/)
  const invitationToken = inviteMatch
    ? decodeURIComponent(inviteMatch[1])
    : null

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login')
  const [showAuth, setShowAuth] = useState(window.location.pathname === '/login')
  const [loginNotice, setLoginNotice] = useState('')
  const [token, setToken] = useState<string | null>(
    localStorage.getItem('cloudpilot_token'),
  )
  const [user, setUser] = useState<User | null>(null)
  const [error, setError] = useState('')
  const [sessionError, setSessionError] = useState('')
  const [loading, setLoading] = useState(false)
  const [waking, setWaking] = useState(false)
  const [checkingSession, setCheckingSession] = useState(true)
  const [sessionRetry, setSessionRetry] = useState(0)

  useEffect(() => {
    async function restoreSession() {
      if (invitationToken) {
        setCheckingSession(false)
        return
      }

      if (!token) {
        wakeServer()
        setCheckingSession(false)
        return
      }

      try {
        await waitForServer(() => setWaking(true))
        const response = await fetch('/api/auth/me', {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        })

        if (response.status === 401 || response.status === 403) {
          localStorage.removeItem('cloudpilot_token')
          setToken(null)
          setUser(null)
          return
        }

        if (!response.ok) {
          throw new Error(`Authentication service temporarily unavailable (${response.status})`)
        }

        const userData: User = await readJson(response)
        setUser(userData)
        setSessionError('')
      } catch (error) {
        console.error('Unable to restore session', error)
        setSessionError(
          error instanceof Error
            ? error.message
            : 'Authentication service temporarily unavailable',
        )
        setUser(null)
      } finally {
        setWaking(false)
        setCheckingSession(false)
      }
    }

    restoreSession()
  }, [token, invitationToken, sessionRetry])

  useEffect(() => {
    function handleBrowserBack() {
      setShowAuth(window.location.pathname === '/login')
      if (window.location.pathname === '/') {
        setAuthMode('login')
      }
    }

    window.addEventListener('popstate', handleBrowserBack)
    return () => window.removeEventListener('popstate', handleBrowserBack)
  }, [])

  function openAuth(mode: 'login' | 'register') {
    setAuthMode(mode)
    setShowAuth(true)
  }

  function closeAuth() {
    setShowAuth(false)
    setAuthMode('login')
    setError('')
    setLoginNotice('')
    if (window.location.pathname === '/login') {
      window.history.replaceState({ page: 'home' }, '', '/')
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setLoading(true)

    try {
      await waitForServer(() => setWaking(true))
      setWaking(false)
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password }),
      })

      const data = await readJson(response)

      if (!response.ok) {
        throw new Error(data.message || 'Login failed')
      }

      const loginData = data as LoginResponse
      localStorage.setItem('cloudpilot_token', loginData.token)
      setToken(loginData.token)
      setUser({
        id: loginData.id,
        email: loginData.email,
        firstName: loginData.firstName,
        lastName: loginData.lastName,
        status: loginData.status,
        tenantId: loginData.tenantId,
        tenantName: loginData.tenantName,
      })
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Something went wrong')
    } finally {
      setWaking(false)
      setLoading(false)
    }
  }

  function handleLogout() {
    localStorage.removeItem('cloudpilot_token')
    setToken(null)
    setUser(null)
    setPassword('')
  }

  if (checkingSession) {
    return (
      <div className="login-page">
        <p role="status">{waking ? WAKING_MESSAGE : 'Loading CloudPilot...'}</p>
      </div>
    )
  }

  if (token && sessionError) {
    return (
      <div className="login-page">
        <div className="login-card">
          <h2>CloudPilot is temporarily unavailable</h2>
          <p className="error-message">{sessionError}</p>
          <button type="button" onClick={() => {
            setCheckingSession(true)
            setSessionRetry((retry) => retry + 1)
          }}>
            <RefreshCw size={16} aria-hidden="true" />
            Retry
          </button>
        </div>
      </div>
    )
  }

  if (invitationToken) {
    return <InviteAcceptancePage token={invitationToken} />
  }

  if (token && user) {
    return <Dashboard user={user} token={token} onLogout={handleLogout} />
  }

  if (authMode === 'register') {
    return (
      <RegisterPage
        onClose={closeAuth}
        onBackToLogin={() => {
          setAuthMode('login')
          setLoginNotice('')
        }}
        onRegistered={(registeredEmail) => {
          setEmail(registeredEmail)
          setPassword('')
          setAuthMode('login')
          setLoginNotice('Account created successfully. Please sign in.')
        }}
      />
    )
  }

  if (!showAuth) {
    return (
      <LandingPage
        onSignIn={() => openAuth('login')}
        onGetStarted={() => openAuth('register')}
      />
    )
  }
  return (
    <div className="login-page auth-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) closeAuth()
    }}>
      <div className="login-card">
        <div className="auth-card-header">
          <div className="brand">
            <div className="brand-icon">☁</div>
            <h1>CloudPilot</h1>
          </div>
          <button className="card-close" type="button" aria-label="Close sign in" onClick={closeAuth}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <h2>Welcome back</h2>

        <p className="subtitle">Sign in to manage your projects and tasks.</p>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
              required
            />
          </div>

          {loginNotice && <p className="success-message">{loginNotice}</p>}

          {waking && <p className="waking-message" role="status">{WAKING_MESSAGE}</p>}

          {error && <p className="error-message" role="alert">{error}</p>}

          <button type="submit" disabled={loading}>
            <LogIn size={16} aria-hidden="true" />
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <p className="register-text">
          Don&apos;t have an account?{' '}
          <button
            type="button"
            className="auth-link-button"
            onClick={() => {
              setError('')
              setLoginNotice('')
              setAuthMode('register')
            }}
          >
            Create account
          </button>
        </p>
      </div>
    </div>
  )
}

export default App
