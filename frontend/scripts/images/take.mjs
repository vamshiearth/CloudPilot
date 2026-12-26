// Takes the pictures the front page uses: the real app with its demo data, and the glass cards.
// Needs the built page: npm run build && npm run preview, then in another window: npm run images
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const page = process.env.APP_URL ?? 'http://localhost:4173'
const out = fileURLToPath(new URL('../../public/img/', import.meta.url))
const cards = fileURLToPath(new URL('./cards.html', import.meta.url))
await mkdir(out, { recursive: true })

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })

// WebP straight from the browser, so no image tools are needed.
async function save(tab, name, clip, { scale, quality, seeThrough = false }) {
  const devtools = await tab.context().newCDPSession(tab)
  if (seeThrough) await devtools.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } })
  const { data } = await devtools.send('Page.captureScreenshot', { format: 'webp', quality, clip: { ...clip, scale }, captureBeyondViewport: true })
  await writeFile(`${out}${name}.webp`, Buffer.from(data, 'base64'))
}

const app = await browser.newPage({ viewport: { width: 1280, height: 800 } })
await app.clock.install({ time: new Date('2026-12-25T09:47:00') })
await app.goto(`${page}/demo/app?as=1`)
await app.clock.runFor(3_000)
for (const [name, button] of [['app-home', 'Home'], ['app-tasks', 'Tasks'], ['app-team', 'Team'], ['app-costs', 'Costs'], ['app-activity', 'Activity']]) {
  await app.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: button }).click()
  await app.clock.runFor(2_000)
  await app.mouse.move(1279, 799)
  await app.evaluate(() => document.activeElement?.blur())
  await app.waitForTimeout(300)
  await save(app, name, { x: 0, y: 0, width: 1280, height: 800 }, { scale: 1.6, quality: 88 })
}

const sheet = await browser.newPage({ viewport: { width: 900, height: 900 } })
await sheet.route('**/cards.html', (route) => route.fulfill({ path: cards, contentType: 'text/html' }))
await sheet.goto(`${page}/cards.html`)
await sheet.evaluate(() => document.fonts.load('500 20px "Host Grotesk"'))
await sheet.waitForTimeout(300)
const boxes = await sheet.$$eval('.card', (all) => all.map((card) => { const { x, y, width, height } = card.getBoundingClientRect(); return { id: card.id, x, y: y + window.scrollY, width, height } }))
for (const { id, ...clip } of boxes) await save(sheet, `card-${id}`, clip, { scale: 2, quality: 92, seeThrough: true })
// The still picture that shows while the 3D scene loads, or in its place when there is no WebGL.
for (const [name, width, height, scale] of [['film', 1600, 1000, 1], ['film-phone', 390, 844, 2]]) {
  const film = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale, reducedMotion: 'reduce' })
  await film.goto(page)
  await film.waitForSelector('.stage[data-live]', { timeout: 120_000 })
  await film.addStyleTag({ content: '.menu, .words, .marks { display: none !important }' })
  await film.waitForTimeout(3_000)
  await save(film, name, { x: 0, y: 0, width, height }, { scale, quality: 78 })
  await film.close()
}

await browser.close()
