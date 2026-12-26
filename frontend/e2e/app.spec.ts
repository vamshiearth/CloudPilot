import { expect, test, type Page } from '@playwright/test'
import { DemoServer } from '../src/demo/server'

// The real app at its real addresses. Its calls go to the demo's stand-in, which follows the server's rules.

const ROSA = 1 // owner on Starter
const DMITRI = 2 // member
const OWEN = 4 // owner on Free, with all 3 projects used
const IRIS = 5 // owner of a company on its first day

test.use({ contextOptions: { reducedMotion: 'reduce' } })

type Answer = { status: number; json?: unknown }

async function enter(page: Page, person: number, path = '/', answer: (method: string, path: string) => Answer | undefined = () => undefined) {
  const server = new DemoServer({ step: 5 })
  server.start()
  page.on('close', () => server.stop())
  await page.route('**/api/**', async (route) => {
    const request = route.request()
    const { pathname, search } = new URL(request.url())
    const own = answer(request.method(), pathname)
    if (own) return route.fulfill(own.json === undefined ? { status: own.status, body: '' } : { status: own.status, json: own.json })
    const reply = await server.handle(request.method(), pathname + search, request.postDataJSON(), person)
    await route.fulfill({ status: reply.status, contentType: reply.headers.get('Content-Type') ?? undefined, body: reply.status === 204 ? undefined : await reply.text() })
  })
  await page.addInitScript(() => { if (!sessionStorage.getItem('left')) localStorage.setItem('cloudpilot_token', 'test') })
  await page.goto(path)
}

const menu = (page: Page, name: string) => page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name })
const said = (page: Page) => page.locator('.said')

test('a new company gets first steps, and a ready-made project fills the board', async ({ page }) => {
  await enter(page, IRIS)
  await expect(page.getByRole('heading', { name: 'Set up Marlow Studio' })).toBeVisible()
  await expect(page.getByText('0/5')).toBeVisible()

  await page.getByRole('button', { name: /Website launch/ }).click()
  await expect(page.getByLabel('Project name')).toHaveValue('Website launch')
  await page.getByRole('button', { name: 'Create project' }).click()

  await expect(page.getByRole('heading', { name: 'Website launch', level: 1 })).toBeVisible()
  await expect(page).toHaveURL(/\/projects\/\d+$/)
  await expect(page.locator('.task')).toHaveCount(6)

  await menu(page, 'Home').click()
  await expect(page.getByText('2/5')).toBeVisible()
  await page.getByRole('button', { name: 'Finish “Write the words for every page”' }).click()
  await expect(page.getByText('3/5')).toBeVisible()
  await said(page).getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByText('2/5')).toBeVisible()
})

test('every screen keeps its place after a reload and with the back button', async ({ page }) => {
  await enter(page, ROSA)
  await menu(page, 'Projects').click()
  await page.getByRole('button', { name: 'Warehouse scanners' }).click()
  await expect(page).toHaveURL(/\/projects\/2$/)
  await expect(page).toHaveTitle('Warehouse scanners · CloudPilot')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Warehouse scanners', level: 1 })).toBeVisible()
  await menu(page, 'Costs').click()
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Warehouse scanners', level: 1 })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Projects', level: 1 })).toBeVisible()
})

test('an address your role does not include opens Home', async ({ page }) => {
  await enter(page, DMITRI, '/costs')
  await expect(page.getByRole('heading', { name: /Dmitri/ })).toBeVisible()
  await expect(menu(page, 'Costs')).toHaveCount(0)
})

test('a link to a task opens it, also after signing in first', async ({ page }) => {
  let signedIn = false
  await enter(page, ROSA, '/tasks/4', (_method, path) => {
    if (path === '/api/auth/login') { signedIn = true; return { status: 200, json: { token: 'fresh', id: ROSA, email: 'rosa@tidewater.example', firstName: 'Rosa', lastName: 'Ibarra', status: 'ACTIVE', tenantId: 1, tenantName: 'Tidewater Outfitters' } } }
    return signedIn || path === '/api/health' ? undefined : { status: 401, json: { message: 'no' } }
  })
  await expect(page.getByText('Your sign-in ran out.')).toBeVisible()
  await page.getByLabel('Email').fill('rosa@tidewater.example')
  await page.getByLabel('Password').fill('not-a-real-password')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Task' }).getByLabel('Title')).toHaveValue('Write the size guide')
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(/\/tasks$/)
})

