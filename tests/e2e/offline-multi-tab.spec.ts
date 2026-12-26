import { expect, test } from '@playwright/test'

const games = [
  { name: 'Reaction Test', route: '/#/reaction-test', start: 'Start challenge' },
  { name: 'Precision Tap', route: '/#/precision-tap', start: 'Start challenge' },
  { name: 'Memory Flash', route: '/#/memory-flash', start: 'Start challenge' },
  { name: 'Event Challenge', route: '/#/event-challenge', start: 'Start Challenge' },
] as const

test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => {
    const activateMessage = 'C9_REACTION_RUSH_ACTIVATE_UPDATE'
    const versionMessage = 'C9_REACTION_RUSH_GET_CACHE_VERSION'
    const versionResponse = 'C9_REACTION_RUSH_CACHE_VERSION'
    let controller: EventTarget & { state: ServiceWorkerState; postMessage: (data: unknown, ports?: MessagePort[]) => void }
    const registration: EventTarget & {
      active: typeof controller | null
      installing: typeof controller | null
      waiting: typeof controller | null
    } = Object.assign(new EventTarget(), { active: null, installing: null, waiting: null })
    const serviceWorker = Object.assign(new EventTarget(), { register: () => Promise.resolve(registration) })
    Object.defineProperty(serviceWorker, 'controller', { get: () => controller })
    const makeWorker = (state: ServiceWorkerState, version: string) => {
      const worker = Object.assign(new EventTarget(), {
        state,
        postMessage(data: unknown, ports: MessagePort[] = []) {
          if (typeof data !== 'object' || data === null || !('type' in data)) return
          if (data.type === versionMessage) {
            ports[0]?.postMessage({ type: versionResponse, version })
          } else if (data.type === activateMessage) {
            const count = Number(sessionStorage.getItem('activation-message-count') ?? '0') + 1
            sessionStorage.setItem('activation-message-count', String(count))
            worker.state = 'activated'
            registration.active = worker
            registration.waiting = null
            controller = worker
            worker.dispatchEvent(new Event('statechange'))
            serviceWorker.dispatchEvent(new Event('controllerchange'))
          }
        },
      })
      return worker
    }
    const active = makeWorker('activated', 'a1b2c3d4e5f60718')
    const waiting = makeWorker('installed', '1a2b3c4d5e6f7081')
    registration.active = active
    registration.installing = null
    registration.waiting = waiting
    controller = active
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: serviceWorker })
  })
})

for (const game of games) {
  test(`Update Now cannot activate while ${game.name} is active in another tab`, async ({ context }) => {
    test.skip(test.info().project.name !== 'desktop', 'Multi-tab coordination is verified in the desktop Chromium project.')

    const updateTab = await context.newPage()
    const gameTab = await context.newPage()
    try {
      await updateTab.goto('/#/')
      await expect(updateTab.getByRole('complementary', { name: 'New game version available' })).toBeVisible()
      await gameTab.goto(game.route)
      await gameTab.bringToFront()

      if (game.name === 'Event Challenge') {
        await gameTab.getByRole('button', { name: game.start }).click()
        await expect(gameTab.getByRole('heading', { name: /who's playing/i })).toBeVisible()
        await gameTab.getByLabel('Nickname (optional)').fill('Multi Tab Player')
        await gameTab.getByRole('button', { name: 'Continue' }).click()
        await gameTab.getByRole('button', { name: 'Start Reaction Test' }).click()
        await expect(gameTab.getByRole('button', { name: 'Reaction area' })).toContainText('Countdown')
      } else {
        await gameTab.getByLabel('Nickname (optional)').fill('Multi Tab Player')
        await gameTab.getByRole('button', { name: game.start, exact: true }).click()
        if (game.name === 'Reaction Test') {
          await expect(gameTab.getByRole('button', { name: 'Reaction area' })).toContainText('Countdown')
        } else if (game.name === 'Precision Tap') {
          await expect(gameTab.getByRole('group', { name: 'Precision play area' })).toBeVisible()
        } else {
          await expect(gameTab.getByRole('group', { name: 'Memory tiles' })).toBeVisible()
        }
      }

      await expect(gameTab.getByRole('complementary', { name: 'New game version available' })).toBeVisible()
      await expect(gameTab.evaluate(() => document.visibilityState)).resolves.toBe('visible')
      await updateTab.getByRole('button', { name: 'Update Now' }).click({ force: true })
      await expect.poll(() => updateTab.evaluate(() => sessionStorage.getItem('activation-message-count') ?? '0')).toBe('0')
      await expect(updateTab.getByText(/another tab has an active game/i)).toBeVisible()
      await expect(gameTab.evaluate(() => document.visibilityState)).resolves.toBe('visible')
      await expect(gameTab.locator('body')).not.toContainText('Run interrupted')

      await gameTab.close()
      const reloaded = updateTab.waitForEvent('load')
      await updateTab.getByRole('button', { name: 'Update Now' }).click({ force: true })
      await reloaded
      await expect.poll(() => updateTab.evaluate(() => sessionStorage.getItem('activation-message-count'))).toBe('1')
    } finally {
      await gameTab.close().catch(() => undefined)
      await updateTab.close().catch(() => undefined)
    }
  })
}

test('Settings shows the runtime app, build, and Service Worker versions', async ({ page }) => {
  test.skip(test.info().project.name !== 'desktop', 'Runtime version details are verified in the desktop Chromium project.')
  await page.goto('/#/settings')

  await expect(page.getByLabel('Version V1')).toBeVisible()
  const runtime = page.locator('.settings-runtime')
  await expect(runtime).toContainText('V1')
  await expect(runtime).toContainText('Active')
  await expect(runtime).toContainText('a1b2c3d4e5f60718')
  await expect(runtime).toContainText('Waiting')
  await expect(runtime).toContainText('1a2b3c4d5e6f7081')
  await expect(runtime).toContainText('Ready')
  const buildLine = await runtime.locator('.settings-runtime-item').filter({ hasText: 'Build ID' }).innerText()
  expect(buildLine.replace('Build ID', '').trim()).not.toMatch(/unknown|placeholder/i)
  expect(buildLine.replace('Build ID', '').trim()).not.toBe('')
})

test('Settings App Information remains readable from 320px through desktop widths', async ({ page }) => {
  test.skip(test.info().project.name !== 'desktop', 'Responsive Settings widths are checked in the desktop Chromium project.')
  await page.goto('/#/settings')
  const runtime = page.locator('.settings-runtime')

  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await expect(runtime).toBeVisible()
    const layout = await page.evaluate(() => {
      const panel = document.querySelector('.settings-runtime')
      const bounds = panel?.getBoundingClientRect()
      return {
        viewport: window.innerWidth,
        document: document.documentElement.scrollWidth,
        rightEdge: bounds ? bounds.right : Number.POSITIVE_INFINITY,
      }
    })
    expect(layout.document).toBeLessThanOrEqual(width)
    expect(layout.rightEdge).toBeLessThanOrEqual(width + 1)
    await expect(runtime).toContainText('Application version')
    await expect(runtime).toContainText('Offline readiness')
  }
})