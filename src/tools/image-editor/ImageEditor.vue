<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useToolT } from '../../lib/useI18n.js'
import {
  BRUSH_TOOLS,
  SHAPE_TOOLS,
  TOOLS,
  blankCanvas,
  getTool,
  hitTextStroke,
  renderAll,
} from './draw.js'
import { clampCrop, cropPixels, moveCrop, presetCrop, resizeCrop } from './crop.js'
import { hitStroke, moveLayer, strokeBounds, strokeLabel, translateStroke } from './layer.js'

// 工具内部文案：中文原文作为 key，译文在同目录 i18n/en.json
const tt = useToolT('image-editor')

const FILTER_DEFAULTS = { brightness: 100, contrast: 100, saturate: 100, grayscale: 0, blur: 0 }
const SCALES = [25, 50, 75, 100]
const FORMATS = [
  { value: 'image/png', label: 'PNG' },
  { value: 'image/jpeg', label: 'JPEG' },
  { value: 'image/webp', label: 'WebP' },
]
const BRUSH_COLORS = ['#ff3b30', '#ffcc00', '#34c759', '#007aff', '#ffffff', '#000000']

const fileInputEl = ref(null)
const imageEl = ref(null)
const canvasEl = ref(null)
const photo = ref(null) // { src, width, height, name, size, type }

// 绘制状态：笔画只记指令与坐标，撤销时重放，避免存整张图的 dataURL
const tool = ref('none')
const brushColor = ref('#ff3b30')
const brushSize = ref(6)
const shapeFilled = ref(false)
const textSize = ref(24)
const strokes = ref([])
// 文字编辑：index 为 null 表示新建，否则是已有笔画的索引
const textEditing = ref(null)
const textInputEl = ref(null)
// 选择/拖动
const selectedIndex = ref(-1)
let draggingStroke = false
let dragOrigin = null
let drawing = false
let currentStroke = null
const filters = reactive({ ...FILTER_DEFAULTS })
const rotate = ref(0)
const flipH = ref(false)
const flipV = ref(false)
const scale = ref(100)
const format = ref('image/jpeg')
const quality = ref(85)
const exporting = ref(false)
const result = ref(null) // { size, url, width, height, name }
const copied = ref(false)

const supported = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/bmp', 'image/svg+xml']

const filterCss = computed(
  () =>
    `brightness(${filters.brightness}%) contrast(${filters.contrast}%) saturate(${filters.saturate}%) grayscale(${filters.grayscale}%) blur(${filters.blur}px)`,
)

const transformCss = computed(
  () => `rotate(${rotate.value}deg) scaleX(${flipH.value ? -1 : 1}) scaleY(${flipV.value ? -1 : 1})`,
)

const outputSize = computed(() => {
  if (!photo.value) return null
  const w = Math.max(1, Math.round((photo.value.width * scale.value) / 100))
  const h = Math.max(1, Math.round((photo.value.height * scale.value) / 100))
  return rotate.value % 180 === 0 ? { w, h } : { w: h, h: w }
})

const qualityEnabled = computed(() => format.value !== 'image/png')

