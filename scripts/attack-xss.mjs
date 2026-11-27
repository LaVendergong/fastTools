async (page) => {
  // 攻击载荷：全部都是「看起来像 markdown 里能塞进 HTML」的常见绕过手法
  const PAYLOADS = [
    ['经典 onerror', '<img src=x onerror="window.__xss1=1">'],
    ['斜杠绕过', '<img/src=x/onerror="window.__xss2=1">'],
    ['实体编码 javascript:', '<a href="jav&#x61;script:window.__xss3=1">点我</a>'],
    ['大小写混写', '<IMG SRC=x OnErRoR="window.__xss4=1">'],
    ['svg onload', '<svg onload="window.__xss5=1"></svg>'],
    ['iframe srcdoc', '<iframe srcdoc="<script>parent.__xss6=1</script>"></iframe>'],
    ['style 表达式', '<div style="background:url(javascript:window.__xss7=1)">x</div>'],
    ['form action', '<form action="javascript:window.__xss8=1"><input type=submit></form>'],
  ]

  const r = { probes: [], dom: {} }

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

  // 视图模式会被记住，先切回编辑态才有 textarea
  const editBtn = page.locator('.content button', { hasText: '编辑' }).first()
  if (await editBtn.count()) {
    await editBtn.click()
    await page.waitForTimeout(500)
  }

  const newBtn = page.locator('.content button', { hasText: '新建' }).first()
  if (await newBtn.count()) {
    await newBtn.click()
    await page.waitForTimeout(1000)
  }

  // 清空全局探针
  await page.evaluate(() => {
    for (let i = 1; i <= 8; i += 1) delete window[`__xss${i}`]
  })

  const text = PAYLOADS.map(([, p]) => p).join('\n\n')
  await page.locator('.content textarea').first().fill(text)
  await page.waitForTimeout(1200)

  // 切到预览
  const previewBtn = page.locator('.content button', { hasText: '预览' }).first()
  if (await previewBtn.count()) {
    await previewBtn.click()
    await page.waitForTimeout(1500)
  }

  // 等一会让 onerror 之类的异步事件触发
  await page.waitForTimeout(1500)

  r.probes = await page.evaluate(() =>
    Array.from({ length: 8 }, (_, i) => Boolean(window[`__xss${i + 1}`])),
  )
  r.dom = await page.evaluate(() => {
    const preview = document.querySelector('.preview')
    if (!preview) return { error: 'no preview' }
    const bad = []
    for (const el of preview.querySelectorAll('*')) {
      const attrs = [...el.attributes].map((a) => a.name)
      if (attrs.some((a) => a.startsWith('on'))) bad.push(`${el.tagName}[${attrs.join(',')}]`)
      if (el.tagName === 'IFRAME' || el.tagName === 'SCRIPT' || el.tagName === 'SVG') {
        bad.push(`danger-tag:${el.tagName}`)
      }
      const href = el.getAttribute('href') || ''
      if (/^\s*javascript:/i.test(href)) bad.push(`js-href:${href}`)
    }
    return { bad, html: preview.innerHTML.slice(0, 200) }
  })

  r.executed = r.probes.filter(Boolean).length
  return JSON.stringify(r)
}