test('a sign-in that runs out does not cost a half-written form', async ({ page }) => {
  let over = false
  await enter(page, ROSA, '/projects', (_method, path) => {
    if (path === '/api/auth/login') { over = false; return { status: 200, json: { token: 'fresh', id: ROSA, email: 'rosa@tidewater.example', firstName: 'Rosa', lastName: 'Ibarra', status: 'ACTIVE', tenantId: 1, tenantName: 'Tidewater Outfitters' } } }
    return over && path !== '/api/health' ? { status: 401, json: { message: 'no' } } : undefined
  })
  await page.getByRole('button', { name: 'New project' }).click()
  await page.getByLabel('Project name').fill('Written before the hour was over')
  over = true
  await page.getByRole('button', { name: 'Create project' }).click()
  const again = page.getByRole('dialog', { name: 'Sign in again' })
  await again.getByLabel('Password').fill('not-a-real-password')
  await again.getByRole('button', { name: 'Sign in' }).click()
  await expect(again).toBeHidden()
  await expect(page.getByLabel('Project name')).toHaveValue('Written before the hour was over')
  await page.getByRole('button', { name: 'Create project' }).click()
  await expect(page.getByRole('heading', { name: 'Written before the hour was over', level: 1 })).toBeVisible()
})

test('someone in two companies can switch between them', async ({ page }) => {
  let company = 1
  await enter(page, ROSA, '/', (_method, path) => {
    if (path === '/api/auth/companies') return { status: 200, json: [{ id: 1, name: 'Tidewater Outfitters', role: 'OWNER' }, { id: 9, name: 'Second Shop', role: 'MEMBER' }] }
    if (path === '/api/auth/company') { company = 9; return { status: 200, json: { token: 'second', id: ROSA, email: 'rosa@tidewater.example', firstName: 'Rosa', lastName: 'Ibarra', status: 'ACTIVE', tenantId: 9, tenantName: 'Second Shop' } } }
    if (path === '/api/tenants/current' && company === 9) return { status: 200, json: { id: 9, name: 'Second Shop', slug: 'second-shop', status: 'ACTIVE' } }
  })
  await page.getByRole('button', { name: /company menu/ }).click()
  await page.getByRole('menuitemradio', { name: /Second Shop/ }).click()
  await expect(page.getByRole('button', { name: /Second Shop.*company menu/ })).toBeVisible()
})

test('tasks can be given to someone, filtered, added in place and moved back', async ({ page }) => {
  await enter(page, ROSA, '/projects/1')
  await page.getByRole('button', { name: 'Send the catalogue to print', exact: true }).click()
  await page.getByLabel('Who').selectOption({ label: 'Hana Okafor' })
  await page.getByRole('button', { name: 'Save changes' }).click()
  await page.getByRole('combobox', { name: 'Person' }).selectOption({ label: 'Hana Okafor' })
  await expect(page.locator('.task')).toHaveCount(1)
  await page.getByRole('button', { name: 'Clear' }).click()

  const doing = page.getByRole('region', { name: 'In progress' })
  await doing.getByRole('button', { name: 'Add a task' }).click()
  await page.getByLabel('New task in In progress').fill('Proof the cover')
  await page.keyboard.press('Enter')
  await expect(doing.getByRole('button', { name: 'Proof the cover', exact: true })).toBeVisible()
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'Move “Proof the cover” to Done' }).click()
  await expect(page.getByRole('region', { name: 'Done' }).getByRole('button', { name: 'Proof the cover', exact: true })).toBeVisible()
  await said(page).getByRole('button', { name: 'Undo' }).click()
  await expect(doing.getByRole('button', { name: 'Proof the cover', exact: true })).toBeVisible()
})

test('a change the server refuses goes back to how it was', async ({ page }) => {
  await enter(page, ROSA, '/tasks', (method, path) => (method === 'PUT' && path.startsWith('/api/tasks/') ? { status: 500, json: { status: 500 } } : undefined))
  await page.getByRole('button', { name: 'Move “Check prices with finance” to In progress' }).click()
  await expect(said(page)).toContainText('The task was not saved.')
  await expect(page.getByRole('region', { name: 'To do' }).getByRole('button', { name: 'Check prices with finance', exact: true })).toBeVisible()
})

test('the calendar moves a task to another day', async ({ page }) => {
  await enter(page, ROSA, '/tasks')
  await page.getByRole('radio', { name: 'Calendar' }).click()
  const task = page.locator('.days').getByRole('button', { name: 'Check prices with finance' })
  const to = page.locator('.days > li').nth(0)
  await expect(task).toBeVisible()
  await expect(to.getByRole('button', { name: 'Check prices with finance' })).toHaveCount(0)
  await task.dragTo(to)
  await expect(to.getByRole('button', { name: 'Check prices with finance' })).toBeVisible()
  await page.reload()
  await expect(page.locator('.calendar')).toBeVisible()
})

