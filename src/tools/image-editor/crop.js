/**
 * 裁剪框的几何逻辑（纯函数，无 DOM 依赖）。
 * 裁剪框用归一化坐标 { x, y, w, h }，范围 0-1。
 */

const MIN = 0.04

/** 约束裁剪框不越界、不小于最小尺寸 */
export function clampCrop(c) {
  const w = Math.min(1, Math.max(MIN, c.w))
  const h = Math.min(1, Math.max(MIN, c.h))
  return {
    w,
    h,
    x: Math.min(1 - w, Math.max(0, c.x)),
    y: Math.min(1 - h, Math.max(0, c.y)),
  }
}

export function moveCrop(c, dx, dy) {
  return clampCrop({ ...c, x: c.x + dx, y: c.y + dy })
}

/**
 * 八向缩放。handle: nw/n/ne/e/se/s/sw/w。
 * aspect 为像素宽高比（0 表示自由）；给定时保持比例。
 */
export function resizeCrop(c, handle, dx, dy, aspect, imageW, imageH) {
  let { x, y, w, h } = c
  const right = x + w
  const bottom = y + h

  if (handle.includes('w')) {
    x += dx
    w -= dx
  }
  if (handle.includes('e')) w += dx
  if (handle.includes('n')) {
    y += dy
    h -= dy
  }
  if (handle.includes('s')) h += dy

  if (aspect && handle.length === 2) {
    // 归一化比例 → 像素比例 w/h = aspect * imageH / imageW
    const ratio = (aspect * imageH) / imageW
    if (Math.abs(w - c.w) / c.w > Math.abs(h - c.h) / c.h) h = w / ratio
    else w = h * ratio
    if (handle.includes('w')) x = right - w
    if (handle.includes('n')) y = bottom - h
  }

  return clampCrop({ x, y, w, h })
}

/** 按图片实际像素尺寸生成预设裁剪框 */
export function presetCrop(aspect, imageW, imageH) {
  if (!aspect) return { x: 0.1, y: 0.1, w: 0.8, h: 0.8 }
  let pw
  let ph
  if (imageW / imageH > aspect) {
    ph = imageH * 0.8
    pw = ph * aspect
  } else {
    pw = imageW * 0.8
    ph = pw / aspect
  }
  const w = Math.min(1, pw / imageW)
  const h = Math.min(1, ph / imageH)
  return clampCrop({ x: (1 - w) / 2, y: (1 - h) / 2, w, h })
}

/** 归一化坐标 → 像素矩形，并保证不越过边界 */
export function cropPixels(c, width, height) {
  const x = Math.min(width - 1, Math.max(0, Math.round(c.x * width)))
  const y = Math.min(height - 1, Math.max(0, Math.round(c.y * height)))
  return {
    x,
    y,
    w: Math.min(width - x, Math.max(1, Math.round(c.w * width))),
    h: Math.min(height - y, Math.max(1, Math.round(c.h * height))),
  }
}
