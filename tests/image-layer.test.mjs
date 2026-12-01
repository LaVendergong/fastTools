import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hitStroke, moveLayer, strokeBounds, strokeLabel, translateStroke } from '../src/tools/image-editor/layer.js'

const strokes = [
  { type: 'pencil', color: '#000', size: 6, points: [{ x: 10, y: 10 }, { x: 50, y: 10 }] },
  { type: 'rect', color: '#f00', size: 2, rect: { x1: 60, y1: 20, x2: 100, y2: 60 } },
  { type: 'ellipse', color: '#0f0', size: 2, rect: { x1: 110, y1: 20, x2: 150, y2: 60 } },
  { type: 'text', color: '#00f', text: 'Hi', fontSize: 24, x: 160, y: 40 },
]

test('命中检测：线条、矩形、椭圆、文字', () => {
  assert.equal(hitStroke(strokes, { x: 30, y: 11 }), 0)
  assert.equal(hitStroke(strokes, { x: 80, y: 40 }), -1) // 描边矩形内部不命中
  assert.equal(hitStroke(strokes, { x: 60, y: 40 }), 1) // 边框命中
  assert.equal(hitStroke(strokes, { x: 130, y: 40 }), -1) // 描边椭圆内部不命中
  assert.equal(hitStroke(strokes, { x: 130, y: 20 }), 2) // 椭圆轮廓命中
  assert.equal(hitStroke(strokes, { x: 170, y: 50 }), 3)
  assert.equal(hitStroke(strokes, { x: 500, y: 500 }), -1)
})

test('填充形状命中内部', () => {
  const filled = [
    { type: 'rect', filled: true, rect: { x1: 0, y1: 0, x2: 100, y2: 100 } },
    { type: 'ellipse', filled: true, rect: { x1: 200, y1: 0, x2: 300, y2: 100 } },
  ]
  assert.equal(hitStroke(filled, { x: 50, y: 50 }), 0)
  assert.equal(hitStroke(filled, { x: 250, y: 50 }), 1)
})

test('from 参数穿透选择下层元素', () => {
  const overlap = [
    { type: 'text', text: 'A', fontSize: 20, x: 10, y: 10 },
    { type: 'text', text: 'B', fontSize: 20, x: 10, y: 10 },
  ]
  assert.equal(hitStroke(overlap, { x: 15, y: 20 }), 1)
  assert.equal(hitStroke(overlap, { x: 15, y: 20 }, 4, 0), 0)
})

test('命中检测返回最上层元素', () => {
  const overlap = [
    { type: 'text', text: 'A', fontSize: 20, x: 10, y: 10 },
    { type: 'text', text: 'B', fontSize: 20, x: 10, y: 10 },
  ]
  assert.equal(hitStroke(overlap, { x: 15, y: 20 }), 1)
})

test('平移线条保留所有点', () => {
  const moved = translateStroke(strokes[0], 5, -3)
  assert.deepEqual(moved.points, [{ x: 15, y: 7 }, { x: 55, y: 7 }])
  assert.deepEqual(strokes[0].points, [{ x: 10, y: 10 }, { x: 50, y: 10 }])
})

test('平移形状与文字', () => {
  assert.deepEqual(translateStroke(strokes[1], 10, 20).rect, { x1: 70, y1: 40, x2: 110, y2: 80 })
  const text = translateStroke(strokes[3], -10, 5)
  assert.equal(text.x, 150)
  assert.equal(text.y, 45)
})

test('包围盒覆盖各类元素', () => {
  assert.deepEqual(strokeBounds(strokes[0]), { x: 7, y: 7, w: 46, h: 6 })
  assert.deepEqual(strokeBounds(strokes[1]), { x: 60, y: 20, w: 40, h: 40 })
  assert.equal(strokeBounds(strokes[3]).w > 0, true)
})

test('层序调整：上下移动与置顶置底', () => {
  const ids = ['a', 'b', 'c', 'd']
  assert.deepEqual(moveLayer(ids, 1, 'up'), ['a', 'c', 'b', 'd'])
  assert.deepEqual(moveLayer(ids, 2, 'down'), ['a', 'c', 'b', 'd'])
  assert.deepEqual(moveLayer(ids, 0, 'front'), ['b', 'c', 'd', 'a'])
  assert.deepEqual(moveLayer(ids, 3, 'back'), ['d', 'a', 'b', 'c'])
  assert.deepEqual(moveLayer(ids, 5, 'up'), ids)
})

test('图层名称可读', () => {
  assert.equal(strokeLabel(strokes[1]), '矩形')
  assert.equal(strokeLabel(strokes[3]), '文字')
})
