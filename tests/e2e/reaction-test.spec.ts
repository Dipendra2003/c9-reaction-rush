import { expect, test, type Page } from '@playwright/test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const area = (page: Page) => button(page, 'Reaction area')
const history = (page: Page) => page.getByRole('list', { name: 'Round history' })

test.beforeEach(async ({ page }) => {
  // The midpoint wait is 2,750 ms. Let React load the route before freezing time.
  await page.clock.install({ time: new Date('2026-03-10T10:00:00Z') })
  await page.addInitScript(() => { Math.random = () => 0.5 })
})

async function startChallenge(page: Page) {
  const start = button(page, 'Start challenge')
  await expect(start).toBeVisible()
  await page.clock.pauseAt(new Date('2026-03-10T10:01:00Z'))
  await start.click()
  await expect(area(page)).toContainText('Countdown3')
}

async function openChallenge(page: Page) {
  await page.goto('/')
  await page.getByRole('link', { name: 'Play Reaction Test' }).click()
  await expect(page).toHaveURL(/#\/reaction-test$/)
  await expect(page.getByText('3s to respond')).toBeVisible()
  await startChallenge(page)
}

async function signal(page: Page) {
  await page.clock.runFor(3500)
  await expect(area(page)).toContainText('Wait…')
  await page.clock.runFor(2750)
  await expect(area(page)).toContainText('GO!')
}

test('scores five real responses and starts a clean retry without duplicating the score', async ({ page, isMobile }) => {
  await openChallenge(page)
  const times = [200, 250, 300, 150, 100]
  for (const [index, ms] of times.entries()) {
    if (index) await button(page, 'Next round').click()
    await signal(page)
    await page.clock.runFor(ms)
    if (index === 0) await page.keyboard.press('Space')
    else if (index === 3) await page.keyboard.press('Enter')
    else if (isMobile) await area(page).tap()
    else await area(page).click()
    if (index < 4) {
      await expect(page.getByRole('heading', { name: ms + ' ms' })).toBeVisible()
      await expect(history(page).getByRole('listitem').nth(index)).toContainText(ms + ' ms')
    }
  }

  const summary = page.getByRole('region', { name: 'Final results' })
  await expect(summary).toBeInViewport({ ratio: 0.9 })
  await expect(summary).toContainText('2,705 / 3,000')
  await expect(summary).toContainText('GradeS')
  await expect(summary).toContainText('Average time200 ms')
  await expect(summary).toContainText('Best time100 ms')
  await expect(summary).toContainText('Valid reactions5False starts0Missed0')
  const rows = page.getByRole('table').getByRole('row')
  await expect(rows).toHaveCount(6)
  await expect(rows.nth(5)).toContainText('5Valid100 ms+600')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

  await button(page, 'Retry challenge').click()
  await expect(area(page)).toContainText('Countdown3')
  await expect(summary).toHaveCount(0)
  await expect(history(page)).not.toContainText('ms')
  await expect(page.getByRole('definition')).toHaveText(['1 / 5', '0 / 3,000'])

  // An accidental refresh during the retry discards only the unfinished run.
  await page.clock.runFor(3550)
  await page.clock.resume()
  await page.reload()
  await expect(button(page, 'Start challenge')).toBeVisible()
  await page.getByRole('link', { name: 'Leaderboard' }).click()
  const scores = page.getByRole('table', { name: 'Reaction Test results' })
  await expect(scores.getByRole('row')).toHaveCount(2)
  await expect(scores.getByRole('cell', { name: '2,705' })).toBeVisible()
})

test('ignores countdown presses, catches early input, times out and cancels an active round', async ({ page, isMobile }) => {
  await openChallenge(page)
  await page.clock.runFor(3000)
  await expect(area(page)).toContainText('CountdownGO')
  await page.keyboard.press('Space')
  await page.clock.runFor(500)
  await expect(area(page)).toContainText('Wait…')
  if (isMobile) await area(page).tap()
  else await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'False start' })).toBeVisible()
  await expect(page.getByText('−100 penalty')).toBeVisible()

  await button(page, 'Next round').click()
  await signal(page)
  await page.clock.runFor(2999)
  await expect(area(page)).toContainText('GO!')
  await page.clock.runFor(1)
  await expect(page.getByRole('heading', { name: 'Missed' })).toBeVisible()
  await expect(page.getByText('0 points', { exact: true })).toBeVisible()

  await button(page, 'Next round').click()
  await signal(page)
  await button(page, 'Restart challenge').click()
  await page.clock.runFor(10000)
  await expect(button(page, 'Start challenge')).toBeVisible()
  await expect(history(page)).not.toContainText(/Missed|False start/)
  await page.getByRole('link', { name: 'Leaderboard' }).click()
  await expect(page.getByRole('heading', { name: 'No scores yet' })).toBeVisible()
})

test('loads the previously unopened game offline, finishes and saves locally', async ({ page, context }) => {
  await page.goto('/#/settings')
  await expect(page.getByText('Ready for offline use')).toBeVisible({ timeout: 15000 })
  await context.setOffline(true)
  const navigation = await page.goto('/?offline=1#/reaction-test')
  expect(navigation?.fromServiceWorker()).toBe(true)
  await expect(page.getByText('Offline', { exact: true })).toBeVisible()
  await startChallenge(page)
  for (let i = 0; i < 5; i++) {
    if (i) await button(page, 'Next round').click()
    await signal(page)
    await page.clock.runFor(200)
    await page.keyboard.press('Space')
  }
  await expect(page.getByRole('region', { name: 'Final results' })).toContainText('2,700 / 3,000')
  await page.getByRole('link', { name: 'Back to arcade' }).click()
  await expect(page.getByRole('link', { name: 'Play Reaction Test' })).toBeVisible()
  await page.getByRole('link', { name: 'Leaderboard' }).click()
  await page.reload()
  await expect(page.getByRole('cell', { name: '2,700' })).toBeVisible()
})
