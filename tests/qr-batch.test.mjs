// 批量二维码的输入解析与命名
import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  buildFileNames,
  capacityWarning,
  padIndex,
  parseEntries,
  safeFileName,
} from '../src/tools/qr-batch/entries.js'

test('parseEntries: 每行一条，忽略空行', () => {
  const { items, invalid } = parseEntries('a\n\n  b  \nc')
  assert.deepEqual(
    items.map((i) => i.content),
    ['a', 'b', 'c'],
  )
  assert.deepEqual(
    items.map((i) => i.line),
    [1, 3, 4],
  )
  assert.equal(invalid.length, 0)
})

test('parseEntries: 带文件名模式按第一个逗号拆分', () => {
  const { items } = parseEntries('https://a.com/x?q=1,2,A-001\nb,B-002', { withName: true })
  assert.equal(items[0].content, 'https://a.com/x?q=1')
  assert.equal(items[0].name, '2,A-001') // 只按第一个逗号拆，后面的留在文件名
  assert.equal(items[1].name, 'B-002')
})

test('parseEntries: 带文件名模式缺逗号或内容为空时记入 invalid', () => {
  const { items, invalid } = parseEntries('没有逗号\n,A-1\nok,A-2', { withName: true })
  assert.equal(items.length, 1)
  assert.equal(items[0].content, 'ok')
  assert.deepEqual(
    invalid.map((i) => i.line),
    [1, 2],
  )
})

test('parseEntries: 空输入', () => {
  const { items, invalid } = parseEntries('   \n\n')
  assert.equal(items.length, 0)
  assert.equal(invalid.length, 0)
})

test('safeFileName: 去掉非法字符并限长', () => {
  assert.equal(safeFileName('A/001:B*C?D'), 'A001BCD')
  assert.equal(safeFileName('  空白  名字 '), '空白-名字')
  assert.equal(safeFileName('', 'fallback'), 'fallback')
  assert.equal(safeFileName('x'.repeat(80)).length, 40)
})

test('padIndex: 至少三位，条数多时自动加宽', () => {
  assert.equal(padIndex(0, 9), '001')
  assert.equal(padIndex(8, 9), '009')
  assert.equal(padIndex(0, 120), '001')
  assert.equal(padIndex(119, 120), '120')
  assert.equal(padIndex(0, 1200), '0001') // 四位数时自动加宽
  assert.equal(padIndex(1199, 1200), '1200')
})

test('buildFileNames: 无文件名时按序号命名且顺序稳定', () => {
  const items = [{ content: 'a' }, { content: 'b' }, { content: 'c' }]
  assert.deepEqual(buildFileNames(items), ['qr-001.png', 'qr-002.png', 'qr-003.png'])
  assert.deepEqual(buildFileNames(items, 'asset'), [
    'asset-001.png',
    'asset-002.png',
    'asset-003.png',
  ])
})

test('buildFileNames: 指定文件名时清洗，重名自动加序号', () => {
  const items = [{ content: 'a', name: 'A-001' }, { content: 'b', name: 'A-001' }, { content: 'c', name: 'A/002' }]
  assert.deepEqual(buildFileNames(items), ['A-001.png', 'A-001-2.png', 'A002.png'])
})

test('capacityWarning: 内容超过 1200 字时提示', () => {
  const items = [
    { content: 'short', line: 1 },
    { content: 'x'.repeat(1300), line: 2 },
  ]
  assert.deepEqual(capacityWarning(items), [2])
})
