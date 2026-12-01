/**
 * 绘制元素的层级与变换逻辑（纯函数，无 DOM 依赖）。
 * strokes 数组顺序即叠放顺序：索引越大越靠上层。
 */

function distToSegment(p, a, b) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  if (!len2) return Math.hypot(p.x - a.x, p.y - a.y)
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

function hitPoints(points, size, point, tolerance) {
  const pad = (size || 1) / 2 + tolerance
  if (points.length === 1) return Math.hypot(point.x - points[0].x, point.y - points[0].y) <= pad
  for (let i = 1; i < points.length; i++) {
    if (distToSegment(point, points[i - 1], points[i]) <= pad) return true
  }
  return false
}

function hitRect(rect, point, tolerance, filled) {
  const left = Math.min(rect.x1, rect.x2)
  const right = Math.max(rect.x1, rect.x2)
  const top = Math.min(rect.y1, rect.y2)
  const bottom = Math.max(rect.y1, rect.y2)
  if (filled) {
    return (
      point.x >= left - tolerance &&
      point.x <= right + tolerance &&
      point.y >= top - tolerance &&
      point.y <= bottom + tolerance
    )
  }
  // 描边：只命中四条边附近，内部不拦截下层元素
  const nearX = point.x >= left - tolerance && point.x <= right + tolerance
  const nearY = point.y >= top - tolerance && point.y <= bottom + tolerance
  const nearH = Math.abs(point.x - left) <= tolerance || Math.abs(point.x - right) <= tolerance
  const nearV = Math.abs(point.y - top) <= tolerance || Math.abs(point.y - bottom) <= tolerance
  return (nearX && nearV) || (nearY && nearH)
}

function hitEllipse(rect, point, tolerance, filled) {
  const cx = (rect.x1 + rect.x2) / 2
  const cy = (rect.y1 + rect.y2) / 2
  const rx = Math.abs(rect.x2 - rect.x1) / 2
  const ry = Math.abs(rect.y2 - rect.y1) / 2
  if (!rx || !ry) return false
  const d = Math.sqrt(((point.x - cx) / rx) ** 2 + ((point.y - cy) / ry) ** 2)
  if (filled) return d <= 1 + tolerance / Math.min(rx, ry)
  // 描边：命中轮廓附近
  const band = tolerance / Math.min(rx, ry) + 0.06
  return Math.abs(d - 1) <= band
}

function hitText(stroke, point, tolerance) {
  const width = (stroke.text || '').length * (stroke.fontSize || 24) * 0.6
  return (
    point.x >= stroke.x - tolerance &&
    point.x <= stroke.x + width + tolerance &&
    point.y >= stroke.y - tolerance &&
    point.y <= stroke.y + (stroke.fontSize || 24) + tolerance
  )
}

/** 命中检测：从最上层往下找，返回索引，没命中返回 -1。
 *  from 指定起始索引，用于穿透选择下层元素。
 */
export function hitStroke(strokes, point, tolerance = 4, from = strokes.length - 1) {
  for (let i = Math.min(from, strokes.length - 1); i >= 0; i--) {
    const s = strokes[i]
    let hit = false
    if (s.type === 'pencil' || s.type === 'eraser' || s.type === 'line') {
      hit = hitPoints(s.points || [], s.size, point, tolerance)
    } else if (s.type === 'rect') {
      hit = hitRect(s.rect || { x1: 0, y1: 0, x2: 0, y2: 0 }, point, tolerance, !!s.filled)
    } else if (s.type === 'ellipse') {
      hit = hitEllipse(s.rect || { x1: 0, y1: 0, x2: 0, y2: 0 }, point, tolerance, !!s.filled)
    } else if (s.type === 'text') {
      hit = hitText(s, point, tolerance)
    }
    if (hit) return i
  }
  return -1
}

/** 平移一个绘制元素，返回新对象（不修改原对象） */
export function translateStroke(stroke, dx, dy) {
  const next = { ...stroke }
  if (next.points) next.points = next.points.map((p) => ({ x: p.x + dx, y: p.y + dy }))
  if (next.rect) {
    next.rect = {
      x1: next.rect.x1 + dx,
      y1: next.rect.y1 + dy,
      x2: next.rect.x2 + dx,
      y2: next.rect.y2 + dy,
    }
  }
  if (next.type === 'text') {
    next.x += dx
    next.y += dy
  }
  return next
}

/** 元素的包围盒，用于画选中框 */
export function strokeBounds(stroke) {
  if (stroke.points?.length) {
    const xs = stroke.points.map((p) => p.x)
    const ys = stroke.points.map((p) => p.y)
    const pad = (stroke.size || 1) / 2
    return {
      x: Math.min(...xs) - pad,
      y: Math.min(...ys) - pad,
      w: Math.max(...xs) - Math.min(...xs) + pad * 2,
      h: Math.max(...ys) - Math.min(...ys) + pad * 2,
    }
  }
  if (stroke.rect) {
    return {
      x: Math.min(stroke.rect.x1, stroke.rect.x2),
      y: Math.min(stroke.rect.y1, stroke.rect.y2),
      w: Math.abs(stroke.rect.x2 - stroke.rect.x1),
      h: Math.abs(stroke.rect.y2 - stroke.rect.y1),
    }
  }
  if (stroke.type === 'text') {
    return {
      x: stroke.x,
      y: stroke.y,
      w: (stroke.text || '').length * (stroke.fontSize || 24) * 0.6,
      h: stroke.fontSize || 24,
    }
  }
  return { x: 0, y: 0, w: 0, h: 0 }
}

/** 调整层序：up 上移一层，down 下移一层，front 置顶，back 置底 */
export function moveLayer(strokes, index, direction) {
  if (index < 0 || index >= strokes.length) return strokes.slice()
  const next = strokes.slice()
  const [item] = next.splice(index, 1)
  let target = index
  if (direction === 'up') target = Math.min(next.length, index + 1)
  else if (direction === 'down') target = Math.max(0, index - 1)
  else if (direction === 'front') target = next.length
  else if (direction === 'back') target = 0
  next.splice(target, 0, item)
  return next
}

/** 元素在图层面板里的显示名 */
export function strokeLabel(stroke) {
  const names = {
    pencil: '画笔',
    eraser: '橡皮擦',
    line: '直线',
    rect: '矩形',
    ellipse: '椭圆',
    text: '文字',
  }
  return names[stroke.type] || stroke.type
}
