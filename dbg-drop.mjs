async (page) => {
  const r = { timeline: [] }
  await page.goto('http://127.0.0.1:5210', { waitUntil: 'networkidle' })
  await page.waitForTimeout(1200)
  const close = page.locator('.lights .close:not(:disabled)')
  if (await close.count()) {
    await close.click()
    await page.waitForTimeout(400)
  }
  await page.evaluate(() => {
    ;[...document.querySelectorAll('aside button')]
      .find((b) => b.textContent.includes('全部工具'))
      ?.click()
  })
  await page.waitForTimeout(2200)
  await page.locator('.card', { hasText: 'Markdown 笔记' }).first().click()
  await page.waitForTimeout(1500)

  const dt = await page.evaluateHandle(() => {
    const d = new DataTransfer()
    d.items.add(new File(['# 时间线测试\n\n内容'], 'timeline-test.md', { type: 'text/markdown' }))
    return d
  })
  await page.dispatchEvent('.mdn', 'drop', { dataTransfer: dt })

  for (let i = 0; i < 6; i += 1) {
    await page.waitForTimeout(300)
    r.timeline.push(
      await page.evaluate(() => ({
        msg: document.querySelector('.msg')?.textContent?.replace(/\s+/g, ' ').trim() || '',
        rows: [...document.querySelectorAll('.note-row')].map((e) =>
          e.textContent.replace(/\s+/g, ' ').trim(),
        ),
      })),
    )
  }

  r.finalContent = await page.evaluate(() => document.querySelector('.mdn textarea')?.value || '')
  return JSON.stringify(r)
}
