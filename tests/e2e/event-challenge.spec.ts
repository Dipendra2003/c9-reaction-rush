import { expect, test, type Page } from '@playwright/test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const field = (page: Page) => page.getByRole('textbox', { name: /Nickname/ })
const precisionArea = (page: Page) => page.getByRole('group', { name: 'Precision play area' })
const precisionTarget = (page: Page) => precisionArea(page).getByRole('button', { name: /^Target [1-9]$/ })
const memoryBoard = (page: Page) => page.getByRole('group', { name: 'Memory tiles' })
const litTile = (page: Page) => memoryBoard(page).locator('[data-mark="lit"]')

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(async () => {
    await document.fonts.ready
    return document.documentElement.scrollWidth - document.documentElement.clientWidth
  })
  expect(overflow).toBeLessThanOrEqual(0)
}

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-03-10T10:00:00Z') })
  await page.addInitScript(() => { Math.random = () => 0.5 })
})

async function pauseAtStart(page: Page) {
  const start = button(page, 'Start Challenge')
  await expect(start).toBeVisible()
  // Let the lazy EventPage finish loading before pausing browser time.
  await page.clock.pauseAt(new Date('2026-03-10T10:01:00Z'))
}

async function enterReaction(page: Page, name = '') {
  await button(page, 'Start Challenge').click()
  await expect(page.getByRole('heading', { level: 1, name: /Who's playing/ })).toBeVisible()
  await expectNoHorizontalScroll(page)
  if (name) {
    await field(page).fill(name)
    await button(page, 'Continue').click()
  } else {
    await button(page, 'Continue as Guest').click()
  }
  await expect(page.getByText('Game 1 of 3')).toBeVisible()
  await expect(page.getByText(name || 'Guest 1', { exact: true })).toBeVisible()
  await expectNoHorizontalScroll(page)
  await button(page, 'Start Reaction Test').click()
  // Kiosk chrome hides standard navigation, settings and standalone retry controls.
  await expect(page.getByRole('link', { name: 'Arcade' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Settings' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Restart/ })).toHaveCount(0)
}

async function playReaction(page: Page, isMobile: boolean, valid = true) {
  const area = button(page, 'Reaction area')
  for (let i = 0; i < 5; i++) {
    if (i) await button(page, 'Next round').click()
    if (!valid || i === 0) {
      await page.clock.runFor(3500)
      if (isMobile) await area.tap()
      else await page.keyboard.press('Space')
    } else if (i === 1) {
      await page.clock.runFor(9250)
    } else {
      await page.clock.runFor(6450)
      if (i === 2) await page.keyboard.press('Enter')
      else if (isMobile) await area.tap()
      else await area.click()
    }
  }
  await expect(page.getByText('Game 2 of 3')).toBeVisible()
}

async function playPrecision(page: Page, isMobile: boolean, hits: number) {
  await button(page, 'Start Precision Tap').click()
  await expect(precisionArea(page)).toBeFocused()
  await page.clock.runFor(3000)
  for (let i = 0; i < hits; i++) {
    const target = precisionTarget(page)
    await expect(target).toBeVisible()
    if (isMobile) await target.tap()
    else await target.click()
    await page.clock.runFor(1000)
  }
  await page.clock.runFor(24_000 - hits * 1000)
  await expect(page.getByText('Game 3 of 3')).toBeVisible()
}

async function playMemoryWrongOnLevelTwo(page: Page, isMobile: boolean) {
  await button(page, 'Start Memory Flash').click()
  await expect(memoryBoard(page)).toBeFocused()
  await page.clock.runFor(3000)
  const pattern: string[] = []
  for (let i = 0; i < 3; i++) {
    const digit = await litTile(page).innerText()
    pattern.push(digit)
    await page.clock.runFor(800)
  }
  await expect(page.getByRole('heading', { name: 'Your turn' })).toBeVisible()
  for (const [i, digit] of pattern.entries()) {
    if (isMobile) await button(page, 'Tile ' + digit).tap()
    else await page.keyboard.press(digit)
    if (i < pattern.length - 1) await page.clock.runFor(200)
  }
  await expect(page.getByRole('heading', { name: 'Level clear' })).toBeVisible()
  await page.clock.runFor(4800)
  await expect(page.getByRole('heading', { name: 'Your turn' })).toBeVisible()
  if (isMobile) await button(page, 'Tile 1').tap()
  else await page.keyboard.press('1')
  await expect(page.getByRole('heading', { name: 'Wrong tile' })).toBeVisible()
  await page.clock.runFor(1600)
}

test('completes all three games in order, verifies combined results, retries and hands off cleanly', async ({ page, isMobile }) => {
  test.setTimeout(60_000)
  await page.goto('/')
  await page.getByRole('link', { name: 'Play Event Challenge' }).click()
  await expect(page).toHaveURL(/#\/event-challenge$/)
  await expect(page).toHaveTitle('Event Challenge · C9 Reaction Rush')
  await expect(page.getByRole('list', { name: 'Game sequence' }).getByRole('heading'))
    .toHaveText(['Reaction Test', 'Precision Tap', 'Memory Flash'])
  await expectNoHorizontalScroll(page)
  await pauseAtStart(page)

  await button(page, 'Start Challenge').click()
  await field(page).fill('<bad>')
  await expect(field(page)).toHaveAttribute('aria-invalid', 'true')
  await expect(button(page, 'Continue')).toBeDisabled()
  await button(page, 'Back').click()

  await enterReaction(page, 'Nova')
  await playReaction(page, isMobile)
  await expect(page.getByText('Complete · 1,520 pts')).toBeVisible()
  await playPrecision(page, isMobile, 5)
  await expect(page.getByText('Complete · 292 pts')).toBeVisible()
  await playMemoryWrongOnLevelTwo(page, isMobile)

  const results = region(page, 'Combined results')
  await expect(results).toBeVisible()
  await expect(results).toContainText('3 of 3 complete')
  await expect(results).toContainText('Elapsed time 1:10')
  await expect(results).toContainText('Nova · Combined score')
  await expect(results).toContainText('1,932 / 9,000')
  await expect(results).toContainText('GradeF')
  await expect(results).toContainText('Warming up')
  await expect(region(page, 'Reaction Test')).toContainText('1,520 / 3,000')
  await expect(region(page, 'Reaction Test')).toContainText('Valid reactions3 / 5')
  await expect(region(page, 'Reaction Test')).toContainText('Average time200 ms')
  await expect(region(page, 'Reaction Test')).toContainText('Best time200 ms')
  await expect(region(page, 'Reaction Test')).toContainText('False starts / missed1 / 1')
  await expect(region(page, 'Precision Tap')).toContainText('292 / 3,000')
  await expect(region(page, 'Precision Tap')).toContainText('Hits5')
  await expect(region(page, 'Precision Tap')).toContainText('Misses25')
  await expect(region(page, 'Precision Tap')).toContainText('Accuracy17%')
  await expect(region(page, 'Precision Tap')).toContainText('Best streak5')
  await expect(region(page, 'Memory Flash')).toContainText('120 / 3,000')
  await expect(region(page, 'Memory Flash')).toContainText('Levels cleared1 / 10')
  await expect(region(page, 'Memory Flash')).toContainText('Longest clear3 tiles')
  await expect(region(page, 'Memory Flash')).toContainText('Correct taps3')
  await expect(region(page, 'Memory Flash')).toContainText('FinishWrong tile')
  await expect(page.getByRole('link', { name: /Saved to local event leaderboard/ }))
    .toHaveAttribute('href', '#/leaderboard?mode=event-challenge')
  await expectNoHorizontalScroll(page)

  // Retry & handoff to a new anonymous player with no leaked state.
  await button(page, 'Play Again').click()
  await expect(field(page)).toHaveValue('')
  await expect(page.getByText('Nova')).toHaveCount(0)
  await button(page, 'Continue as Guest').click()
  await expect(page.getByText('Game 1 of 3')).toBeVisible()
  await expect(page.getByText('Guest 1', { exact: true })).toBeVisible()
  await button(page, 'Start Reaction Test').click()
  await playReaction(page, isMobile, false)
  await playPrecision(page, isMobile, 0)
  await button(page, 'Start Memory Flash').click()
  await page.clock.runFor(150_000)

  await expect(region(page, 'Combined results')).toContainText('Guest 1 · Combined score')
  await expect(region(page, 'Combined results')).toContainText('0 / 9,000')
  await expect(region(page, 'Reaction Test')).toContainText('Average time—')
  await expect(region(page, 'Memory Flash')).toContainText('Time’s up')

  await page.getByRole('link', { name: /Saved to local event leaderboard/ }).click()
  await expect(page).toHaveURL(/#\/leaderboard\?mode=event-challenge$/)
  await expect(page.getByText(/on this device/)).toBeVisible()
  await expect(button(page, 'Event Challenge')).toHaveAttribute('aria-pressed', 'true')
  const eventTable = page.getByRole('table', { name: 'Event Challenge results' })
  await expect(eventTable.getByRole('row')).toHaveCount(3)
  await expect(eventTable).toContainText('Nova')
  await expect(eventTable).toContainText('1,932')
  await expect(eventTable).toContainText('Guest')

  await button(page, 'Reaction Test').click()
  await expect(page.getByRole('heading', { name: 'No scores yet' })).toBeVisible()

  await page.clock.resume()
  await page.reload()
  await expect(button(page, 'Event Challenge')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('table', { name: 'Event Challenge results' }).getByRole('row')).toHaveCount(3)
})

test('confirms exit cleanly, restores focus on Escape and leaves no partial score', async ({ page, isMobile }) => {
  await page.goto('/#/event-challenge')
  await pauseAtStart(page)
  await enterReaction(page, 'Leaving')
  await playReaction(page, isMobile, false)

  const exit = button(page, 'Exit event')
  await exit.click()
  const dialog = page.getByRole('dialog', { name: 'Exit event?' })
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(exit).toBeFocused()

  await exit.click()
  await button(page, 'Keep playing').click()
  await expect(button(page, 'Start Precision Tap')).toBeVisible()

  await exit.click()
  await button(page, 'End run').click()
  await expect(page.getByText(/Run cancelled/)).toBeVisible()
  await expect(button(page, 'Start Challenge')).toBeVisible()

  await enterReaction(page)
  await expect(page.getByRole('list', { name: 'Round history' })).not.toContainText('ms')
  await page.goto('/#/leaderboard?mode=event-challenge')
  await expect(page.getByRole('heading', { name: 'No scores yet' })).toBeVisible()
})

test('loads Event Challenge offline, completes all three games and persists the score', async ({ page, context, isMobile }) => {
  test.setTimeout(60_000)
  await page.goto('/#/settings')
  await expect(page.getByText('Ready for offline use')).toBeVisible({ timeout: 15_000 })
  await context.setOffline(true)
  const navigation = await page.goto('/?offline=event#/event-challenge')
  expect(navigation?.fromServiceWorker()).toBe(true)
  await pauseAtStart(page)

  await enterReaction(page, 'OfflineAce')
  await playReaction(page, isMobile)
  await playPrecision(page, isMobile, 5)
  await playMemoryWrongOnLevelTwo(page, isMobile)

  await expect(region(page, 'Combined results')).toContainText('OfflineAce · Combined score')
  await expect(region(page, 'Combined results')).toContainText('1,932 / 9,000')
  await page.getByRole('link', { name: /Saved to local event leaderboard/ }).click()
  await expect(button(page, 'Event Challenge')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('cell', { name: 'OfflineAce', exact: true })).toBeVisible()

  await page.clock.resume()
  const reloaded = await page.reload()
  expect(reloaded?.fromServiceWorker()).toBe(true)
  await expect(button(page, 'Event Challenge')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('link', { name: 'View 1,932 point Event Challenge result' })).toBeVisible()
})
