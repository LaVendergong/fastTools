import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  BRUSH_TOOLS,
  SHAPE_TOOLS,
  TOOLS,
  getTool,
  hitTextStroke,
  normalizeRect,
  renderStroke,
} from '../src/tools/image-editor/draw.js'

function mockCtx() {
  const calls = []
  const ctx = {
    calls,
    save: () => calls.push(['save']),
    restore: () => calls.push(['restore']),
    beginPath: () => calls.push(['beginPath']),
    moveTo: (x, y) => calls.push(['moveTo', x, y]),
    lineTo: (x, y) => calls.push(['lineTo', x, y]),
    arc: (x, y, r) => calls.push(['arc', x, y, r]),
    rect: (x, y, w, h) => calls.push(['rect', x, y, w, h]),
    ellipse: (...args) => calls.push(['ellipse', ...args]),
    stroke: () => calls.push(['stroke']),
    fill: () => calls.push(['fill']),
    fillText: (t, x, y) => calls.push(['fillText', t, x, y]),
  }
  for (const name of [
    'font',
    'textBaseline',
    'globalCompositeOperation',
    'lineCap',
    'lineJoin',
    'strokeStyle',
    'fillStyle',
    'lineWidth',
  ]) {
    Object.defineProperty(ctx, name, {
      set(value) {
        calls.push([name, value])
      },
    })
  }
  return ctx
}

const style = { color: '#ff0000', size: 4, filled: false, text: 'Hello', fontSize: 24 }

test('工具表包含 7 个工具且 id 唯一', () => {
  assert.equal(TOOLS.length, 7)
  assert.equal(new Set(TOOLS.map((t) => t.id)).size, TOOLS.length)
  assert.deepEqual(
    BRUSH_TOOLS.map((t) => t.id),
    ['pencil', 'eraser', 'text'],
  )
  assert.deepEqual(
    SHAPE_TOOLS.map((t) => t.id),
    ['line', 'rect', 'ellipse'],
  )
  assert.ok(BRUSH_TOOLS.every((t) => t.group === 'brush'))
  assert.ok(SHAPE_TOOLS.every((t) => t.group === 'shape'))
  assert.equal(getTool('nope'), null)
})

test('normalizeRect 支持从任意方向拖动', () => {
  assert.deepEqual(normalizeRect({ x1: 10, y1: 20, x2: 50, y2: 80 }), { x: 10, y: 20, w: 40, h: 60 })
  assert.deepEqual(normalizeRect({ x1: 50, y1: 80, x2: 10, y2: 20 }), { x: 10, y: 20, w: 40, h: 60 })
})

test('铅笔追加点，橡皮同样记录为点序列', () => {
  for (const id of ['pencil', 'eraser']) {
    const t = getTool(id)
    const s = t.down({ x: 1, y: 2 }, style)
    assert.equal(s.type, id)
    assert.deepEqual(s.points, [{ x: 1, y: 2 }])
    t.move(s, { x: 3, y: 4 })
    assert.deepEqual(s.points, [{ x: 1, y: 2 }, { x: 3, y: 4 }])
  }
})

test('直线只更新终点', () => {
  const t = getTool('line')
  const s = t.down({ x: 1, y: 1 }, style)
  assert.deepEqual(s.points, [{ x: 1, y: 1 }, { x: 1, y: 1 }])
  t.move(s, { x: 9, y: 9 })
  assert.deepEqual(s.points, [{ x: 1, y: 1 }, { x: 9, y: 9 }])
})

test('矩形与椭圆拖动更新终点并保留填充设置', () => {
  for (const id of ['rect', 'ellipse']) {
    const t = getTool(id)
    const s = t.down({ x: 2, y: 3 }, { ...style, filled: true })
    t.move(s, { x: 8, y: 11 })
    assert.deepEqual(s.rect, { x1: 2, y1: 3, x2: 8, y2: 11 })
    assert.equal(s.filled, true)
  }
})

test('橡皮渲染使用 destination-out', () => {
  const ctx = mockCtx()
  renderStroke(ctx, { type: 'eraser', color: '#000', size: 8, points: [{ x: 1, y: 1 }, { x: 2, y: 2 }] })
  assert.ok(ctx.calls.some(([k, v]) => k === 'globalCompositeOperation' && v === 'destination-out'))
})

test('填充形状调用 fill，描边形状调用 stroke', () => {
  const base = { type: 'rect', color: '#000', size: 2, rect: { x1: 0, y1: 0, x2: 10, y2: 5 } }
  const filled = mockCtx()
  renderStroke(filled, { ...base, filled: true })
  assert.ok(filled.calls.some(([k]) => k === 'fill'))
  assert.ok(filled.calls.some(([k, ...args]) => k === 'rect' && args.join(',') === '0,0,10,5'))

  const outline = mockCtx()
  renderStroke(outline, { ...base, filled: false })
  assert.ok(outline.calls.some(([k]) => k === 'stroke'))
  assert.ok(!outline.calls.some(([k]) => k === 'fill'))
})

test('文字渲染写入 fillText 与字号', () => {
  const ctx = mockCtx()
  renderStroke(ctx, { type: 'text', color: '#000', text: 'Hello', fontSize: 32, x: 5, y: 6 })
  assert.ok(ctx.calls.some(([k, v]) => k === 'font' && v === '32px sans-serif'))
  assert.ok(ctx.calls.some(([k, ...args]) => k === 'fillText' && args.join(',') === 'Hello,5,6'))
})

test('文字命中检测找到对应笔画', () => {
  const strokes = [
    { type: 'pencil', points: [{ x: 10, y: 10 }] },
    { type: 'text', text: 'Hi', fontSize: 24, x: 100, y: 50 },
    { type: 'text', text: 'Ok', fontSize: 24, x: 200, y: 80 },
  ]
  assert.equal(hitTextStroke(strokes, { x: 105, y: 60 }), 1)
  assert.equal(hitTextStroke(strokes, { x: 205, y: 90 }), 2)
  assert.equal(hitTextStroke(strokes, { x: 10, y: 10 }), -1)
  assert.equal(hitTextStroke(strokes, { x: 500, y: 500 }), -1)
})

test('文字命中检测返回最上层重叠的文字', () => {
  const strokes = [
    { type: 'text', text: 'A', fontSize: 20, x: 10, y: 10 },
    { type: 'text', text: 'B', fontSize: 20, x: 10, y: 10 },
  ]
  assert.equal(hitTextStroke(strokes, { x: 15, y: 20 }), 1)
})
