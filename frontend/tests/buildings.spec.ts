import { test, expect } from './city'
test('Patia fallback selection, layer preferences and viewer teardown', async ({ page }) => {
  test.setTimeout(360000)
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
  await page.route(/\/patia(?:-[\w-]+)?\.json$/, (route) => (++requests === 1 ? route.abort() : route.continue()))
  await page.route('**/tiles/patia/tileset.json', (route) => route.abort())
  await page.goto('/workspace/demo')
  await button('Explore Patia in 3D').click()
  await expect(page.locator('.map')).toHaveAttribute('data-renderer', 'static')
  await expect(page.getByText(/Buildings unavailable/)).toBeVisible()
  await button('Map Layers').click()
  await button('Retry buildings').click()
  await expect(count).toBeVisible()
  await button('City View').click()
  await expect(page.getByTestId('height')).toHaveText('0.11 km')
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
  const restoredHeight = await page.evaluate(()=>{
    const data=JSON.parse(localStorage.getItem('bhubaneswar.planner')!)
    return (data.projects.find((p:{id:string})=>p.id==='demo').camera.height/1000).toFixed(2)+' km'
  })
  const session = await page.context().newCDPSession(page)
  await session.send('Runtime.enable')
  await session.send('HeapProfiler.enable')
  const heapSamples: number[] = []
  await page.unroute('**/tiles/patia/tileset.json')
  for (let i = 0; i < 10; i++) {
    const old = await canvas.elementHandle()
    await page.getByLabel('Bhubaneswar 2040 dashboard').click()
    await expect(canvas).toHaveCount(0)
    await expect.poll(() =>
      old!.evaluate((c) => (c as HTMLCanvasElement).getContext('webgl2')?.isContextLost()),
    ).toBe(true)
    await old!.dispose()
    await button('Open Demo City').click()
    await expect(count).toBeVisible()
    await expect(page.getByTestId('height')).toHaveText(restoredHeight)
    await expect(canvas).toHaveCount(1)
    await expect(page.locator('.map')).toHaveAttribute('data-renderer', 'streamed', { timeout: 60000 })
    // Confirm the new workspace has taken keyboard focus before reading persisted layers.
    await button('Map Layers').focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading',{name:'Map Layers'})).toBeVisible()
    await expect(layer).toBeChecked()
    await expect(page.getByLabel('3D Buildings opacity')).toHaveValue('55')
    await session.send('HeapProfiler.collectGarbage')
    const heap = (await session.send('Runtime.getHeapUsage')) as { usedSize: number }
    heapSamples.push(Math.round((heap.usedSize / 1048576) * 10) / 10)
  }
  console.log('Post-GC heap after streamed project reopens (MiB):', heapSamples.join(', '))
  await session.detach()
  expect(requests).toBe(2)
  expect(errors).toEqual([])
})