function formatSize(n) {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1024 / 1024).toFixed(2)} MB`
}

function loadFile(file) {
  if (!file) return
  if (!file.type.startsWith('image/')) return

  const url = URL.createObjectURL(file)
  const image = new Image()
  image.onload = async () => {
    imageEl.value = image
    photo.value = {
      src: url,
      width: image.naturalWidth,
      height: image.naturalHeight,
      name: file.name,
      size: file.size,
      type: file.type,
    }
    strokes.value = []
    result.value = null
    await reset()
    await nextTick()
    syncCanvasSize()
    repaint()
    undoStack.value = []
    redoStack.value = []
    pushSnapshot(0)
  }
  image.src = url
}

function onPick(e) {
  loadFile(e.target.files?.[0])
  e.target.value = ''
}

function onDrop(e) {
  loadFile(e.dataTransfer?.files?.[0])
}

/* ---- 新建画布 ---- */
const showCanvasPanel = ref(false)
const newCanvasWidth = ref(800)
const newCanvasHeight = ref(600)
const newCanvasBg = ref('#ffffff')

function createCanvas() {
  const dataUrl = blankCanvas(newCanvasWidth.value, newCanvasHeight.value, newCanvasBg.value)
  const image = new Image()
  image.onload = async () => {
    imageEl.value = image
    photo.value = {
      src: dataUrl,
      width: image.naturalWidth,
      height: image.naturalHeight,
      name: 'canvas.png',
      size: 0,
      type: 'image/png',
    }
    strokes.value = []
    showCanvasPanel.value = false
    await reset()
    await nextTick()
    syncCanvasSize()
    repaint()
    undoStack.value = []
    redoStack.value = []
    pushSnapshot(0)
  }
  image.src = dataUrl
}

/* ---- 撤销 / 重做 ---- */
const undoStack = ref([])
const redoStack = ref([])
let snapshotTimer = null

function snapshotText() {
  return JSON.stringify({
    filters: { ...filters },
    rotate: rotate.value,
    flipH: flipH.value,
    flipV: flipV.value,
    scale: scale.value,
    strokes: strokes.value,
    image: photo.value
      ? { src: photo.value.src, width: photo.value.width, height: photo.value.height }
      : null,
  })
}

async function applySnapshot(text) {
  const data = JSON.parse(text)
  Object.assign(filters, data.filters)
  rotate.value = data.rotate
  flipH.value = data.flipH
  flipV.value = data.flipV
  scale.value = data.scale
  strokes.value = data.strokes || []
  result.value = null
  if (data.image && data.image.src !== photo.value?.src) {
    const image = new Image()
    await new Promise((resolve) => {
      image.onload = resolve
      image.onerror = resolve
      image.src = data.image.src
    })
    imageEl.value = image
    photo.value = { ...photo.value, ...data.image }
    await nextTick()
    syncCanvasSize()
  }
  await nextTick()
  repaint()
}

function pushSnapshot(delay = 320) {
  clearTimeout(snapshotTimer)
  snapshotTimer = setTimeout(() => {
    const text = snapshotText()
    if (undoStack.value[undoStack.value.length - 1] === text) return
    undoStack.value.push(text)
    if (undoStack.value.length > 60) undoStack.value.shift()
    redoStack.value = []
  }, delay)
}

function undo() {
  if (undoStack.value.length < 2) return
  redoStack.value.push(undoStack.value.pop())
  applySnapshot(undoStack.value[undoStack.value.length - 1])
}

function redo() {
  const next = redoStack.value.pop()
  if (!next) return
  undoStack.value.push(next)
  applySnapshot(next)
}

watch(
  () => [
    filters.brightness,
    filters.contrast,
    filters.saturate,
    filters.grayscale,
    filters.blur,
    rotate.value,
    flipH.value,
    flipV.value,
    scale.value,
  ],
  () => pushSnapshot(),
)

/* ---- 绘制 ---- */
function syncCanvasSize() {
  const c = canvasEl.value
  if (!c || !photo.value) return
  c.width = photo.value.width
  c.height = photo.value.height
}

function repaint() {
  const c = canvasEl.value
  if (!c) return
  const ctx = c.getContext('2d')
  renderAll(ctx, imageEl.value, strokes.value, currentStroke)
  if (tool.value === 'select' && selectedIndex.value >= 0 && strokes.value[selectedIndex.value]) {
    const b = strokeBounds(strokes.value[selectedIndex.value])
    ctx.save()
    ctx.strokeStyle = '#00aaff'
    ctx.lineWidth = Math.max(1, canvasScale())
    ctx.setLineDash([6 * canvasScale(), 4 * canvasScale()])
    ctx.strokeRect(b.x, b.y, b.w, b.h)
    ctx.restore()
  }
}

// pointer 的 offsetX/Y 是元素本地坐标；画布被 CSS 缩放时按比例换算成像素坐标
function pointOf(e) {
  const c = canvasEl.value
  return {
    x: (e.offsetX * c.width) / (c.clientWidth || c.width),
    y: (e.offsetY * c.height) / (c.clientHeight || c.height),
  }
}

function brushPixels() {
  const c = canvasEl.value
  return (brushSize.value * c.width) / (c.clientWidth || c.width)
}

function strokeStyleNow() {
  return {
    color: brushColor.value,
    size: brushPixels(),
    filled: shapeFilled.value,
  }
}

function canvasScale() {
  const c = canvasEl.value
  return c.width / (c.clientWidth || c.width)
}

function onPointerDown(e) {
  const t = getTool(tool.value)
  if (!t || !photo.value || cropMode.value) return
  e.preventDefault()
  const p = pointOf(e)

  if (tool.value === 'select') {
    const from =
      e.altKey && selectedIndex.value >= 0
        ? selectedIndex.value > 0
          ? selectedIndex.value - 1
          : strokes.value.length - 1
        : strokes.value.length - 1
    const hit = hitStroke(strokes.value, p, 4 * canvasScale(), from)
    selectedIndex.value = hit
    if (hit >= 0) {
      canvasEl.value.setPointerCapture?.(e.pointerId)
      draggingStroke = true
      dragOrigin = { p, stroke: strokes.value[hit] }
    }
    repaint()
    return
  }

  if (tool.value === 'text') {
    const hit = hitTextStroke(strokes.value, p, 6 * canvasScale())
    if (hit >= 0) {
      const s = strokes.value[hit]
      textEditing.value = {
        index: hit,
        x: s.x,
        y: s.y,
        value: s.text,
        fontSize: Math.round(s.fontSize / canvasScale()),
      }
    } else {
      textEditing.value = {
        index: null,
        x: p.x,
        y: p.y,
        value: '',
        fontSize: textSize.value,
      }
    }
    nextTick(() => textInputEl.value?.focus())
    return
  }

  canvasEl.value.setPointerCapture?.(e.pointerId)
  currentStroke = t.down(p, strokeStyleNow())
  drawing = true
  repaint()
}

function onPointerMove(e) {
  if (draggingStroke && dragOrigin) {
    const p = pointOf(e)
    const dx = p.x - dragOrigin.p.x
    const dy = p.y - dragOrigin.p.y
    strokes.value[selectedIndex.value] = translateStroke(dragOrigin.stroke, dx, dy)
    repaint()
    return
  }
  if (!drawing || !currentStroke) return
  const t = getTool(tool.value)
  if (!t) return
  const p = pointOf(e)
  if (currentStroke.points) {
    const pts = currentStroke.points
    const prev = pts[pts.length - 1]
    if (Math.abs(p.x - prev.x) + Math.abs(p.y - prev.y) < 0.5) return
  }
  t.move(currentStroke, p)
  repaint()
}

function onPointerUp() {
  if (draggingStroke) {
    draggingStroke = false
    dragOrigin = null
    result.value = null
    pushSnapshot(0)
    repaint()
    return
  }
  if (!drawing) return
  drawing = false
  if (currentStroke) strokes.value.push(currentStroke)
  currentStroke = null
  result.value = null
  pushSnapshot(0)
  repaint()
}

/* ---- 文字编辑 ---- */
function commitText() {
  const edit = textEditing.value
  if (!edit) return
  const value = edit.value.trim()
  const fontSize = Math.max(8, Number(edit.fontSize) || 24) * canvasScale()
  const stroke = {
    type: 'text',
    color: brushColor.value,
    text: value,
    fontSize,
    x: edit.x,
    y: edit.y,
  }
  if (edit.index === null) {
    if (value) strokes.value.push(stroke)
  } else if (value) {
    strokes.value[edit.index] = stroke
  } else {
    strokes.value.splice(edit.index, 1)
  }
  textEditing.value = null
  result.value = null
  pushSnapshot(0)
  repaint()
}

function cancelText() {
  textEditing.value = null
  repaint()
}

function onTextKeydown(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    commitText()
  } else if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    cancelText()
  }
}

function selectTool(next) {
  if (!photo.value) return
  if (textEditing.value) commitText()
  tool.value = tool.value === next ? 'none' : next
  if (tool.value !== 'select') selectedIndex.value = -1
  if (tool.value) cropMode.value = false
  repaint()
}

function changeLayer(direction) {
  if (selectedIndex.value < 0) return
  strokes.value = moveLayer(strokes.value, selectedIndex.value, direction)
  const count = strokes.value.length
  const delta = direction === 'up' ? 1 : direction === 'down' ? -1 : direction === 'front' ? count : 0
  selectedIndex.value = Math.max(0, Math.min(count - 1, selectedIndex.value + delta))
  result.value = null
  pushSnapshot(0)
  repaint()
}

function deleteSelected() {
  if (selectedIndex.value < 0) return
  strokes.value.splice(selectedIndex.value, 1)
  selectedIndex.value = -1
  result.value = null
  pushSnapshot(0)
  repaint()
}

function toggleCrop() {
  cropMode.value = !cropMode.value
  if (cropMode.value) tool.value = 'none'
}

/* ---- 裁剪 ---- */
const cropMode = ref(false)
const crop = reactive({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 })
const cropAspect = ref(0)
const CROP_PRESETS = [
  { label: tt('自由'), aspect: 0 },
  { label: '1:1', aspect: 1 },
  { label: '4:3', aspect: 4 / 3 },
  { label: '16:9', aspect: 16 / 9 },
]

let cropDrag = null

function setPreset(p) {
  cropAspect.value = p.aspect
  Object.assign(crop, presetCrop(p.aspect, photo.value.width, photo.value.height))
}

function onCropDown(e, handle) {
  e.preventDefault()
  e.stopPropagation()
  e.currentTarget.setPointerCapture?.(e.pointerId)
  cropDrag = { handle, sx: e.clientX, sy: e.clientY, orig: { ...crop } }
}

function onCropMove(e) {
  if (!cropDrag) return
  const c = canvasEl.value
  const dx = (e.clientX - cropDrag.sx) / (c.clientWidth || c.width)
  const dy = (e.clientY - cropDrag.sy) / (c.clientHeight || c.height)
  const next =
    cropDrag.handle === 'move'
      ? moveCrop(cropDrag.orig, dx, dy)
      : resizeCrop(
          cropDrag.orig,
          cropDrag.handle,
          dx,
          dy,
          cropAspect.value,
          photo.value.width,
          photo.value.height,
        )
  Object.assign(crop, next)
}

function onCropUp() {
  cropDrag = null
}

function applyCrop() {
  const source = canvasEl.value || imageEl.value
  if (!source || !photo.value) return

  const r = cropPixels(crop, photo.value.width, photo.value.height)
  const canvas = document.createElement('canvas')
  canvas.width = r.w
  canvas.height = r.h
  canvas.getContext('2d').drawImage(source, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h)

  const dataUrl = canvas.toDataURL('image/png')
  const next = new Image()
  next.onload = async () => {
    imageEl.value = next
    photo.value = { ...photo.value, src: dataUrl, width: r.w, height: r.h }
    cropMode.value = false
    tool.value = 'none'
    strokes.value = [] // 绘制像素已烘焙进裁剪结果
    result.value = null
    await nextTick()
    syncCanvasSize()
    repaint()
    pushSnapshot(0)
  }
  next.src = dataUrl
}

async function reset() {
  Object.assign(filters, FILTER_DEFAULTS)
  rotate.value = 0
  flipH.value = false
  flipV.value = false
  scale.value = 100
  cropMode.value = false
  tool.value = 'none'
  strokes.value = []
  result.value = null
  await nextTick()
  repaint()
}

function rotateBy(deg) {
  rotate.value = (rotate.value + deg + 360) % 360
}

async function exportImage() {
  if (!photo.value || !imageEl.value) return
  exporting.value = true

  try {
    const source = canvasEl.value || imageEl.value
    const rotated = rotate.value % 180 !== 0
    const drawW = Math.max(1, Math.round((photo.value.width * scale.value) / 100))
    const drawH = Math.max(1, Math.round((photo.value.height * scale.value) / 100))

    const canvas = document.createElement('canvas')
    canvas.width = rotated ? drawH : drawW
    canvas.height = rotated ? drawW : drawH
    const ctx = canvas.getContext('2d')

    // JPEG 不支持透明，先铺白底
    if (format.value === 'image/jpeg') {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
    }

    ctx.filter = filterCss.value
    ctx.translate(canvas.width / 2, canvas.height / 2)
    ctx.rotate((rotate.value * Math.PI) / 180)
    ctx.scale(flipH.value ? -1 : 1, flipV.value ? -1 : 1)
    ctx.drawImage(source, -drawW / 2, -drawH / 2, drawW, drawH)

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, format.value, quality.value / 100))
    if (!blob) return

    if (result.value) URL.revokeObjectURL(result.value.url)
    const ext = format.value.split('/')[1].replace('jpeg', 'jpg')
    const name = (photo.value.name.replace(/\.[^.]+$/, '') || 'image') + `-edited.${ext}`

    result.value = {
      size: blob.size,
      url: URL.createObjectURL(blob),
      width: canvas.width,
      height: canvas.height,
      name,
      saved: photo.value.size ? Math.round((1 - blob.size / photo.value.size) * 100) : 0,
    }
  } finally {
    exporting.value = false
  }
}

async function copySize() {
  if (!result.value) return
  try {
    await navigator.clipboard.writeText(`${result.value.width}×${result.value.height}, ${formatSize(result.value.size)}`)
    copied.value = true
    setTimeout(() => (copied.value = false), 1200)
  } catch {
    /* 剪贴板不可用时忽略 */
  }
}

/* ---- 菜单栏（参考 PS：分组下拉 + 快捷键） ---- */
const TOOL_KEYS = { select: 'V', pencil: 'P', eraser: 'E', line: 'L', rect: 'R', ellipse: 'O', text: 'T' }
const KEY_TOOL = { v: 'select', p: 'pencil', e: 'eraser', l: 'line', r: 'rect', o: 'ellipse', t: 'text' }

const menus = [
  {
    label: '文件',
    items: [
      { label: '新建画布', key: 'Ctrl+N', action: () => (showCanvasPanel.value = true) },
      { label: '打开图片', key: 'Ctrl+O', action: () => fileInputEl.value?.click() },
      { divider: true },
      { label: '导出', key: 'Ctrl+S', action: exportImage, disabled: () => !photo.value },
      {
        label: '保存到本地',
        action: () => document.querySelector('.result .download')?.click(),
        disabled: () => !result.value,
      },
    ],
  },
  {
    label: '编辑',
    items: [
      { label: '撤销', key: 'Ctrl+Z', action: undo, disabled: () => undoStack.value.length < 2 },
      { label: '重做', key: 'Ctrl+Shift+Z', action: redo, disabled: () => !redoStack.value.length },
      { divider: true },
      { label: '重置', action: reset, disabled: () => !photo.value },
      { label: '复制信息', action: copySize, disabled: () => !result.value },
    ],
  },
  {
    label: '图像',
    items: [
      { label: '旋转 90°', action: () => rotateBy(90), disabled: () => !photo.value },
      { label: '旋转 -90°', action: () => rotateBy(-90), disabled: () => !photo.value },
      { divider: true },
      {
        label: '水平翻转',
        action: () => (flipH.value = !flipH.value),
        checked: () => flipH.value,
        disabled: () => !photo.value,
      },
      {
        label: '垂直翻转',
        action: () => (flipV.value = !flipV.value),
        checked: () => flipV.value,
        disabled: () => !photo.value,
      },
      { divider: true },
      { label: '裁剪', action: toggleCrop, checked: () => cropMode.value, disabled: () => !photo.value },
      { label: '应用裁剪', action: applyCrop, disabled: () => !cropMode.value },
    ],
  },
  {
    label: '工具',
    items: [
      { label: '选择 / 移动', key: 'V', action: () => selectTool('select'), checked: () => tool.value === 'select' },
      { label: '无工具', key: 'Esc', action: () => selectTool('none'), checked: () => tool.value === 'none' },
      { divider: true },
      ...BRUSH_TOOLS.map((t) => ({
        label: t.label,
        key: TOOL_KEYS[t.id],
        action: () => selectTool(t.id),
        checked: () => tool.value === t.id,
        disabled: () => !photo.value,
      })),
      { divider: true },
      { label: '图形工具', section: true },
      ...SHAPE_TOOLS.map((t) => ({
        label: t.label,
        key: TOOL_KEYS[t.id],
        action: () => selectTool(t.id),
        checked: () => tool.value === t.id,
        disabled: () => !photo.value,
      })),
    ],
  },
]

const openMenu = ref(null)

function runMenu(item) {
  openMenu.value = null
  if (!item.disabled?.()) item.action()
}

function onKeydown(e) {
  const tag = e.target?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
  const mod = e.ctrlKey || e.metaKey
  if (mod) {
    const k = e.key.toLowerCase()
    if (k === 'n') {
      e.preventDefault()
      showCanvasPanel.value = true
    } else if (k === 'o') {
      e.preventDefault()
      fileInputEl.value?.click()
    } else if (k === 's') {
      e.preventDefault()
      if (photo.value) exportImage()
    } else if (k === 'z') {
      e.preventDefault()
      if (e.shiftKey) redo()
      else undo()
    }
    return
  }
  if (e.key === 'Escape') {
    openMenu.value = null
    tool.value = 'none'
    cropMode.value = false
    return
  }
  const id = KEY_TOOL[e.key.toLowerCase()]
  if (id && photo.value) selectTool(id)
}

function onDocClick() {
  openMenu.value = null
}

onMounted(() => {
  document.addEventListener('click', onDocClick)
  window.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => {
  document.removeEventListener('click', onDocClick)
  window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div class="editor">
    <div class="menubar" @click.stop>
      <div v-for="m in menus" :key="m.label" class="menu">
        <button
          class="menu-trigger"
          :class="{ on: openMenu === m.label }"
          @click="openMenu = openMenu === m.label ? null : m.label"
        >
          {{ tt(m.label) }}
        </button>
        <div v-if="openMenu === m.label" class="menu-dropdown">
          <template v-for="(item, i) in m.items" :key="i">
            <div v-if="item.divider" class="menu-divider" />
            <div v-else-if="item.section" class="menu-section">{{ tt(item.label) }}</div>
            <button v-else class="menu-item" :disabled="item.disabled?.()" @click="runMenu(item)">
              <span class="menu-check">{{ item.checked?.() ? '✓' : '' }}</span>
              <span class="menu-label">{{ tt(item.label) }}</span>
              <span class="menu-key">{{ item.key || '' }}</span>
            </button>
          </template>
        </div>
      </div>
      <span v-if="photo" class="meta">
        {{ photo.name }} · {{ photo.width }}×{{ photo.height }} · {{ formatSize(photo.size) }}
      </span>
      <input ref="fileInputEl" type="file" accept="image/*" class="hidden" @change="onPick" />
    </div>

    <div v-if="showCanvasPanel" class="canvas-panel">
      <label>{{ tt('宽度') }}<input v-model.number="newCanvasWidth" type="number" min="1" max="8000" /></label>
      <label>{{ tt('高度') }}<input v-model.number="newCanvasHeight" type="number" min="1" max="8000" /></label>
      <label>{{ tt('背景色') }}<input v-model="newCanvasBg" type="color" /></label>
      <button class="tbtn primary" @click="createCanvas">{{ tt('创建画布') }}</button>
      <button class="tbtn" @click="showCanvasPanel = false">{{ tt('取消') }}</button>
    </div>

    <div class="body">
      <div
        class="canvas-area"
        :class="{ empty: !photo }"
        @dragover.prevent
        @drop.prevent="onDrop"
        @click="!photo && fileInputEl?.click()"
      >
        <div v-if="photo" class="photo-wrap">
          <canvas
            ref="canvasEl"
            class="photo"
            :class="{ drawing: tool !== 'none' && !cropMode }"
            :style="{ filter: filterCss, transform: cropMode ? 'none' : transformCss }"
            @pointerdown="onPointerDown"
            @pointermove="onPointerMove"
            @pointerup="onPointerUp"
            @pointercancel="onPointerUp"
          />
          <div
            v-if="cropMode"
            class="crop-mask"
            :style="{
              left: `${crop.x * 100}%`,
              top: `${crop.y * 100}%`,
              width: `${crop.w * 100}%`,
              height: `${crop.h * 100}%`,
            }"
            @pointerdown="onCropDown($event, 'move')"
            @pointermove="onCropMove"
            @pointerup="onCropUp"
            @pointercancel="onCropUp"
          >
            <span class="crop-label">{{ Math.round(crop.w * 100) }}% × {{ Math.round(crop.h * 100) }}%</span>
            <i class="crop-third cv1" />
            <i class="crop-third cv2" />
            <i class="crop-third ch1" />
            <i class="crop-third ch2" />
            <span
              v-for="handle in ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']"
              :key="handle"
              class="crop-handle"
              :class="`h-${handle}`"
              @pointerdown="onCropDown($event, handle)"
              @pointermove.stop="onCropMove"
              @pointerup.stop="onCropUp"
              @pointercancel.stop="onCropUp"
            />
          </div>
          <div
            v-if="textEditing"
            class="text-editor"
            :style="{
              left: `${(textEditing.x / photo.width) * 100}%`,
              top: `${(textEditing.y / photo.height) * 100}%`,
            }"
            @pointerdown.stop
            @click.stop
          >
            <input
              ref="textInputEl"
              v-model="textEditing.value"
              class="text-editor-input"
              :style="{ fontSize: `${textEditing.fontSize}px` }"
              :placeholder="tt('输入文字')"
              @keydown="onTextKeydown"
              @blur="commitText"
            />
            <button class="text-editor-ok" :title="tt('确定')" @click.stop="commitText">✓</button>
          </div>
        </div>
        <div v-else class="placeholder">
          <div class="drop-icon">🖼️</div>
          <p class="drop-title">{{ tt('拖入图片或点击选择') }}</p>
          <p class="drop-sub">{{ tt('支持 PNG / JPEG / WebP / GIF / BMP / SVG，本地处理不上传') }}</p>
        </div>
      </div>

      <div class="side">
        <div class="panel">
          <div class="panel-head"><span class="panel-title">{{ tt('绘制') }}</span></div>
          <div class="pane">
            <div class="crop-row">
              <button
                v-for="t in BRUSH_TOOLS"
                :key="t.id"
                class="tbtn"
                :class="{ on: tool === t.id }"
                :disabled="!photo"
                @click="selectTool(t.id)"
              >
                {{ tt(t.label) }}
              </button>
            </div>
            <div class="ctrl shape-row">
              <label>{{ tt('图形工具') }}</label>
              <select
                class="select"
                :value="SHAPE_TOOLS.some((t) => t.id === tool) ? tool : ''"
                :disabled="!photo"
                @change="selectTool($event.target.value || 'none')"
              >
                <option value="">{{ tt('关闭') }}</option>
                <option v-for="t in SHAPE_TOOLS" :key="t.id" :value="t.id">{{ tt(t.label) }}</option>
              </select>
            </div>
            <div class="ctrl">
              <label>{{ tt('颜色') }}</label>
              <div class="colors">
                <button
                  v-for="c in BRUSH_COLORS"
                  :key="c"
                  class="swatch"
                  :class="{ on: brushColor === c }"
                  :style="{ background: c }"
                  :title="c"
                  @click="brushColor = c"
                />
                <input v-model="brushColor" type="color" class="color-input" />
              </div>
            </div>
            <div class="ctrl">
              <label>{{ tt('粗细') }}</label>
              <input v-model.number="brushSize" type="range" min="1" max="60" />
              <span class="val">{{ brushSize }}px</span>
            </div>
            <div v-if="tool === 'rect' || tool === 'ellipse'" class="ctrl">
              <label>{{ tt('填充') }}</label>
              <input v-model="shapeFilled" type="checkbox" />
              <span class="val">{{ shapeFilled ? tt('实心') : tt('描边') }}</span>
            </div>
            <div v-if="tool === 'text'" class="ctrl">
              <label>{{ tt('字号') }}</label>
              <input v-model.number="textSize" type="range" min="12" max="96" />
              <span class="val">{{ textSize }}px</span>
            </div>
            <p class="hint">
              {{
                tool === 'eraser'
                  ? tt('橡皮擦会擦掉图片像素，选择 PNG 导出可保留透明')
                  : tool === 'text'
                    ? tt('点击画布输入文字，点击已有文字可编辑')
                    : tt('在图片上按住并拖动即可绘制')
              }}
            </p>
          </div>
        </div>

        <div class="panel">
          <div class="panel-head"><span class="panel-title">{{ tt('图层') }}</span></div>
          <div class="pane">
            <div class="crop-row">
              <button class="tbtn" :disabled="selectedIndex < 0" @click="changeLayer('up')">{{ tt('上移') }}</button>
              <button class="tbtn" :disabled="selectedIndex < 0" @click="changeLayer('down')">{{ tt('下移') }}</button>
              <button class="tbtn" :disabled="selectedIndex < 0" @click="changeLayer('front')">{{ tt('置顶') }}</button>
              <button class="tbtn" :disabled="selectedIndex < 0" @click="changeLayer('back')">{{ tt('置底') }}</button>
              <button class="tbtn danger" :disabled="selectedIndex < 0" @click="deleteSelected">{{ tt('删除') }}</button>
            </div>
            <div v-if="!strokes.length" class="hint">{{ tt('暂无绘制元素') }}</div>
            <div v-else class="layer-list">
              <div
                v-for="(s, i) in strokes"
                :key="i"
                class="layer-item"
                :class="{ on: selectedIndex === i }"
                @click="selectTool('select'); selectedIndex = i; repaint()"
              >
                <span class="layer-index">{{ i + 1 }}</span>
                <span class="layer-name">{{ strokeLabel(s) }}</span>
                <span class="layer-desc">{{ s.type === 'text' ? s.text : '' }}</span>
              </div>
            </div>
            <p class="hint">{{ tt('选择工具下可拖动元素，Alt + 点击穿透选择下层，列表越靠下层级越高') }}</p>
          </div>
        </div>

        <div class="panel">
          <div class="panel-head"><span class="panel-title">{{ tt('调整') }}</span></div>
          <div class="pane">
            <div class="crop-row">
              <button
                class="tbtn"
                :class="{ on: cropMode }"
                :disabled="!photo"
                @click="toggleCrop"
              >
                {{ cropMode ? tt('退出裁剪') : tt('裁剪') }}
              </button>
              <template v-if="cropMode">
                <button v-for="p in CROP_PRESETS" :key="p.label" class="chip" @click="setPreset(p)">
                  {{ p.label }}
                </button>
                <button class="tbtn primary" @click="applyCrop">{{ tt('应用') }}</button>
              </template>
            </div>

            <div v-if="cropMode" class="crop-sliders">
              <p class="hint">{{ tt('拖动裁剪框或四角手柄调整范围') }}</p>
              <div class="ctrl">
                <label>{{ tt('水平') }}</label>
                <input v-model.number="crop.x" type="range" min="0" :max="1 - crop.w" step="0.01" />
                <span class="val">{{ Math.round(crop.x * 100) }}%</span>
              </div>
              <div class="ctrl">
                <label>{{ tt('垂直') }}</label>
                <input v-model.number="crop.y" type="range" min="0" :max="1 - crop.h" step="0.01" />
                <span class="val">{{ Math.round(crop.y * 100) }}%</span>
              </div>
              <div class="ctrl">
                <label>{{ tt('宽度') }}</label>
                <input v-model.number="crop.w" type="range" min="0.04" :max="1 - crop.x" step="0.01" />
                <span class="val">{{ Math.round(crop.w * 100) }}%</span>
              </div>
              <div class="ctrl">
                <label>{{ tt('高度') }}</label>
                <input v-model.number="crop.h" type="range" min="0.04" :max="1 - crop.y" step="0.01" />
                <span class="val">{{ Math.round(crop.h * 100) }}%</span>
              </div>
            </div>

            <div class="ctrl">
              <label>{{ tt('亮度') }}</label>
              <input v-model.number="filters.brightness" type="range" min="0" max="200" />
              <span class="val">{{ filters.brightness }}%</span>
            </div>
            <div class="ctrl">
              <label>{{ tt('对比度') }}</label>
              <input v-model.number="filters.contrast" type="range" min="0" max="200" />
              <span class="val">{{ filters.contrast }}%</span>
            </div>
            <div class="ctrl">
              <label>{{ tt('饱和度') }}</label>
              <input v-model.number="filters.saturate" type="range" min="0" max="200" />
              <span class="val">{{ filters.saturate }}%</span>
            </div>
            <div class="ctrl">
              <label>{{ tt('灰度') }}</label>
              <input v-model.number="filters.grayscale" type="range" min="0" max="100" />
              <span class="val">{{ filters.grayscale }}%</span>
            </div>
            <div class="ctrl">
              <label>{{ tt('模糊') }}</label>
              <input v-model.number="filters.blur" type="range" min="0" max="20" step="0.5" />
              <span class="val">{{ filters.blur }}px</span>
            </div>
          </div>
        </div>

        <div class="panel">
          <div class="panel-head"><span class="panel-title">{{ tt('输出') }}</span></div>
          <div class="pane">
            <div class="ctrl">
              <label>{{ tt('格式') }}</label>
              <select v-model="format" class="select">
                <option v-for="f in FORMATS" :key="f.value" :value="f.value">{{ f.label }}</option>
              </select>
              <span class="val">{{ outputSize ? `${outputSize.w}×${outputSize.h}` : '—' }}</span>
            </div>
            <div class="ctrl">
              <label>{{ tt('质量') }}</label>
              <input
                v-model.number="quality"
                type="range"
                min="10"
                max="100"
                :disabled="!qualityEnabled"
              />
              <span class="val">{{ qualityEnabled ? `${quality}%` : '—' }}</span>
            </div>
            <div class="ctrl">
              <label>{{ tt('缩放') }}</label>
              <div class="segmented">
                <button
                  v-for="s in SCALES"
                  :key="s"
                  :class="{ on: scale === s }"
                  @click="scale = s"
                >
                  {{ s }}%
                </button>
              </div>
            </div>

            <button class="export" :disabled="!photo || exporting" @click="exportImage">
              {{ exporting ? tt('导出中…') : tt('导出') }}
            </button>

            <div v-if="result" class="result">
              <p class="result-line">
                <code>{{ formatSize(result.size) }}</code>
                <span v-if="result.saved > 0" class="saved">{{
        tt(tt('比原图小 {n}%'), { n: result.saved })
      }}</span>
              </p>
              <p class="result-sub">
                {{ result.width }}×{{ result.height }} · {{ format.split('/')[1].toUpperCase() }}
              </p>
              <div class="result-actions">
                <a class="download" :href="result.url" :download="result.name">{{ tt('保存到本地') }}</a>
                <button class="copy" @click="copySize">{{ copied ? tt('已复制') : tt('复制信息') }}</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.editor {
  display: flex;
  flex-direction: column;
  gap: 10px;
  height: 100%;
  min-height: 0;
}
.menubar {
  flex: none;
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 4px 8px;
  background: var(--panel-bg);
  border: 1px solid var(--border);
  border-radius: 10px;
  box-shadow: var(--shadow-1);
}
.menu {
  position: relative;
}
.menu-trigger {
  padding: 4px 10px;
  border-radius: 6px;
  font-size: 12px;
  white-space: nowrap;
}
.menu-trigger:hover,
.menu-trigger.on {
  background: var(--hover);
}
.menu-dropdown {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  z-index: 20;
  min-width: 190px;
  padding: 5px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel-bg);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);
}
.menu-divider {
  height: 1px;
  margin: 4px 6px;
  background: var(--border);
}
.menu-section {
  padding: 4px 8px 2px;
  font-size: 10px;
  color: var(--text-dim);
  letter-spacing: 0.5px;
}
.menu-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 5px 8px;
  border-radius: 5px;
  font-size: 12px;
  text-align: left;
  white-space: nowrap;
}
.menu-item:hover:not(:disabled) {
  background: var(--hover);
}
.menu-item:disabled {
  opacity: 0.4;
  cursor: default;
}
.menu-check {
  flex: none;
  width: 12px;
  color: var(--accent);
}
.menu-label {
  flex: 1;
}
.menu-key {
  flex: none;
  font-size: 11px;
  color: var(--text-dim);
}
.tbtn {
  padding: 4px 10px;
  border: 1px solid var(--border);
  border-radius: 6px;
  font-size: 12px;
  white-space: nowrap;
}
.tbtn:hover:not(:disabled) {
  background: var(--hover);
}
.tbtn.on {
  border-color: transparent;
  background: rgba(0, 122, 255, 0.12);
  color: var(--accent);
}
.tbtn:disabled {
  opacity: 0.4;
  cursor: default;
}
.meta {
  margin-left: auto;
  font-size: 11.5px;
  color: var(--text-dim);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.hidden {
  display: none;
}
.body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 1fr 300px;
  gap: 10px;
}
.canvas-area {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  overflow: auto;
  border-radius: 10px;
  background: #3a3a3c;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.06);
}
.canvas-area.empty {
  background: var(--surface-2);
  border: 1.5px dashed rgba(0, 0, 0, 0.18);
  cursor: pointer;
}
.photo-wrap {
  position: relative;
  display: inline-flex;
  max-width: 100%;
  max-height: 100%;
}
.crop-mask {
  position: absolute;
  border: 2px solid #fff;
  box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.45);
  cursor: move;
  touch-action: none;
}
.crop-label {
  position: absolute;
  left: 4px;
  top: 4px;
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--fill-3);
  color: #fff;
  font-size: 10px;
  white-space: nowrap;
  pointer-events: none;
}
.crop-third {
  position: absolute;
  background: rgba(255, 255, 255, 0.35);
  pointer-events: none;
}
.crop-third.cv1,
.crop-third.cv2 {
  top: 0;
  bottom: 0;
  width: 1px;
}
.crop-third.cv1 { left: 33.333%; }
.crop-third.cv2 { left: 66.666%; }
.crop-third.ch1,
.crop-third.ch2 {
  left: 0;
  right: 0;
  height: 1px;
}
.crop-third.ch1 { top: 33.333%; }
.crop-third.ch2 { top: 66.666%; }
.crop-handle {
  position: absolute;
  width: 10px;
  height: 10px;
  background: #fff;
  border: 1px solid #007aff;
  border-radius: 2px;
  transform: translate(-50%, -50%);
  touch-action: none;
}
.crop-handle.h-nw { left: 0; top: 0; cursor: nwse-resize; }
.crop-handle.h-n { left: 50%; top: 0; cursor: ns-resize; }
.crop-handle.h-ne { left: 100%; top: 0; cursor: nesw-resize; }
.crop-handle.h-e { left: 100%; top: 50%; cursor: ew-resize; }
.crop-handle.h-se { left: 100%; top: 100%; cursor: nwse-resize; }
.crop-handle.h-s { left: 50%; top: 100%; cursor: ns-resize; }
.crop-handle.h-sw { left: 0; top: 100%; cursor: nesw-resize; }
.crop-handle.h-w { left: 0; top: 50%; cursor: ew-resize; }
.crop-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  margin-bottom: 8px;
  padding-bottom: 8px;
  border-bottom: 1px dashed var(--border);
}
.crop-row .tbtn.on {
  border-color: transparent;
  background: rgba(0, 122, 255, 0.14);
  color: var(--accent);
}
.chip {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--fill-1);
  font-size: 11px;
  color: var(--text-dim);
}
.chip:hover {
  background: rgba(0, 122, 255, 0.12);
  color: var(--accent);
}
.photo {
  display: block;
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  transition: filter 0.1s ease;
  background: repeating-conic-gradient(#e6e6e8 0% 25%, #fff 0% 50%) 50% / 16px 16px;
  touch-action: none;
}
.photo.drawing {
  cursor: crosshair;
}
.colors {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 5px;
}
.swatch {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 2px solid transparent;
  box-shadow: 0 0 0 1px var(--border);
}
.swatch.on {
  border-color: var(--accent);
}
.color-input {
  width: 24px;
  height: 24px;
  padding: 0;
  border: none;
  background: transparent;
  cursor: pointer;
}
.hint {
  margin: 6px 0 0;
  font-size: 11px;
  line-height: 1.5;
  color: var(--text-dim);
}
.tbtn.danger {
  color: #ff3b30;
}
.layer-list {
  max-height: 150px;
  overflow-y: auto;
  border: 1px solid var(--border);
  border-radius: 6px;
}
.layer-item {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 6px;
  font-size: 11px;
  cursor: pointer;
  border-bottom: 1px solid var(--border);
}
.layer-item:last-child {
  border-bottom: none;
}
.layer-item.on {
  background: rgba(0, 170, 255, 0.14);
  color: var(--accent);
}
.layer-index {
  flex: none;
  width: 16px;
  color: var(--text-dim);
  font-variant-numeric: tabular-nums;
}
.layer-name {
  flex: 1;
}
.layer-desc {
  flex: none;
  max-width: 70px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-dim);
}
.text-input {
  flex: 1;
  min-width: 0;
  padding: 4px 6px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--panel-bg);
  font-size: 12px;
  outline: none;
}
.text-editor {
  position: absolute;
  display: flex;
  align-items: flex-start;
  gap: 2px;
  transform: translateY(-100%);
  z-index: 5;
}
.text-editor-input {
  width: 160px;
  min-width: 120px;
  padding: 2px 4px;
  border: 2px solid var(--accent);
  border-radius: 4px;
  background: var(--panel-bg);
  color: var(--text);
  outline: none;
  font-family: inherit;
}
.text-editor-ok {
  flex: none;
  width: 24px;
  height: 24px;
  border-radius: 4px;
  background: var(--accent);
  color: #fff;
  font-size: 14px;
  line-height: 1;
}
.canvas-panel {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel-bg);
  box-shadow: var(--shadow-1);
}
.canvas-panel label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-dim);
}
.canvas-panel input[type='number'] {
  width: 78px;
  padding: 4px 6px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--panel-bg);
  font-size: 12px;
  outline: none;
}
.canvas-panel input[type='color'] {
  width: 30px;
  height: 24px;
  padding: 0;
  border: none;
  background: transparent;
  cursor: pointer;
}
.placeholder {
  text-align: center;
}
.drop-icon {
  font-size: 34px;
}
.drop-title {
  margin: 8px 0 4px;
  font-size: 14px;
  font-weight: 500;
}
.drop-sub {
  margin: 0;
  font-size: 12px;
  color: var(--text-dim);
}
.side {
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.panel {
  min-height: 0;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel-bg);
  overflow: hidden;
  box-shadow: var(--shadow-1);
}
.panel-head {
  flex: none;
  padding: 6px 10px;
  border-bottom: 1px solid rgba(0, 0, 0, 0.06);
  background: var(--fill-1);
}
.panel-title {
  font-size: 12px;
  font-weight: 600;
}
.pane {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 10px 12px;
}
.ctrl {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 0;
}
.ctrl label {
  flex: none;
  width: 46px;
  font-size: 12px;
  color: var(--text-dim);
}
.shape-row label {
  width: 60px;
}
.ctrl input[type='range'] {
  flex: 1;
  min-width: 0;
  accent-color: var(--accent);
}
.ctrl input[type='range']:disabled {
  opacity: 0.4;
}
.val {
  flex: none;
  width: 54px;
  font-size: 11.5px;
  color: var(--text-dim);
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.select {
  flex: 1;
  padding: 4px 6px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--panel-bg);
  font-size: 12px;
  outline: none;
}
.segmented {
  flex: 1;
  display: flex;
  gap: 2px;
  padding: 2px;
  border-radius: 6px;
  background: var(--fill-1);
}
.segmented button {
  flex: 1;
  padding: 2px 0;
  border-radius: 4px;
  font-size: 11px;
  color: var(--text-dim);
}
.segmented button.on {
  background: var(--panel-bg);
  color: var(--text);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12);
}
.export {
  width: 100%;
  margin-top: 8px;
  padding: 7px 0;
  border-radius: 7px;
  background: var(--accent);
  color: #fff;
  font-size: 12.5px;
  font-weight: 500;
}
.export:hover:not(:disabled) {
  background: var(--accent-strong);
}
.export:disabled {
  opacity: 0.45;
  cursor: default;
}
.result {
  margin-top: 10px;
  padding: 9px 10px;
  border-radius: 8px;
  background: rgba(52, 199, 89, 0.08);
}
.result-line {
  margin: 0;
  display: flex;
  align-items: baseline;
  gap: 8px;
}
.result-line code {
  font-family: 'SF Mono', Menlo, Consolas, monospace;
  font-size: 13px;
  font-weight: 600;
  color: var(--success);
}
.saved {
  font-size: 11px;
  color: var(--success);
}
.result-sub {
  margin: 3px 0 8px;
  font-size: 11px;
  color: var(--text-dim);
}
.result-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}
.download {
  padding: 4px 10px;
  border-radius: 6px;
  background: var(--panel-bg);
  border: 1px solid rgba(29, 122, 52, 0.3);
  color: var(--success);
  font-size: 11.5px;
  text-decoration: none;
}
.download:hover {
  background: rgba(52, 199, 89, 0.12);
}
.copy {
  font-size: 11.5px;
  color: var(--accent);
}
</style>
