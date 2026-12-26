import { expect, test, type Page } from '@playwright/test'

// The front page runs the app on a stand-in server, so none of this needs the real one.
test.use({ contextOptions: { reducedMotion: 'reduce' } })
test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort())
  await page.goto('/')
  await page.locator('#try').scrollIntoViewIfNeeded()
})

const app = (page: Page) => page.frameLocator('.screen iframe')
const part = (page: Page, name: string) => page.getByRole('switch', { name })
const message = (page: Page) => page.locator('#reliability [role=status]')
const history = (page: Page) => app(page).locator('.event')

async function openPage(page: Page, name: string) {
  await app(page).getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name }).click()
}

async function addProject(page: Page, name: string) {
  await openPage(page, 'Projects')
  await app(page).getByRole('button', { name: 'New project' }).click()
  await app(page).getByLabel('Project name').fill(name)
  await app(page).getByRole('button', { name: 'Create project' }).click()
}

test('a project saves while the message queue is off, and its history arrives afterwards', async ({ page }) => {
  await part(page, 'Message queue').click()
  await expect(message(page)).toContainText('it still works')
  await addProject(page, 'Saved without the queue')
  await expect(app(page).getByRole('heading', { name: 'Saved without the queue' })).toBeVisible()

  await openPage(page, 'Activity')
  await expect(history(page).first()).toBeVisible()
  await expect(history(page).filter({ hasText: 'Saved without the queue' })).toHaveCount(0)

  await part(page, 'Message queue').click()
  await expect(message(page)).toHaveText('All history has arrived. Nothing was lost.', { timeout: 15_000 })
  await expect(history(page).first()).toContainText('Rosa created the project Saved without the queue', { timeout: 15_000 })
})

test('entries wait while the history service is off, then arrive in order', async ({ page }) => {
  await part(page, 'History service').click()
  await page.getByRole('button', { name: 'Save a project' }).click()
  await expect(message(page)).toHaveText('“Spring lookbook” is saved. Its history is waiting safely (1).')
  await page.getByRole('button', { name: 'Save a project' }).click()
  await expect(message(page)).toHaveText('“Gift card redesign” is saved. Its history is waiting safely (2).')

  await part(page, 'History service').click()
  await expect(message(page)).toHaveText('All history has arrived. Nothing was lost.', { timeout: 15_000 })
  await openPage(page, 'Activity')
  await expect(history(page).nth(0)).toContainText('Gift card redesign')
  await expect(history(page).nth(1)).toContainText('Spring lookbook')
})

test('without the database a save fails with a message and nothing is kept', async ({ page }) => {
  await openPage(page, 'Projects')
  await part(page, 'Database').click()
  await addProject(page, 'Never saved')
  await expect(app(page).getByRole('dialog').getByRole('alert')).toBeVisible()
  await app(page).getByRole('button', { name: 'Close' }).click()

  await part(page, 'Database').click()
  await openPage(page, 'Home')
  await openPage(page, 'Projects')
  await expect(app(page).getByRole('heading', { name: 'Returns portal' })).toBeVisible()
  await expect(app(page).getByRole('heading', { name: 'Never saved' })).toHaveCount(0)
})

test('roles, plan limits and company borders hold in the demo too', async ({ page }) => {
  await page.getByRole('radio', { name: 'Dmitri Vale' }).click()
  await openPage(page, 'Projects')
  await expect(app(page).getByRole('heading', { name: 'Returns portal' })).toBeVisible()
  await expect(app(page).getByRole('button', { name: 'New project' })).toHaveCount(0)
  await expect(app(page).getByRole('button', { name: 'Activity' })).toHaveCount(0)

  await page.getByRole('radio', { name: 'Owen Brandt' }).click()
  await addProject(page, 'One too many')
  await expect(app(page).getByText('Free plan allows a maximum of 3 projects.')).toBeVisible()
  await expect(app(page).getByRole('heading', { name: 'Returns portal' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Let Owen try to open it' }).click()
  await expect(page.locator('#privacy [role=status]')).toContainText('404: Project not found.')
})

test('a task moves across the board', async ({ page }) => {
  await openPage(page, 'Tasks')
  await app(page).getByRole('button', { name: 'Move “Check prices with finance” to In progress' }).click()
  await expect(app(page).getByRole('button', { name: 'Move “Check prices with finance” to Done' })).toBeVisible()
})

test('the app loads by itself once the server is back', async ({ page }) => {
  await part(page, 'Core API').click()
  await page.getByRole('radio', { name: 'Dmitri Vale' }).click()
  await expect(app(page).getByText('Trying again in a few seconds')).toBeVisible({ timeout: 15_000 })

  await part(page, 'Core API').click()
  await expect(app(page).getByRole('heading', { name: /Dmitri/ })).toBeVisible({ timeout: 10_000 })
  await expect(app(page).getByText('Trying again in a few seconds')).toBeHidden()
})

test('the budget and team sliders answer', async ({ page }) => {
  await page.getByLabel('Monthly budget').fill('250')
  await expect(page.locator('#costs [role=status]')).toContainText('Over budget by')
  await page.getByLabel('People on your team').fill('12')
  await expect(page.locator('.plans [data-fits=true] h3')).toHaveText('Pro')
})
