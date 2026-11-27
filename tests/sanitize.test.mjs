// URL 协议白名单（DOM 净化在浏览器里跑，这里测可纯函数化的部分）
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { ALLOWED_TAGS, DROP_TAGS, isSafeUrl, sanitizeHtmlDom } from '../src/lib/sanitize.js'

test('isSafeUrl: 放行常见安全协议与相对路径', () => {
  for (const url of [
    'https://example.com/a',
    'http://127.0.0.1:5210/x',
    'mailto:a@b.com',
    'tel:+8613800000000',
    '/assets/a.png',
    './a.png',
    'a/b.png',
    '#anchor',
    '?q=1',
    '',
  ]) {
    assert.equal(isSafeUrl(url), true, url)
  }
})

test('isSafeUrl: 拦截 javascript: 与变体', () => {
  const bad = [
    'javascript:alert(1)',
    'JavaScript:alert(1)',
    'JAVASCRIPT:alert(1)',
    '  javascript:alert(1)',
    'java\tscript:alert(1)',
    'java\nscript:alert(1)',
    '\u0000javascript:alert(1)',
    'vbscript:msgbox(1)',
  ]
  for (const url of bad) {
    assert.equal(isSafeUrl(url), false, JSON.stringify(url))
  }
})

test('isSafeUrl: data: 默认拦截，只有图片才放行', () => {
  assert.equal(isSafeUrl('data:text/html,<script>alert(1)</script>'), false)
  assert.equal(isSafeUrl('data:image/png;base64,AAA'), false)
  assert.equal(isSafeUrl('data:image/png;base64,AAA', { allowDataImage: true }), true)
  assert.equal(isSafeUrl('data:image/svg+xml;base64,AAA', { allowDataImage: true }), true)
  assert.equal(isSafeUrl('data:text/html;base64,AAA', { allowDataImage: true }), false)
})

test('标签白名单包含排版标签，危险标签在丢弃名单里', () => {
  for (const tag of ['p', 'br', 'font', 'table', 'td', 'a', 'img', 'pre', 'code']) {
    assert.ok(ALLOWED_TAGS.includes(tag), tag)
  }
  for (const tag of ['script', 'style', 'iframe', 'object', 'embed', 'form', 'svg', 'math']) {
    assert.ok(DROP_TAGS.includes(tag), tag)
  }
  // 两份名单不能有交集，否则白名单里能塞进危险标签
  const overlap = ALLOWED_TAGS.filter((t) => DROP_TAGS.includes(t))
  assert.deepEqual(overlap, [])
})

test('sanitizeHtmlDom: 非浏览器环境返回空串而不是抛错', () => {
  assert.equal(sanitizeHtmlDom('<b>x</b>'), '')
})
