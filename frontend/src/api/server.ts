const CHECK_EVERY_MS = 3_000
const GIVE_UP_AFTER_MS = 4 * 60_000
const SAY_SO_AFTER_MS = 1_500

/** Free hosting puts the server to sleep. Until it is up, requests get an empty reply, a gateway error or the host's own waiting page. */
async function isAwake(): Promise<boolean> {
  try {
    const response = await fetch('/api/health', {
      cache: 'no-store',
      signal: AbortSignal.timeout(25_000),
    })
    const body = (await response.text()).trim()
    return response.ok && body !== '' && !body.startsWith('<')
  } catch {
    return false
  }
}

/** Starts waking the server early, while the visitor is still reading. */
export function wakeServer() {
  void isAwake()
}

/**
 * Resolves once the server answers. Call it before sending a form: a form that is sent to a
 * sleeping server may be lost, or may be carried out twice if it is sent again.
 */
export async function waitForServer(onWaiting: () => void = () => {}): Promise<void> {
  const giveUpAt = Date.now() + GIVE_UP_AFTER_MS
  const notice = setTimeout(onWaiting, SAY_SO_AFTER_MS)

  try {
    while (!(await isAwake())) {
      onWaiting()
      if (Date.now() > giveUpAt) {
        throw new Error('The server did not start. Please try again in a few minutes.')
      }
      await new Promise((resolve) => setTimeout(resolve, CHECK_EVERY_MS))
    }
  } finally {
    clearTimeout(notice)
  }
}

/** Reads a JSON reply. Anything else becomes a message a person can act on. */
export async function readJson(response: Response) {
  const body = await response.text()
  try {
    return JSON.parse(body)
  } catch {
    throw new Error('The server did not answer properly. Please try again in a moment.')
  }
}

export const WAKING_MESSAGE =
  'Waking up the server. After a quiet period this can take a minute or two.'
