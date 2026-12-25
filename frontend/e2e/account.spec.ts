import { expect, test, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'

const WAKING = /Waking up the server/

async function openSignIn(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Sign in' }).first().click()
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
}

async function submitSignIn(page: Page, email: string, password: string) {
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign In', exact: true }).click()
}

test('a new user can sign up, sign in and create a project @full-stack', async ({ page }) => {
  const email = `browser-${randomUUID()}@example.test`
  const password = randomUUID()

  await openSignIn(page)
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('First Name').fill('Browser')
  await page.getByLabel('Last Name').fill('Tester')
  await page.getByLabel('Organization Name').fill(`Test ${randomUUID().slice(0, 8)}`)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByLabel(/confirm password/i).fill(password)
  await page.getByRole('button', { name: 'Create Account', exact: true }).click()

  await expect(page.getByText('Account created successfully')).toBeVisible()
  await expect(page.getByLabel('Email')).toHaveValue(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign In', exact: true }).click()

  await expect(page.getByText('Browser Tester').first()).toBeVisible()
  await page.screenshot({ path: 'test-results/signed-in.png' })

  await page.getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Projects' }).click()
  await page.getByLabel('Project Name').fill('Made in a browser')
  await page.locator('form').getByRole('button').first().click()
  await expect(page.getByText('Made in a browser').first()).toBeVisible()
  await page.screenshot({ path: 'test-results/project-created.png' })

  // Still signed in after a reload.
  await page.reload()
  await expect(page.getByText('Browser Tester').first()).toBeVisible()
})

test('sign-in waits for a sleeping server, then goes through once', async ({ page }) => {
  let checks = 0
  let signIns = 0
  await page.route('**/api/health', (route) => {
    checks += 1
    // What free hosting returns while the server starts: nothing, then its own waiting page.
    if (checks <= 2) return route.fulfill({ status: 504, body: '' })
    if (checks === 3) return route.fulfill({ status: 200, contentType: 'text/html', body: '<html>loading</html>' })
    return route.fulfill({ status: 200, contentType: 'text/plain', body: 'CloudPilot backend is running' })
  })
  await page.route('**/api/auth/login', (route) => {
    signIns += 1
    return route.fulfill({ status: 401, json: { message: 'Invalid email or password' } })
  })

  await openSignIn(page)
  await submitSignIn(page, 'someone@example.test', 'not-a-real-password')

  await expect(page.getByText(WAKING)).toBeVisible()
  await page.screenshot({ path: 'test-results/waking-up.png' })
  expect(signIns).toBe(0)

  await expect(page.getByRole('alert')).toHaveText('Invalid email or password', { timeout: 20_000 })
  await expect(page.getByText(WAKING)).toBeHidden()
  expect(signIns).toBe(1)
})

test('an empty reply gives a readable message', async ({ page }) => {
  await page.route('**/api/health', (route) => route.fulfill({ status: 200, body: 'CloudPilot backend is running' }))
  await page.route('**/api/auth/login', (route) => route.fulfill({ status: 504, body: '' }))

  await openSignIn(page)
  await submitSignIn(page, 'someone@example.test', 'not-a-real-password')

  await expect(page.getByRole('alert')).toHaveText(
    'The server did not answer properly. Please try again in a moment.')
})
