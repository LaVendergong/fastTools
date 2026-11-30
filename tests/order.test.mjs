// 图标排序的纯逻辑
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { applyOrder, idsOf, moveBefore, moveItem, sanitizeIds } from '../src/lib/order.js'

const TOOLS = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }]
const ids = (list) => list.map((t) => t.id)

test('applyOrder: 按存档顺序排列', () => {
  assert.deepEqual(ids(applyOrder(TOOLS, ['c', 'a', 'd', 'b'])), ['c', 'a', 'd', 'b'])
})

test('applyOrder: 存档里的未知 id 被忽略', () => {
  assert.deepEqual(ids(applyOrder(TOOLS, ['b', 'zzz', 'a'])), ['b', 'a', 'c', 'd'])
})

test('applyOrder: 新增工具（不在存档里）追加到末尾', () => {
  assert.deepEqual(ids(applyOrder(TOOLS, ['d', 'b'])), ['d', 'b', 'a', 'c'])
})

test('applyOrder: 空存档或脏数据时回落注册表顺序', () => {
  assert.deepEqual(ids(applyOrder(TOOLS, [])), ['a', 'b', 'c', 'd'])
  assert.deepEqual(ids(applyOrder(TOOLS, null)), ['a', 'b', 'c', 'd'])
  assert.deepEqual(ids(applyOrder(TOOLS, 'oops')), ['a', 'b', 'c', 'd'])
})

test('moveItem: 往后移动', () => {
  assert.deepEqual(ids(moveItem(TOOLS, 0, 2)), ['b', 'c', 'a', 'd'])
})

test('moveItem: 往前移动', () => {
  assert.deepEqual(ids(moveItem(TOOLS, 3, 1)), ['a', 'd', 'b', 'c'])
})

test('moveItem: 原地或越界返回原数组（同一引用）', () => {
  assert.equal(moveItem(TOOLS, 1, 1), TOOLS)
  assert.equal(moveItem(TOOLS, -1, 2), TOOLS)
  assert.equal(moveItem(TOOLS, 0, 9), TOOLS)
})

test('moveBefore: 按 id 移动，过滤视图下也能正确换位', () => {
  // 可见列表只有 a、c（被分类过滤），把 a 拖到 c 的位置
  assert.deepEqual(ids(moveBefore(TOOLS, 'a', 'c')), ['b', 'c', 'a', 'd'])
  assert.deepEqual(ids(moveBefore(TOOLS, 'd', 'b')), ['a', 'd', 'b', 'c'])
})

test('moveBefore: id 不存在或相同则不动', () => {
  assert.equal(moveBefore(TOOLS, 'a', 'a'), TOOLS)
  assert.equal(moveBefore(TOOLS, 'a', 'zzz'), TOOLS)
})

test('idsOf: 提取 id 列表', () => {
  assert.deepEqual(idsOf(TOOLS), ['a', 'b', 'c', 'd'])
  assert.deepEqual(idsOf(null), [])
})

test('sanitizeIds: 去掉非字符串、空值与重复项', () => {
  assert.deepEqual(sanitizeIds(['a', 'a', '', null, 3, 'b']), ['a', 'b'])
  assert.deepEqual(sanitizeIds('nope'), [])
  assert.deepEqual(sanitizeIds(undefined), [])
})
