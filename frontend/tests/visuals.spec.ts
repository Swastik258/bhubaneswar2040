import { test, expect } from '@playwright/test'
test('City materials, selection restoration, orbit, immersive layout and viewer disposal', async ({
  page,
}) => {
  test.setTimeout(360000)
  const errors: string[] = []
  let regions = 0
  page.on('request', (request) => {
    if (/\/streets(?:-[\w-]+)?\.json/.test(request.url())) regions++
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (
      (m.type() === 'error' && !m.text().includes('Failed to load resource')) ||
      /GL_INVALID|shader compilation failed/i.test(m.text())
    )
      errors.push(m.text())
  })
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const canvas = page.locator('.canvasHost canvas')
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.goto('/workspace/demo')
  await button('Explore Patia in 3D').click()
  await expect(button('Restore layout')).toBeVisible()
  await expect(page.locator('.timeline')).toBeHidden()
  await expect(page.locator('.explorer')).toBeHidden()
  await expect
    .poll(() => canvas.evaluate((c) => (c.clientWidth * c.clientHeight) / (innerWidth * innerHeight)))
    .toBeGreaterThan(0.85)
  await expect(page.locator('.map')).toHaveAttribute('data-urban', 'ready')
  await button('Restore layout').click()
  await expect(page.getByTestId('height')).toHaveText('0.11 km')
  await expect(button('City View visualization')).toHaveAttribute('aria-pressed', 'true')
  await button('Map View').click()
  await expect(page.locator('.map')).toHaveAttribute('data-urban', 'off')
  await expect(page.locator('.map')).toHaveAttribute('data-tiles', 'ready')
  await button('City View visualization').click()
  await expect(page.locator('.map')).toHaveAttribute('data-renderer','streamed')
  await expect(page.locator('.map')).toHaveAttribute('data-urban','ready')
  const region = { x: 922, y: 484, width: 36, height: 32 }
  const sample = () => page.screenshot({ clip: region })
  await expect(page.locator('.visualNote')).toBeVisible()
  // React updates the controls before Cesium presents the new lighting.
  // Wait for a visible change and two matching rendered samples.
  const daylight = await sample()
  await page.locator('.visualBar select[aria-label="Lighting preset"]').selectOption('Morning')
  let initial = daylight
  await expect
    .poll(async () => {
      const current = await sample()
      const stable = current.equals(initial) && !current.equals(daylight)
      initial = current
      return stable
    })
    .toBe(true)
  await canvas.click({ position: { x: 720, y: 430 } })
  await expect(button('Clear selection')).toBeVisible()
  await expect.poll(async () => initial.equals(await sample())).toBe(false)
  await button('Clear selection').click()
  await expect.poll(async () => initial.equals(await sample())).toBe(true)
  await canvas.click({ position: { x: 720, y: 430 } })
  await button('Play orbit').click()
  await button('Pause orbit').click()
  await button('Play orbit').click()
  await page.mouse.move(850, 510)
  await page.mouse.wheel(0, 80)
  await expect(button('Play orbit')).toBeVisible()
  await button('Stop orbit').click()
  await button('Immersive view').click()
  await expect(page.locator('.timeline')).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(page.locator('.timeline')).toBeVisible()
  await button('Map Layers').click()
  await page.getByLabel('Illustrative Landscaping').uncheck()
  await page.getByLabel('Illustrative Height Variation').check()
  await page.getByLabel('Procedural windows').uncheck()
  await expect(page.locator('.visualNote')).toContainText('Illustrative heights')
  const old = await page.evaluateHandle(() => [] as WeakRef<HTMLCanvasElement>[])
  const cdp = await page.context().newCDPSession(page)
  for (let cycle = 0; cycle < 8; cycle++) {
    await expect(canvas).toHaveCount(1)
    await old.evaluate((refs) =>
      refs.push(new WeakRef(document.querySelector<HTMLCanvasElement>('.canvasHost canvas')!)),
    )
    await page.getByLabel('Bhubaneswar 2040 dashboard').click()
    await expect(canvas).toHaveCount(0)
    await expect
      .poll(() =>
        old.evaluate((refs) => {
          const gl = refs.at(-1)?.deref()?.getContext('webgl2')
          return !gl || gl.isContextLost()
        }),
      )
      .toBe(true)
    await button('Open Demo City').click()
    await expect(page.getByText(/623 buildings loaded/)).toBeVisible()
    await expect(button('City View visualization')).toHaveAttribute('aria-pressed', 'true')
  }
  await button('Map Layers').click()
  expect(regions).toBe(1)
  await expect(page.getByLabel('Illustrative Landscaping')).not.toBeChecked()
  await expect(page.getByLabel('Procedural windows')).not.toBeChecked()
  await expect(page.getByLabel('Illustrative Height Variation')).toBeChecked()
  await expect
    .poll(async () => {
      await cdp.send('HeapProfiler.collectGarbage')
      return old.evaluate((refs) => refs.filter((x) => x.deref()).length)
    })
    .toBeLessThanOrEqual(2)
  await old.dispose()
  await cdp.detach()
  expect(errors).toEqual([])
})
