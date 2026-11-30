async (page) => {
  const r = {}
  const close = page.locator('.lights .close:not(:disabled)')

  const goHome = async () => {
    if (await close.count()) {
      await close.click()
      await page.waitForTimeout(400)
    }
    await page.evaluate(() => {
      ;[...document.querySelectorAll('aside button')]
        .find((b) => b.textContent.includes('全部工具'))
        ?.click()
    })
    await page.waitForTimeout(1800)
  }

  const ids = () =>
    page.evaluate(() => [...document.querySelectorAll('.card')].map((e) => e.dataset.id))
  const resetVisible = () => page.locator('.reset-order').count()

  await page.goto('http://127.0.0.1:5210', { waitUntil: 'networkidle' })
  await page.evaluate(() => localStorage.removeItem('toolbox:toolOrder'))
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(1500)
  await goHome()

  r.before = (await ids()).slice(0, 4)
  r.total = (await ids()).length
  r.resetHiddenAtStart = (await resetVisible()) === 0

  // 拖第 1 张到第 3 张的位置（12 步，模拟真实鼠标轨迹）
  const box0 = await page.locator('.card').nth(0).boundingBox()
  const box2 = await page.locator('.card').nth(2).boundingBox()
  const sx = box0.x + box0.width / 2
  const sy = box0.y + box0.height / 2
  const tx = box2.x + box2.width / 2
  const ty = box2.y + box2.height / 2

  await page.mouse.move(sx, sy)
  await page.mouse.down()
  for (let i = 1; i <= 12; i += 1) {
    await page.mouse.move(sx + ((tx - sx) * i) / 12, sy + ((ty - sy) * i) / 12)
    await page.waitForTimeout(70)
  }
  r.ghostWhileDragging = await page.evaluate(() => !!document.querySelector('.ghost'))
  r.placeholderWhileDragging = await page.evaluate(() => !!document.querySelector('.card.sorting'))
  await page.mouse.up()
  await page.waitForTimeout(600)

  r.after = (await ids()).slice(0, 4)
  r.ghostGone = await page.evaluate(() => !document.querySelector('.ghost'))
  r.stored = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('toolbox:toolOrder') || '[]').slice(0, 4),
  )
  r.toolOpenedByDrag = await page.evaluate(
    () => !!document.querySelector('.lights .close:not(:disabled)'),
  )
  r.resetVisibleAfterDrag = (await resetVisible()) > 0

  // 刷新后顺序保持
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(1600)
  await goHome()
  r.afterReload = (await ids()).slice(0, 4)

  // 恢复默认
  await page.locator('.reset-order').click()
  await page.waitForTimeout(700)
  r.afterReset = (await ids()).slice(0, 4)
  r.resetHiddenAfterReset = (await resetVisible()) === 0
  r.storedAfterReset = await page.evaluate(
    () => JSON.parse(localStorage.getItem('toolbox:toolOrder') || '[]').length,
  )

  // 短按仍应打开工具
  const box = await page.locator('.card').nth(0).boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.up()
  await page.waitForTimeout(1600)
  r.clickOpensTool = await page.evaluate(
    () => document.querySelector('.title')?.textContent?.trim() || '',
  )

  return JSON.stringify(r)
}
