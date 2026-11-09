async (page) => {
  const r = {}
  await page.goto('http://127.0.0.1:5210', { waitUntil: 'networkidle' })
  await page.waitForTimeout(1200)
  const close = page.locator('.lights .close:not(:disabled)')
  if (await close.count()) {
    await close.click()
    await page.waitForTimeout(500)
  }
  await page.evaluate(() => {
    ;[...document.querySelectorAll('aside button')]
      .find((b) => b.textContent.includes('全部工具'))
      ?.click()
  })
  await page.waitForTimeout(2500)

  await page.locator('.card', { hasText: 'Markdown 笔记' }).first().click()
  await page.waitForTimeout(1600)

  // 先确保笔记目录已初始化（新建一篇）
  const newBtn = page.locator('.content button', { hasText: '新建' }).first()
  if (await newBtn.count()) {
    await newBtn.click()
    await page.waitForTimeout(1000)
  }

  // 1. dragenter 出现遮罩
  const dt1 = await page.evaluateHandle(() => {
    const dt = new DataTransfer()
    dt.items.add(new File(['# 导入测试\n\n正文内容'], 'drop-test.md', { type: 'text/markdown' }))
    return dt
  })
  await page.dispatchEvent('.mdn', 'dragenter', { dataTransfer: dt1 })
  await page.waitForTimeout(300)
  r.maskVisible = await page.evaluate(() => {
    const el = document.querySelector('.drop-mask')
    return el ? el.textContent.replace(/\s+/g, ' ').trim().slice(0, 30) : ''
  })

  // 2. drop 导入
  await page.dispatchEvent('.mdn', 'drop', { dataTransfer: dt1 })
  await page.waitForTimeout(1500)

  r.maskGone = await page.evaluate(() => !document.querySelector('.drop-mask'))
  r.msg = await page.evaluate(
    () => document.querySelector('.msg')?.textContent?.replace(/\s+/g, ' ').trim() || '',
  )
  r.title = await page.evaluate(
    () => document.querySelector('.mdn input.title, .mdn .title-input')?.value || '',
  )
  r.content = await page.evaluate(() => {
    const ta = document.querySelector('.mdn textarea')
    return ta ? ta.value : ''
  })
  r.noteInList = await page.evaluate(() =>
    [...document.querySelectorAll('.mdn .note, .mdn li, .mdn .item')]
      .map((e) => e.textContent.replace(/\s+/g, ' ').trim())
      .filter((t) => t.includes('drop-test')),
  )

  // 3. 不支持的类型
  const dt2 = await page.evaluateHandle(() => {
    const dt = new DataTransfer()
    dt.items.add(new File(['x'], 'photo.png', { type: 'image/png' }))
    return dt
  })
  await page.dispatchEvent('.mdn', 'drop', { dataTransfer: dt2 })
  await page.waitForTimeout(900)
  r.rejectMsg = await page.evaluate(
    () => document.querySelector('.msg')?.textContent?.replace(/\s+/g, ' ').trim() || '',
  )

  // 4. 一次拖入两个
  const dt3 = await page.evaluateHandle(() => {
    const dt = new DataTransfer()
    dt.items.add(new File(['# A'], 'multi-a.md', { type: 'text/markdown' }))
    dt.items.add(new File(['# B'], 'multi-b.md', { type: 'text/markdown' }))
    return dt
  })
  await page.dispatchEvent('.mdn', 'drop', { dataTransfer: dt3 })
  await page.waitForTimeout(1600)
  r.multiMsg = await page.evaluate(
    () => document.querySelector('.msg')?.textContent?.replace(/\s+/g, ' ').trim() || '',
  )
  r.count = await page.evaluate(
    () => [...document.querySelectorAll('.mdn .note, .mdn li, .mdn .item')].length,
  )

  await page.screenshot({ path: 'md-drop.png' })
  return JSON.stringify(r)
}
