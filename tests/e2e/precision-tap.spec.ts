import { expect, test, type Locator, type Page } from '@playwright/test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const field = (page: Page) => page.getByRole('group', { name: 'Precision play area' })
const target = (page: Page) => field(page).getByRole('button', { name: /^Target [1-9]$/ })
const live = (page: Page) => page.getByLabel('Live statistics').getByRole('definition')
const result = (page: Page) => page.getByRole('region', { name: 'Final results' })

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-03-10T10:00:00Z') })
})

test('keeps the ready action inside the panel at a short desktop height', async ({ page }) => {
  await page.goto('/#/precision-tap')

  const panel = page.locator('.tap-intro')
  const start = button(page, 'Start challenge')
  await expect(start).toBeVisible()
  for (const viewport of [{ width: 1280, height: 590 }, { width: 320, height: 568 }]) {
    await page.setViewportSize(viewport)
    const [panelBounds, startBounds] = await Promise.all([panel.boundingBox(), start.boundingBox()])
    if (!panelBounds || !startBounds) throw new Error('Missing ready panel or start action')
    expect(startBounds.y + startBounds.height).toBeLessThanOrEqual(panelBounds.y + panelBounds.height)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
})

async function begin(page: Page) {
  const start = button(page, 'Start challenge')
  await expect(start).toBeVisible()
  // Let the ready screen render before freezing the clock.
  await page.clock.pauseAt(new Date('2026-03-10T10:01:00Z'))
  await start.click()
  await expect(field(page)).toBeFocused()
  await expect(field(page)).toContainText('Get ready3')
  await expect(live(page)).toHaveText(['0', '0', '—', '0'])
}

async function shoot(locator: Locator, touch: boolean, position?: { x: number; y: number }) {
  const options = position ? { position } : {}
  if (touch) await locator.tap(options)
  else await locator.click(options)
}

async function checkBounds(page: Page, diameter: number) {
  const range = await field(page).boundingBox()
  const circle = await target(page).boundingBox()
  if (!range || !circle) throw new Error('Missing field or target')
  expect(circle.width).toBe(diameter)
  expect(circle.height).toBe(diameter)
  expect(circle.x).toBeGreaterThan(range.x)
  expect(circle.y).toBeGreaterThan(range.y)
  expect(circle.x + circle.width).toBeLessThan(range.x + range.width)
  expect(circle.y + circle.height).toBeLessThan(range.y + range.height)
}

test('hits all 30 targets with pointer or touch, grades the run and saves one local score', async ({ page, isMobile }) => {
  test.setTimeout(60_000)
  await page.addInitScript(() => {
    // Repeatable samples covering different positions. The browser must hit each circle.
    let i = 0
    Math.random = () => ((i++ * 7) % 31) / 31
  })
  await page.goto('/')
  await page.getByRole('link', { name: 'Play Precision Tap' }).click()
  await expect(page).toHaveURL(/#\/precision-tap$/)
  await expect(page).toHaveTitle('Precision Tap · C9 Reaction Rush')
  await button(page, 'How to play').click()
  await expect(page.getByRole('dialog')).toContainText('24 seconds')
  await page.keyboard.press('Escape')
  await begin(page)
  await page.clock.runFor(3000)
  await expect(field(page)).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('timer')).toHaveText('24.0 s')
  let elapsed = 0
  let previous = ''
  for (let i = 0; i < 30; i++) {
    const end = i < 8 ? (i + 1) * 1000 : i < 18 ? 8000 + (i - 7) * 800 : 16000 + Math.round((i - 17) * 8000 / 12)
    const digit = await target(page).innerText()
    expect(digit).not.toBe(previous)
    previous = digit
    await checkBounds(page, i < 8 ? 88 : i < 18 ? 76 : 64)
    await page.clock.runFor(150)
    await shoot(target(page), isMobile)
    await expect(target(page)).toHaveCount(0)
    if (i === 4) {
      await expect(page.getByText('Hit +180', { exact: true }).last()).toBeVisible()
      await expect(live(page)).toHaveText(['5', '0', '100%', '5'])
      await expect(page.getByText('500 / 3,000', { exact: true })).toBeVisible()
    }
    await page.clock.runFor(end - elapsed - 150)
    elapsed = end
  }
  await expect(result(page)).toContainText('3,000 / 3,000')
  await expect(result(page)).toContainText('GradeS')
  await expect(result(page).getByRole('definition')).toHaveText(['30', '0', '100%', '30'])
  const stages = page.getByRole('region', { name: 'Stage breakdown' })
  for (const count of [8, 10, 12]) await expect(stages).toContainText(count + ' / ' + count + ' hits')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await button(page, 'Play again').click()
  await expect(live(page)).toHaveText(['0', '0', '—', '0'])
  await expect(page.getByRole('timer')).toHaveText('24.0 s')
  await expect(result(page)).toHaveCount(0)
  await page.clock.runFor(3500)
  await page.clock.resume()
  await page.reload()
  await expect(button(page, 'Start challenge')).toBeVisible()
  await page.getByRole('link', { name: 'Leaderboard' }).click()
  await expect(page.getByRole('heading', { name: 'No scores yet' })).toBeVisible()
  await button(page, 'Precision Tap').click()
  const history = page.getByRole('table', { name: 'Precision Tap results' })
  await expect(history.getByRole('row')).toHaveCount(2)
  await expect(history.getByRole('cell', { name: '3,000' })).toBeVisible()
})

test('handles keyboard, outside contact, duplicate shots, retries, expiration and resizing', async ({ page, isMobile }) => {
  await page.addInitScript(() => { Math.random = () => 0.5 })
  await page.goto('/#/precision-tap')
  await begin(page)
  await page.keyboard.press('5')
  await shoot(field(page), isMobile)
  await page.clock.runFor(3000)
  await expect(target(page)).toHaveAccessibleName('Target 5')
  await page.keyboard.press('5')
  await page.keyboard.press('5')
  await shoot(field(page), isMobile)
  await expect(live(page)).toHaveText(['1', '0', '100%', '1'])
  await page.clock.runFor(1000)
  await expect(target(page)).toHaveAccessibleName('Target 6')
  await shoot(field(page), isMobile, { x: 20, y: 20 })
  await expect(live(page)).toHaveText(['1', '1', '50%', '0'])
  await expect(page.getByText('60 / 3,000', { exact: true })).toBeVisible()
  await button(page, 'Retry').click()
  await expect(live(page)).toHaveText(['0', '0', '—', '0'])
  await expect(field(page)).toBeFocused()
  await page.clock.runFor(3000)
  await page.keyboard.press('5')
  await page.clock.runFor(1000)
  await page.keyboard.press('2')
  await page.clock.runFor(2000)
  await expect(page.getByText('Expired', { exact: true })).toBeVisible()
  await expect(live(page)).toHaveText(['1', '2', '33%', '0'])
  for (const viewport of [{ width: 844, height: 390 }, { width: 320, height: 568 }]) {
    await page.setViewportSize(viewport)
    await expect(field(page)).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('timer')).toBeInViewport()
    await checkBounds(page, 88)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
  await page.clock.runFor(20_999)
  await expect(target(page)).toBeVisible()
  await expect(result(page)).toHaveCount(0)
  await page.clock.runFor(1)
  await expect(result(page)).toContainText('41 / 3,000')
  await expect(result(page).getByRole('definition')).toHaveText(['1', '29', '3%', '1'])
  await expect(page.getByText('Off target 1', { exact: true })).toBeVisible()
  await expect(page.getByText('Expired 28', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Return to arcade' }).click()
  await expect(page.getByRole('link', { name: 'Play Precision Tap' })).toBeVisible()
})

test('loads the unvisited game offline, completes it and reads the saved score after an offline reload', async ({ page, context, isMobile }) => {
  await page.goto('/#/settings')
  await expect(page.getByText('Ready for offline use')).toBeVisible({ timeout: 15_000 })
  await context.setOffline(true)
  const navigation = await page.goto('/?offline=precision#/precision-tap')
  expect(navigation?.fromServiceWorker()).toBe(true)
  await expect(page.getByText('Offline', { exact: true })).toBeVisible()
  await begin(page)
  await page.clock.runFor(3000)
  await shoot(target(page), isMobile)
  await page.clock.runFor(24_000)
  await expect(result(page)).toContainText('41 / 3,000')
  await page.getByRole('link', { name: 'Saved to local leaderboard' }).click()
  await expect(button(page, 'Precision Tap')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('link', { name: 'View 41 point Precision Tap result' })).toBeVisible()
  await page.clock.resume()
  const response = await page.reload()
  expect(response?.fromServiceWorker()).toBe(true)
  await expect(button(page, 'Precision Tap')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('link', { name: 'View 41 point Precision Tap result' })).toBeVisible()
  await page.getByRole('link', { name: 'Leaderboard', exact: true }).click()
  await expect(button(page, 'Reaction Test')).toHaveAttribute('aria-pressed', 'true')
})