test('a used-up plan says so before you fill in a form', async ({ page }) => {
  await enter(page, OWEN, '/projects')
  await page.getByRole('button', { name: 'New project' }).click()
  await expect(page.getByRole('dialog').getByText('All 3 projects on Free are used.')).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'See bigger plans' }).click()
  await expect(page.getByRole('heading', { name: 'Plan', level: 1 })).toBeVisible()
})

test('a project can be archived, and deleted together with its tasks', async ({ page }) => {
  await enter(page, ROSA, '/projects/3')
  await page.getByRole('combobox', { name: 'Project status' }).selectOption('ARCHIVED')
  await expect(said(page)).toContainText('Returns portal is archived')
  await menu(page, 'Tasks').click()
  await expect(page.getByRole('button', { name: 'Write the help page', exact: true })).toHaveCount(0)
  await menu(page, 'Projects').click()
  await expect(page.getByRole('button', { name: 'Returns portal' })).toHaveCount(0)
  await page.getByRole('radio', { name: /Archived/ }).click()
  await page.getByRole('button', { name: 'Returns portal' }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await page.getByRole('button', { name: 'Delete it with 4 tasks' }).click()
  await expect(page.getByRole('heading', { name: 'Projects', level: 1 })).toBeVisible()
  await expect(page.getByRole('radio', { name: /Archived/ })).toContainText('0')
})

test('search finds a task from the keyboard', async ({ page }) => {
  await enter(page, ROSA)
  await expect(page.getByRole('heading', { name: /Rosa/ })).toBeVisible()
  await expect(async () => {
    await page.keyboard.press('Control+k')
    await expect(page.getByRole('dialog', { name: 'Search' })).toBeVisible({ timeout: 500 })
  }).toPass()
  await page.keyboard.type('night shift')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Task' }).getByLabel('Title')).toHaveValue('Train the night shift')
})

test('an invitation can get a new link', async ({ page }) => {
  await enter(page, ROSA, '/team')
  await page.getByRole('button', { name: 'New link' }).click()
  await expect(page.getByLabel('Invitation link')).toHaveValue(/\/invite\//)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'New link' })).toHaveCount(1)
})

test('someone with an account joins with the password they have', async ({ page }) => {
  let sent = ''
  await page.route('**/api/health', (route) => route.fulfill({ status: 200, body: 'up' }))
  await page.route('**/api/invitations/**', (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { email: 'lena@tidewater.example', organizationName: 'Tidewater Outfitters', role: 'MEMBER', status: 'PENDING', expiresAt: '2030-01-01T00:00:00', hasAccount: true } })
    sent = route.request().postData() ?? ''
    return route.fulfill({ status: 204 })
  })
  await page.goto('/invite/abc')
  await expect(page.getByLabel('First name')).toHaveCount(0)
  await page.getByLabel('Password').fill('not-a-real-password')
  await page.getByRole('button', { name: 'Join the team' }).click()
  await expect(page.getByRole('heading', { name: 'You’re in Tidewater Outfitters' })).toBeVisible()
  expect(JSON.parse(sent).password).toBe('not-a-real-password')
})

test.describe('in New York, late in the evening', () => {
  test.use({ timezoneId: 'America/New_York' })
  test('days are the ones on the wall, not the server’s', async ({ page }) => {
    // 9:30 in the evening on December 25 is already December 26 for the server.
    await page.clock.setFixedTime(new Date('2026-12-26T02:30:00Z'))
    const at = '2026-12-26T02:20:11.123456'
    await enter(page, ROSA, '/projects/77', (_method, path) => {
      if (path === '/api/projects') return { status: 200, json: [{ id: 77, name: 'Evening work', description: null, status: 'ACTIVE', createdBy: 1, createdByEmail: 'rosa@tidewater.example', createdAt: at, updatedAt: at }] }
      if (path === '/api/tasks') return { status: 200, json: [{ id: 1, projectId: 77, title: 'Due today', description: null, status: 'TODO', priority: 'LOW', assignedTo: null, assignedToName: null, createdBy: 1, createdByName: 'Rosa Ibarra', createdByEmail: 'rosa@tidewater.example', dueDate: '2026-12-25T00:00:00', createdAt: at, updatedAt: at }] }
    })
    await expect(page.locator('.facts')).toContainText('Dec 25 by Rosa')
    await expect(page.locator('.task')).toContainText('Today')
  })
})
