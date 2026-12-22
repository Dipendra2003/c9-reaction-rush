import { expect, test, type Page } from '@playwright/test'

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(async () => {
    await document.fonts.ready
    const root = document.documentElement
    return root.scrollWidth - root.clientWidth
  })
  expect(overflow).toBeLessThanOrEqual(0)
}

test('Memory Flash opens from the keyboard and its instructions restore focus on Escape', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Reaction Rush' })).toBeVisible()
  await expectNoHorizontalScroll(page)

  await page.getByRole('link', { name: 'Play Memory Flash' }).press('Enter')
  await expect(page).toHaveURL(/#\/memory-flash$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Memory Flash' })).toBeVisible()
  const trigger = page.getByRole('button', { name: 'How to play' })
  await trigger.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'How to play' })
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText(/in order/i)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(trigger).toBeFocused()
})

test('help closes and browser history restores the arcade from the empty leaderboard', async ({ page }) => {
  await page.goto('/')
  const help = page.getByRole('button', { name: 'How to play' })
  await help.click()
  const dialog = page.getByRole('dialog', { name: 'How to play' })
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect(dialog).toBeHidden()
  await expect(help).toBeFocused()

  await page.getByRole('link', { name: 'Leaderboard' }).click()
  await expect(page).toHaveURL(/#\/leaderboard$/)
  await expect(page.getByRole('heading', { name: 'No scores yet' })).toBeVisible()
  await expectNoHorizontalScroll(page)
  await page.goBack()
  await expect(help).toBeVisible()
})

test('keeps shared navigation and arcade actions touch-friendly at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/')
  await expectNoHorizontalScroll(page)

  const targets = await page.locator(
    '.site-header .brand, .site-header .nav a, .site-header .utilities button, .modes .help',
  ).evaluateAll((elements) => elements.map((element) => {
    const { width, height } = element.getBoundingClientRect()
    return { label: element.getAttribute('aria-label') || element.textContent?.trim(), width, height }
  }))

  expect(targets.length).toBeGreaterThan(5)
  expect(targets.every(({ width, height }) => width >= 44 && height >= 44), JSON.stringify(targets)).toBe(true)
})

test('sound and motion preferences survive a reload and stay in sync with the header', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Settings' }).click()
  const sound = page.getByRole('switch', { name: 'Sound effects' })
  const motion = page.getByRole('switch', { name: 'Reduce motion' })
  await expect(sound).toBeChecked()
  await expect(motion).not.toBeChecked()
  await expectNoHorizontalScroll(page)
  await sound.press('Space')
  await motion.click()

  await page.reload()
  await expect(sound).not.toBeChecked()
  await expect(motion).toBeChecked()
  await page.getByRole('button', { name: 'Enable sound' }).click()
  await expect(sound).toBeChecked()
  await expect(page.getByRole('button', { name: 'Mute sound' })).toBeVisible()
})
