// i18n 核心与语言包完整性
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import {
  detectLocale,
  extraKeys,
  interpolate,
  lookup,
  missingKeys,
  translate,
} from '../src/lib/i18n.js'
import zhCN from '../src/locales/zh-CN.js'
import enUS from '../src/locales/en-US.js'
import { TOOL_EN, localizeTool } from '../src/locales/tools.en.js'

test('lookup: 点号路径与直接命中', () => {
  const messages = { a: { b: { c: '深层' } }, top: '顶层' }
  assert.equal(lookup(messages, 'a.b.c'), '深层')
  assert.equal(lookup(messages, 'top'), '顶层')
  assert.equal(lookup(messages, 'a.b'), messages.a.b)
  assert.equal(lookup(messages, 'a.x.c'), undefined)
  assert.equal(lookup(null, 'a'), undefined)
})

test('interpolate: 替换占位符', () => {
  assert.equal(interpolate('共 {n} 个', { n: 5 }), '共 5 个')
  assert.equal(interpolate('{a}-{b}', { a: 'x', b: 'y' }), 'x-y')
})

test('interpolate: 缺参数时保留占位符，便于发现漏传', () => {
  assert.equal(interpolate('共 {n} 个 / {m} 条', { n: 3 }), '共 3 个 / {m} 条')
  assert.equal(interpolate('{x}', {}), '{x}')
  assert.equal(interpolate('纯文本', { a: 1 }), '纯文本')
  assert.equal(interpolate('{a}', null), '{a}')
})

test('translate: 命中 / 回落 / 返回 key', () => {
  const zh = { a: '甲', p: '导出 {n} 条' }
  const en = { a: 'A' }

  assert.equal(translate(zh, 'a'), '甲')
  assert.equal(translate(zh, 'p', { params: { n: 2 } }), '导出 2 条')

  // 英文缺词条时回落到中文（占位符保持原样，因为没传 params）
  assert.equal(translate(en, 'p', { fallback: zh }), '导出 {n} 条')
  assert.equal(translate(en, 'a', { fallback: zh }), 'A')

  // 谁都没有就返回 key 本身
  assert.equal(translate({}, 'nope.key', { fallback: zh }), 'nope.key')
})

test('translate: 关闭回落时不再查备用语言', () => {
  assert.equal(translate({}, 'a', { fallback: { a: '甲' }, fallbackOn: false }), 'a')
})

test('translate: key 指到分组对象时返回 key，不返回对象', () => {
  const messages = { group: { a: '甲' } }
  assert.equal(translate(messages, 'group'), 'group')
})

test('missingKeys / extraKeys: 找出漏翻与多余', () => {
  const base = { a: '甲', b: '乙', nest: { c: '丙' } }
  const target = { a: 'A', b2: 'B', nest: {} }

  assert.deepEqual(missingKeys(base, target).sort(), ['b', 'nest.c'])
  assert.deepEqual(extraKeys(base, target).sort(), ['b2'])
})

test('detectLocale: 精确 → 主语言 → 默认', () => {
  const available = ['zh-CN', 'en-US']
  assert.equal(detectLocale(available, ['en-US'], 'zh-CN'), 'en-US')
  assert.equal(detectLocale(available, ['en-GB'], 'zh-CN'), 'en-US')
  assert.equal(detectLocale(available, ['ja-JP'], 'zh-CN'), 'zh-CN')
  assert.equal(detectLocale(available, [], 'zh-CN'), 'zh-CN')
  assert.equal(detectLocale(available, ['ZH-cn'], 'zh-CN'), 'zh-CN')
})

test('语言包：中英词条完全对齐', () => {
  assert.deepEqual(missingKeys(zhCN, enUS), [], '英文缺词条')
  assert.deepEqual(missingKeys(enUS, zhCN), [], '中文缺词条')
  assert.deepEqual(extraKeys(zhCN, enUS), [], '英文有多余词条')
})

test('语言包：meta 字段完整', () => {
  for (const pack of [zhCN, enUS]) {
    assert.ok(pack.meta.code)
    assert.ok(pack.meta.name)
    assert.ok(pack.meta.short)
  }
})

test('语言包：分类都有翻译', () => {
  const source = readFileSync('src/tools/index.js', 'utf8')
  // 只截取 categories 数组，避免把工具条目也匹配进来
  const block = source.slice(
    source.indexOf('export const categories'),
    source.indexOf(']', source.indexOf('export const categories')),
  )
  const ids = [...block.matchAll(/id:\s*'([a-z-]+)'/g)].map((m) => m[1])
  assert.ok(ids.length >= 7, `应至少解析出 7 个分类，实际 ${ids.length}`)

  for (const id of ids) {
    assert.equal(typeof zhCN.categories[id], 'string', `中文缺分类 ${id}`)
    assert.equal(typeof enUS.categories[id], 'string', `英文缺分类 ${id}`)
  }
})

test('工具翻译：覆盖全部工具 id', () => {
  const source = readFileSync('src/tools/index.js', 'utf8')
  const ids = [...source.matchAll(/id:\s*'([a-z0-9-]+)',\s*\n\s*name:/g)].map((m) => m[1])
  assert.ok(ids.length > 70, `应解析出全部工具，实际 ${ids.length}`)

  const missing = ids.filter((id) => !TOOL_EN[id])
  assert.deepEqual(missing, [], `这些工具缺英文：${missing.join(', ')}`)
})

test('localizeTool: 英文取译文，其他语言用原文', () => {
  const tool = { id: 'json', name: 'JSON 格式化', desc: '格式化、压缩与校验 JSON' }

  const en = localizeTool(tool, 'en-US')
  assert.equal(en.name, 'JSON Formatter')
  assert.notEqual(en.desc, tool.desc)

  assert.equal(localizeTool(tool, 'zh-CN'), tool)
})

test('localizeTool: 没有译文时回落，不出现空名字', () => {
  const tool = { id: 'not-exist', name: '某个工具', desc: '描述' }
  const out = localizeTool(tool, 'en-US')
  assert.equal(out.name, '某个工具')
})
