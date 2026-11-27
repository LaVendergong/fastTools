// 在生产构建上确认 CSP 生效且不影响功能
// 用法：先 npm run build && vite preview --port 4185，再运行本脚本
async (page) => {
  const errors = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 140))
  })

  await page.goto('http://127.0.0.1:4185/', { waitUntil: 'networkidle' })
  await page.waitForTimeout(1500)

  const r = {}
  r.csp = await page.evaluate(
    () =>
      document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content?.slice(0, 60) ||
      'none',
  )
  r.cards = await page.locator('.card').count()

  // 开两个工具，确认 script-src 'self' 没把应用自身脚本挡掉
  for (const name of ['JSON 格式化', '计算器']) {
    await page.locator('.card', { hasText: name }).first().click()
    await page.waitForTimeout(1300)
    r[`tool_${name}`] = await page.evaluate(
      () => (document.querySelector('.content')?.textContent || '').replace(/\s/g, '').length > 20,
    )
    await page.evaluate(() => document.querySelector('.lights .close:not(:disabled)')?.click())
    await page.waitForTimeout(500)
  }

  r.violations = errors.filter((e) => /Content Security Policy|Refused to/i.test(e))
  r.errors = errors.slice(0, 5)
  return JSON.stringify(r)
}
