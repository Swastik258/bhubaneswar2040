import { test, expect } from '@playwright/test'
test('Patia retry, selection, layer preferences and viewer teardown', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('Failed to load resource')) errors.push(m.text())
  })
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const canvas = page.locator('.canvasHost canvas')
  const count = page.getByText(/623 buildings loaded/)
  let requests = 0
  await page.route(/patia.*\.json/, (route) => (++requests === 1 ? route.abort() : route.continue()))
  await page.goto('/workspace/demo')
  await button('Explore Patia in 3D').click()
  await expect(page.getByText(/Buildings unavailable/)).toBeVisible()
  await button('Map Layers').click()
  await button('Retry buildings').click()
  await expect(count).toBeVisible()
  await button('City View').click()
  await expect(page.getByTestId('height')).toHaveText('0.15 km')
  await canvas.click({ position: { x: 720, y: 430 } })
  await expect(page.locator('.selected')).toContainText('Estimated')
  await expect(page.locator('.selected a')).toHaveAttribute(
    'href',
    /openstreetmap.org\/(way|relation)\/\d+/,
  )
  await page.keyboard.press('Escape')
  await expect(page.locator('.selected')).toHaveCount(0)
  await button('Measure distance').click()
  await canvas.click({ position: { x: 720, y: 430 } })
  await canvas.click({ position: { x: 960, y: 420 } })
  await expect(page.locator('.info')).toContainText('Segment 1')
  await button('Clear measurements').click()
  await button('Map Layers').click()
  const layer = page.getByLabel('3D Buildings', { exact: true })
  await layer.uncheck()
  await layer.check()
  await page.getByLabel('3D Buildings opacity').fill('55')
  for (const mode of ['2D', '3D']) {
    await button(mode).click()
    await expect(page.locator('.map')).toHaveAttribute('data-mode', mode)
  }
  for (let i = 0; i < 2; i++) {
    const old = await canvas.elementHandle()
    await page.getByLabel('Bhubaneswar 2040 dashboard').click()
    await expect(canvas).toHaveCount(0)
    expect(
      await old!.evaluate((c) => (c as HTMLCanvasElement).getContext('webgl2')?.isContextLost()),
    ).toBe(true)
    await old!.dispose()
    await button('Open Demo City').click()
    await expect(count).toBeVisible()
    await expect(canvas).toHaveCount(1)
    await button('Map Layers').click()
    await expect(layer).toBeChecked()
    await expect(page.getByLabel('3D Buildings opacity')).toHaveValue('55')
  }
  expect(requests).toBe(2)
  expect(errors).toEqual([])
})
