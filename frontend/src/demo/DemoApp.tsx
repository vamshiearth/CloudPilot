import Shell from '../app/Shell'
import { DemoServer } from './server'

export type DemoWindow = Window & { cloudpilotDemo?: DemoServer }

const parent = window.parent as DemoWindow
const personId = Number(new URLSearchParams(window.location.search).get('as') ?? 1)
const server = parent.cloudpilotDemo ?? new DemoServer()
if (!parent.cloudpilotDemo) server.start()
const realFetch = window.fetch.bind(window)

/** Inside the demo, calls to the API go to the stand-in instead of the network. */
function answerInBrowser(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  const { pathname, search, origin } = new URL(url, window.location.href)
  if (origin !== window.location.origin || !pathname.startsWith('/api/')) return realFetch(input, init)
  const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
  return server.handle(init?.method ?? 'GET', pathname + search, body, personId)
}

window.fetch = answerInBrowser

/** The real app, signed in as one of the made-up people. */
export default function DemoApp() {
  const person = server.person(personId)
  return (
    <Shell
      demo
      token="demo"
      user={{
        id: person.id, email: person.email, firstName: person.firstName, lastName: person.lastName,
        status: 'ACTIVE', tenantId: person.tenantId, tenantName: null,
      }}
      onSignOut={() => {}}
      onSignedIn={() => {}}
    />
  )
}
