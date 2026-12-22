import { expect, test } from '@playwright/test'

test('reopens the installed arcade and its routes without a network', async ({ page, context }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /reaction rush/i })).toBeVisible()
  await page.getByRole('link', { name: 'Settings' }).click()
  await expect(page.getByText('Ready for offline use')).toBeVisible({ timeout: 15000 })
  await page.getByRole('link', { name: 'Arcade' }).click()
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)

  await context.setOffline(true)
  await expect(page.getByText('Offline', { exact: true })).toBeVisible()
  const response = await page.goto('/?source=offline')
  expect(response?.fromServiceWorker()).toBe(true)
  await expect(page.getByRole('heading', { name: /reaction rush/i })).toBeVisible()
  // HTML alone is insufficient if any artwork or local font failed to cache.
  await page.evaluate(async () => {
    await Promise.all(Array.from(document.images, (image) => image.decode()))
    await document.fonts.ready
  })
  expect(await page.evaluate(() =>
    document.fonts.check('16px "Inter Variable"') && document.fonts.check('32px Anton'),
  )).toBe(true)
  await page.getByRole('link', { name: 'Play Memory Flash' }).click()
  await expect(page.getByRole('button', { name: 'Start challenge' })).toBeVisible()
  await page.getByRole('button', { name: 'How to play' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')

  await page.getByRole('link', { name: 'Leaderboard' }).click()
  await page.reload()
  await expect(page.getByRole('heading', { name: /leaderboard/i })).toBeVisible()

  // An unknown request must not receive cached HTML in place of its own response.
  const reachable = await page.evaluate(() =>
    fetch('/uncached.json').then(() => true, () => false),
  )
  expect(reachable).toBe(false)
})

test('keeps the online shell usable when worker installation is blocked', async ({ page }) => {
  // Enforce an actual browser policy that denies worker creation for this origin.
  await page.route('**/', async (route) => {
    const response = await route.fetch()
    await route.fulfill({
      response,
      headers: { ...response.headers(), 'content-security-policy': "worker-src 'none'" },
    })
  })
  await page.goto('/#/settings')
  await expect(page.getByText(/offline setup failed/i)).toBeVisible()
  await page.getByRole('switch', { name: 'Sound effects' }).click()
  await expect(page.getByRole('button', { name: 'Enable sound' })).toBeVisible()
})
