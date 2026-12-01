import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clampCrop, cropPixels, moveCrop, presetCrop, resizeCrop } from '../src/tools/image-editor/crop.js'

const box = { x: 0.2, y: 0.2, w: 0.6, h: 0.6 }

test('clampCrop 约束到画布内且不小于最小尺寸', () => {
  assert.deepEqual(clampCrop({ x: -0.2, y: 0.8, w: 0.5, h: 0.5 }), { x: 0, y: 0.5, w: 0.5, h: 0.5 })
  const tiny = clampCrop({ x: 0.5, y: 0.5, w: 0.001, h: 0.001 })
  assert.ok(tiny.w >= 0.04 && tiny.h >= 0.04)
})

test('moveCrop 移动且不越界', () => {
  const moved = moveCrop(box, 0.1, -0.1)
  assert.ok(Math.abs(moved.x - 0.3) < 1e-9)
  assert.ok(Math.abs(moved.y - 0.1) < 1e-9)
  const edge = moveCrop(box, 1, 1)
  assert.equal(edge.x + edge.w, 1)
  assert.equal(edge.y + edge.h, 1)
})

test('resizeCrop 八向手柄改变对应边', () => {
  const e = resizeCrop(box, 'e', 0.1, 0, 0, 200, 100)
  assert.ok(Math.abs(e.w - 0.7) < 1e-9)
  assert.equal(e.x, box.x)

  const nw = resizeCrop(box, 'nw', 0.1, 0.1, 0, 200, 100)
  assert.ok(nw.x > box.x && nw.y > box.y)
  assert.ok(nw.w < box.w && nw.h < box.h)

  const se = resizeCrop(box, 'se', 0.1, 0.1, 0, 200, 100)
  assert.equal(se.x, box.x)
  assert.ok(se.w > box.w && se.h > box.h)
})

test('resizeCrop 角手柄锁定时保持像素宽高比', () => {
  // 图片 200x100，从 1:1 预设框出发
  const start = presetCrop(1, 200, 100)
  const r = resizeCrop(start, 'se', 0.1, 0, 1, 200, 100)
  const pixelRatio = (r.w * 200) / (r.h * 100)
  assert.ok(Math.abs(pixelRatio - 1) < 0.02, `实际比例 ${pixelRatio}`)
})

test('presetCrop 按图片实际尺寸生成真正的比例', () => {
  const square = presetCrop(1, 200, 100)
  assert.ok(Math.abs((square.w * 200) / (square.h * 100) - 1) < 1e-6)

  const wide = presetCrop(16 / 9, 200, 100)
  assert.ok(Math.abs((wide.w * 200) / (wide.h * 100) - 16 / 9) < 1e-6)

  const free = presetCrop(0, 200, 100)
  assert.deepEqual(free, { x: 0.1, y: 0.1, w: 0.8, h: 0.8 })
})

test('cropPixels 换算成像素且不越界', () => {
  assert.deepEqual(cropPixels({ x: 0.1, y: 0.2, w: 0.5, h: 0.5 }, 200, 100), {
    x: 20,
    y: 20,
    w: 100,
    h: 50,
  })
  const edge = cropPixels({ x: 0.9, y: 0.9, w: 0.9, h: 0.9 }, 200, 100)
  assert.equal(edge.x + edge.w, 200)
  assert.equal(edge.y + edge.h, 100)
})
