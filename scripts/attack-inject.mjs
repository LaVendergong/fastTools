async (page) => {
  const r = {}
  await page.goto('http://127.0.0.1:5210', { waitUntil: 'networkidle' })
  await page.waitForTimeout(1200)

  const openTool = async (name) => {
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
    await page.locator('.card', { hasText: name }).first().click()
    await page.waitForTimeout(1600)
  }

  /* ---- 1. 原型污染：接口文档 ---- */
  await openTool('接口文档')
  await page.evaluate(() => {
    delete Object.prototype.pwned
    delete window.pwned
  })

  await page.evaluate(() => {
    const areas = [...document.querySelectorAll('.apidoc textarea')]
    const target = areas[areas.length - 1]
    if (!target) return
    const proto = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')
    proto.set.call(
      target,
      '{"__proto__": {"pwned": "yes"}, "constructor": {"prototype": {"pwned2": "yes"}}, "ok": 1}',
    )
    target.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await page.waitForTimeout(900)

  r.apidocPollution = await page.evaluate(() => ({
    objPolluted: Object.prototype.pwned ?? null,
    ctorProto: Object.prototype.pwned2 ?? null,
    outLen: (document.querySelector('.apidoc .out')?.textContent || '').length,
  }))

  /* ---- 2. 原型污染：JSON 转 TS ---- */
  await openTool('JSON 转 TS')
  await page.evaluate(() => {
    delete Object.prototype.pwned
  })
  await page.evaluate(() => {
    const ta = document.querySelector('.j2t textarea')
    if (!ta) return
    const proto = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')
    proto.set.call(ta, '{"__proto__": {"pwned": "yes"}, "a": 1}')
    ta.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await page.waitForTimeout(900)
  r.jsonTsPollution = await page.evaluate(() => ({
    objPolluted: Object.prototype.pwned ?? null,
    output: (document.querySelector('.j2t .out')?.textContent || '').slice(0, 80),
  }))

  /* ---- 3. 安全响应头 / 外部请求 ---- */
  await page.goto('http://127.0.0.1:5210', { waitUntil: 'networkidle' })
  await page.waitForTimeout(1500)
  r.security = await page.evaluate(() => {
    const metas = [...document.querySelectorAll('meta[http-equiv]')].map(
      (m) => `${m.getAttribute('http-equiv')}=${m.content.slice(0, 60)}`,
    )
    return {
      cspMeta: metas,
      referrerPolicy: document.querySelector('meta[name="referrer"]')?.content || '',
      external: performance
        .getEntriesByType('resource')
        .map((e) => e.name)
        .filter((n) => !n.startsWith('http://127.0.0.1') && !n.startsWith('data:') && !n.startsWith('blob:'))
        .slice(0, 5),
    }
  })

  return JSON.stringify(r)
}
