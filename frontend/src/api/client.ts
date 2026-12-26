import { readJson } from './server'

export class ApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** The app sets this. A sign-in lasts an hour, and any call can be the one that finds out it is over. */
export const session = { expired: () => {} }

/** One call to the API as the signed-in person. A refusal becomes an error with the server's own message. */
export async function api<T>(
  token: string,
  path: string,
  { method = 'GET', body, failed = 'Something went wrong. Please try again in a moment.' }: { method?: string; body?: unknown; failed?: string } = {},
): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (response.status === 401) {
    session.expired()
    throw new ApiError(401, 'Your sign-in has run out. Sign in again, then repeat this.')
  }
  if (response.status === 204) return undefined as T
  const data = await readJson(response)
  if (!response.ok) throw new ApiError(response.status, data?.message || failed)
  return data as T
}

export const messageOf = (error: unknown) => {
  // What browsers say when there is no connection at all: "Failed to fetch", "Load failed"
  if (error instanceof TypeError) return 'CloudPilot can’t reach its server. Check your connection and try again.'
  return error instanceof Error ? error.message : 'Something went wrong. Please try again in a moment.'
}
