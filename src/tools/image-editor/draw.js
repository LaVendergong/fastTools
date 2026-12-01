/**
 * 图片编辑器的绘制逻辑。
 *
 * 工具表、笔画模型与渲染都是纯函数，无 Vue / DOM 依赖；
 * 只有 blankCanvas 需要浏览器环境。组件只负责把指针事件
 * 转发给工具的 down / move 钩子。
 */

/** 工具表：新增工具只需要在这里加一项，必要时给 renderStroke 加一个分支。
 *  group: 'brush' 基础绘制工具（侧栏按钮）；'shape' 图形工具（侧栏下拉）。
 */
export const TOOLS = [
  {
    id: 'select',
    label: '选择',
    group: 'select',
    down: () => null,
    move: () => {},
  },
  {
    id: 'pencil',
    label: '铅笔',
    group: 'brush',
    down: (p, s) => ({ type: 'pencil', color: s.color, size: s.size, points: [p] }),
    move: (stroke, p) => stroke.points.push(p),
  },
  {
    id: 'eraser',
    label: '橡皮擦',
    group: 'brush',
    down: (p, s) => ({ type: 'eraser', color: s.color, size: s.size, points: [p] }),
    move: (stroke, p) => stroke.points.push(p),
  },
  {
    id: 'text',
    label: '文字',
    group: 'brush',
    down: (p, s) => ({
      type: 'text',
      color: s.color,
      text: s.text || '',
      fontSize: s.fontSize,
      x: p.x,
      y: p.y,
    }),
    move: () => {},
  },
  {
    id: 'line',
    label: '直线',
    group: 'shape',
    down: (p, s) => ({ type: 'line', color: s.color, size: s.size, points: [p, p] }),
    move: (stroke, p) => {
      stroke.points[1] = p
    },
  },
  {
    id: 'rect',
    label: '矩形',
    group: 'shape',
    down: (p, s) => ({
      type: 'rect',
      color: s.color,
      size: s.size,
      filled: s.filled,
      rect: { x1: p.x, y1: p.y, x2: p.x, y2: p.y },
    }),
    move: (stroke, p) => {
      stroke.rect.x2 = p.x
      stroke.rect.y2 = p.y
    },
  },
  {
    id: 'ellipse',
    label: '椭圆',
    group: 'shape',
    down: (p, s) => ({
      type: 'ellipse',
      color: s.color,
      size: s.size,
      filled: s.filled,
      rect: { x1: p.x, y1: p.y, x2: p.x, y2: p.y },
    }),
    move: (stroke, p) => {
      stroke.rect.x2 = p.x
      stroke.rect.y2 = p.y
    },
  },
]

/** 侧栏按钮区只显示的基础工具 */
export const BRUSH_TOOLS = TOOLS.filter((t) => t.group === 'brush')

/** 侧栏下拉里的图形工具 */
export const SHAPE_TOOLS = TOOLS.filter((t) => t.group === 'shape')

export function getTool(id) {
  return TOOLS.find((t) => t.id === id) || null
}

/**
 * 命中检测：返回点击位置落在哪个文字笔画上（从后往前找），没有则 -1。
 * 渲染用 textBaseline='top'，所以按 (x, y) 到 (x+w, y+fontSize) 估算命中框。
 */
export function hitTextStroke(strokes, point, tolerance = 6) {
  for (let i = strokes.length - 1; i >= 0; i--) {
    const s = strokes[i]
    if (s.type !== 'text') continue
    const width = (s.text || '').length * (s.fontSize || 24) * 0.6
    if (
      point.x >= s.x - tolerance &&
      point.x <= s.x + width + tolerance &&
      point.y >= s.y - tolerance &&
      point.y <= s.y + (s.fontSize || 24) + tolerance
    ) {
      return i
    }
  }
  return -1
}

/** 拖动方向归一化，支持从右下往左上拉 */
export function normalizeRect(rect) {
  return {
    x: Math.min(rect.x1, rect.x2),
    y: Math.min(rect.y1, rect.y2),
    w: Math.abs(rect.x2 - rect.x1),
    h: Math.abs(rect.y2 - rect.y1),
  }
}

function strokePath(ctx, points, pen) {
  if (!points.length) return
  if (points.length === 1 || pen) {
    ctx.beginPath()
    ctx.arc(points[0].x, points[0].y, ctx.lineWidth / 2, 0, Math.PI * 2)
    ctx.fill()
    return
  }
  ctx.beginPath()
  ctx.moveTo(points[0].x, points[0].y)
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y)
  ctx.stroke()
}

/** 画一笔；橡皮用 destination-out 擦出透明 */
export function renderStroke(ctx, stroke) {
  if (!stroke) return
  ctx.save()
  ctx.globalCompositeOperation = stroke.type === 'eraser' ? 'destination-out' : 'source-over'
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = stroke.color
  ctx.fillStyle = stroke.color
  ctx.lineWidth = stroke.size || 1

  if (stroke.type === 'pencil' || stroke.type === 'eraser') {
    strokePath(ctx, stroke.points || [], false)
  } else if (stroke.type === 'line') {
    strokePath(ctx, stroke.points || [], false)
  } else if (stroke.type === 'rect' || stroke.type === 'ellipse') {
    const r = normalizeRect(stroke.rect || { x1: 0, y1: 0, x2: 0, y2: 0 })
    ctx.beginPath()
    if (stroke.type === 'rect') {
      ctx.rect(r.x, r.y, r.w, r.h)
    } else {
      ctx.ellipse(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, r.h / 2, 0, 0, Math.PI * 2)
    }
    if (stroke.filled) ctx.fill()
    else ctx.stroke()
  } else if (stroke.type === 'text') {
    ctx.font = `${stroke.fontSize || 24}px sans-serif`
    ctx.textBaseline = 'top'
    ctx.fillText(stroke.text || '', stroke.x, stroke.y)
  }
  ctx.restore()
}

/** 重画整张画布：底图 + 已提交笔画 + 正在绘制的笔画（实时预览） */
export function renderAll(ctx, base, strokes, current) {
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'source-over'
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  if (base) ctx.drawImage(base, 0, 0, ctx.canvas.width, ctx.canvas.height)
  ctx.restore()
  for (const stroke of strokes || []) renderStroke(ctx, stroke)
  renderStroke(ctx, current)
}

/** 生成一个空白画布的 data URL，供图片编辑器当作底图加载 */
export function blankCanvas(width, height, background) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = background || '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/png')
}
