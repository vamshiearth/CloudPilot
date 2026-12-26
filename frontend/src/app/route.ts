import { useCallback, useEffect, useState } from 'react'

export type Page = 'home' | 'projects' | 'tasks' | 'team' | 'costs' | 'activity' | 'plan' | 'settings'

/** One screen of the app. The id is a project on the projects page, and a task on the tasks page. */
export type Route = { page: Page; id?: number }

const PAGES: Page[] = ['projects', 'tasks', 'team', 'costs', 'activity', 'plan', 'settings']

export const pathOf = ({ page, id }: Route) => (page === 'home' ? '/' : id === undefined ? `/${page}` : `/${page}/${id}`)

/** The screen an address belongs to, or null for an address outside the app. */
export function routeAt(path: string): Route | null {
  if (path === '/') return { page: 'home' }
  const [, name, id] = path.match(/^\/([a-z]+)(?:\/(\d+))?\/?$/) ?? []
  const page = PAGES.find((known) => known === name)
  if (!page || (id !== undefined && page !== 'projects' && page !== 'tasks')) return null
  return { page, id: id === undefined ? undefined : Number(id) }
}

/**
 * Every screen has its own address, so reload, back and shared links work. The demo runs inside
 * the front page, where the address belongs to the page around it.
 */
export function useRoute(demo: boolean) {
  const [route, setRoute] = useState<Route>(() => (demo ? null : routeAt(window.location.pathname)) ?? { page: 'home' })

  useEffect(() => {
    if (demo) return
    const follow = () => setRoute(routeAt(window.location.pathname) ?? { page: 'home' })
    window.addEventListener('popstate', follow)
    return () => window.removeEventListener('popstate', follow)
  }, [demo])

  const go = useCallback((next: Route) => {
    if (!demo && pathOf(next) !== window.location.pathname) window.history.pushState(null, '', pathOf(next))
    setRoute(next)
  }, [demo])

  return [route, go] as const
}
