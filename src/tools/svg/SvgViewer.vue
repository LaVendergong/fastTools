<script setup>
import { useToolT } from '../../lib/useI18n.js'

const tt = useToolT('svg')

import { computed, reactive, ref } from 'vue'
import { useCopy } from '../../lib/useCopy'
import { formatSize } from '../../lib/format'
import {
  hasEditorJunk,
  isSvg,
  optimizeSvg,
  parseSvgInfo,
  recolor,
  toCssBackground,
  toDataUrl,
  toVueComponent,
} from './svg.js'

const { copied, copy } = useCopy()

const items = ref([])
const activeId = ref('')
const size = ref(160)
const bg = ref('checker')
const tint = ref('')
const pasteOpen = ref(false)
const pasteText = ref('')
const error = ref('')
const dragging = ref(false)
let dragDepth = 0
let seq = 0

const SIZES = [16, 24, 32, 48, 64, 96, 160, 256]
const BGS = [
  { id: 'light', name: tt('浅色') },
  { id: 'dark', name: tt('深色') },
  { id: 'checker', name: tt('棋盘') },
]

const active = computed(() => items.value.find((item) => item.id === activeId.value) || null)

// 预览走 data URL + <img>：SVG 里的脚本不会执行
const previewSrc = computed(() => {
  if (!active.value) return ''
  return toDataUrl(tint.value ? recolor(active.value.source, tint.value) : active.value.source)
})

const optimized = computed(() => (active.value ? optimizeSvg(active.value.source) : ''))
const savedBytes = computed(() => {
  if (!active.value) return 0
  return Math.max(0, active.value.info.bytes - new Blob([optimized.value]).size)
})

function addSource(text, name) {
  const source = String(text || '').trim()
  if (!source) return
  if (!isSvg(source)) {
    error.value = `「${name}」不是 SVG 文件`
    return
  }

  seq += 1
  const item = {
    id: `svg-${seq}`,
    name: name || `icon-${seq}.svg`,
    source,
    info: parseSvgInfo(source),
  }
  items.value = [...items.value, item]
  activeId.value = item.id
  error.value = ''
}

async function onPick(event) {
  const files = Array.from(event.target.files || [])
  for (const file of files) {
    if (file.size > 2 * 1024 * 1024) {
      error.value = `「${file.name}」超过 2 MB`
      continue
    }
    addSource(await file.text(), file.name)
  }
  event.target.value = ''
}

function addPaste() {
  const text = pasteText.value.trim()
  if (!text) return
  addSource(text, `pasted-${items.value.length + 1}.svg`)
  pasteText.value = ''
  pasteOpen.value = false
}

function removeItem(id) {
  items.value = items.value.filter((item) => item.id !== id)
  if (activeId.value === id) activeId.value = items.value[0]?.id || ''
}

function download(source, name) {
  const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 3000)
}

const tintStyle = computed(() => ({ background: bg.value === 'dark' ? '#1c1c1e' : '#ffffff' }))

/* ---------------- 拖入 ---------------- */

function hasFiles(event) {
  const types = event.dataTransfer?.types
  return types ? Array.from(types).includes('Files') : false
}

function onDragEnter(event) {
  if (!hasFiles(event)) return
  event.preventDefault()
  dragDepth += 1
  dragging.value = true
}

function onDragOver(event) {
  if (!hasFiles(event)) return
  event.preventDefault()
  event.dataTransfer.dropEffect = 'copy'
}

function onDragLeave(event) {
  if (!hasFiles(event)) return
  dragDepth = Math.max(0, dragDepth - 1)
  if (!dragDepth) dragging.value = false
}

async function onDrop(event) {
  if (!hasFiles(event)) return
  event.preventDefault()
  dragDepth = 0
  dragging.value = false

  for (const file of Array.from(event.dataTransfer.files || [])) {
    if (!/\.svg$/i.test(file.name)) {
      error.value = `「${file.name}」不是 .svg 文件`
      continue
    }
    addSource(await file.text(), file.name)
  }
}
</script>

<template>
  <div
    class="svgv"
    @dragenter="onDragEnter"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop="onDrop"
  >
    <div class="toolbar">
      <label class="btn primary">
        {{ tt('添加 SVG') }}
        <input type="file" accept=".svg,image/svg+xml" multiple hidden @change="onPick" />
      </label>
      <button class="btn" @click="pasteOpen = !pasteOpen">{{ tt('粘贴代码') }}</button>

      <span class="divider" />

      <label class="field">
        {{ tt('尺寸') }}
        <select v-model.number="size" class="select">
          <option v-for="s in SIZES" :key="s" :value="s">{{ s }}px</option>
        </select>
      </label>

      <div class="segmented">
        <button
          v-for="b in BGS"
          :key="b.id"
          :class="{ on: bg === b.id }"
          @click="bg = b.id"
        >
          {{ b.name }}
        </button>
      </div>

      <label class="field">
        {{ tt('换色') }}
        <input v-model="tint" type="color" class="color" :disabled="!active" />
        <button v-if="tint" class="mini" @click="tint = ''">{{ tt('清除') }}</button>
      </label>

      <span class="spacer" />
      <span class="stat">{{ items.length }} {{ tt('个图标') }}</span>
    </div>

    <div v-if="pasteOpen" class="paste">
      <textarea
        v-model="pasteText"
        class="code"
        spellcheck="false"
        :placeholder="tt('把 <svg ...>...</svg> 粘到这里，支持带 <?xml> 声明的完整文件')"
      />
      <div class="paste-actions">
        <button class="btn" @click="pasteOpen = false">{{ tt('取消') }}</button>
        <button class="btn primary" :disabled="!pasteText.trim()" @click="addPaste">{{ tt('添加') }}</button>
      </div>
    </div>

    <p v-if="error" class="err-bar">{{ error }}</p>

    <div v-if="!items.length" class="empty-state">
      <p class="big">{{ tt('把 .svg 文件拖进来，或点「添加 SVG」') }}</p>
      <p class="small">
        {{ tt('预览通过 &lt;img&gt; 渲染，SVG 里的脚本不会执行。可以直接看宽高、viewBox、元素数与用色。') }}
      </p>
    </div>

    <div v-else class="body">
      <aside class="list">
        <div
          v-for="item in items"
          :key="item.id"
          class="thumb"
          :class="{ on: item.id === activeId }"
          @click="activeId = item.id"
        >
          <img :src="toDataUrl(item.source)" alt="" />
          <div class="thumb-meta">
            <span class="thumb-name">{{ item.name }}</span>
            <span class="thumb-size">{{ formatSize(item.info.bytes) }}</span>
          </div>
          <button class="thumb-del" :title="tt('移除')" @click.stop="removeItem(item.id)">✕</button>
        </div>
      </aside>

      <section v-if="active" class="detail">
        <div class="preview" :class="bg">
          <img :src="previewSrc" :style="{ width: size + 'px', height: size + 'px' }" alt="" />
        </div>

        <div class="scale-row">
          <div v-for="s in [16, 24, 32, 48]" :key="s" class="scale-cell" :class="bg">
            <img
              :src="previewSrc"
              :style="{ width: s + 'px', height: s + 'px' }"
              :title="s + 'px'"
              alt=""
            />
            <span>{{ s }}</span>
          </div>
        </div>

        <div class="info">
          <div class="row">
            <span class="k">{{ tt('文件') }}</span>
            <span class="v mono">{{ active.name }}</span>
          </div>
          <div class="row">
            <span class="k">{{ tt('大小') }}</span>
            <span class="v">
              {{ formatSize(active.info.bytes) }}
              <em v-if="savedBytes > 0">{{ tt('→ 优化后') }} {{ formatSize(active.info.bytes - savedBytes) }}{{ tt('（省') }} {{ formatSize(savedBytes) }}）</em>
            </span>
          </div>
          <div class="row">
            <span class="k">viewBox</span>
            <span class="v mono">{{ active.info.viewBox || tt('（缺失）') }}</span>
          </div>
          <div class="row">
            <span class="k">{{ tt('宽高') }}</span>
            <span class="v mono">
              {{ active.info.width || tt('未声明') }} × {{ active.info.height || tt('未声明') }}
            </span>
          </div>
          <div class="row">
            <span class="k">{{ tt('结构') }}</span>
            <span class="v">{{ active.info.elements }} {{ tt('个元素 ·') }} {{ active.info.paths }} {{ tt('条路径') }}</span>
          </div>
          <div class="row">
            <span class="k">{{ tt('用色') }}</span>
            <span class="v colors">
              <template v-if="active.info.colors.length">
                <span v-for="c in active.info.colors" :key="c" class="swatch" :title="c">
                  <i :style="{ background: c }" />{{ c }}
                </span>
              </template>
              <span v-else class="dim">{{ tt('未指定（继承 currentColor）') }}</span>
            </span>
          </div>
        </div>

        <p v-if="!active.info.scalable" class="warn-bar">
          {{ tt('没有 viewBox，缩放到其他尺寸会变形，建议补上 viewBox=&quot;0 0') }} {{ active.info.width || 24 }} {{ active.info.height || 24 }}"
        </p>
        <p v-if="active.info.hasScript" class="warn-bar">
          {{ tt('检测到 &lt;script&gt; 或事件属性，预览不会执行它们，但导出的文件仍带脚本，建议先清理') }}
        </p>
        <p v-if="active.info.hasExternal" class="warn-bar">
          {{ tt('引用了外部图片或外链资源，离线使用时会缺失') }}
        </p>
        <p v-if="active.info.hasForeign" class="warn-bar">
          {{ tt('含 &lt;foreignObject&gt;，部分浏览器与图标系统不支持') }}
        </p>
        <p v-if="hasEditorJunk(active.source) && savedBytes > 0" class="tip-bar">
          {{ tt('检测到编辑器冗余（注释 / metadata / data-name），「复制优化版」可减掉') }} {{ savedBytes }} {{ tt('字节') }}
        </p>

        <div class="actions">
          <button class="btn" @click="copy(active.source, 'raw')">
            {{ copied === 'raw' ? tt('已复制') : tt('复制 SVG') }}
          </button>
          <button class="btn" @click="copy(optimized, 'opt')">
            {{ copied === 'opt' ? tt('已复制') : tt('复制优化版') }}
          </button>
          <button class="btn" @click="copy(toDataUrl(active.source), 'data')">
            {{ copied === 'data' ? tt('已复制') : tt('复制 DataURL') }}
          </button>
          <button class="btn" @click="copy(toCssBackground(optimized), 'css')">
            {{ copied === 'css' ? tt('已复制') : tt('复制 CSS') }}
          </button>
          <button class="btn" @click="copy(toVueComponent(active.name, active.source), 'vue')">
            {{ copied === 'vue' ? tt('已复制') : tt('复制 Vue 组件') }}
          </button>
          <button class="btn primary" @click="download(optimized, active.name)">{{ tt('下载优化版') }}</button>
        </div>
      </section>
    </div>

    <div v-if="dragging" class="drop-mask">
      <div class="drop-card">
        <span class="drop-icon">◇</span>
        <p class="drop-title">{{ tt('松开导入 SVG') }}</p>
        <p class="drop-sub">{{ tt('支持一次拖入多个 .svg 文件') }}</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.svgv {
  position: relative;
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.toolbar {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.btn {
  display: inline-flex;
  align-items: center;
  padding: 5px 12px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--panel-bg);
  font-size: 11.5px;
  color: var(--text);
  white-space: nowrap;
  cursor: pointer;
}
.btn:hover {
  background: var(--fill-1);
}
.btn.primary {
  border-color: transparent;
  background: var(--accent);
  color: #fff;
}
.btn.primary:hover {
  background: var(--accent-strong);
}
.mini {
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 9.5px;
  color: var(--text-dim);
}
.mini:hover {
  background: var(--fill-1);
}
.divider {
  width: 1px;
  height: 16px;
  background: var(--border);
}
.field {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 10.5px;
  color: var(--text-dim);
  white-space: nowrap;
}
.select {
  padding: 3px 6px;
  border: 1px solid var(--border);
  border-radius: 5px;
  background: var(--panel-bg);
  color: var(--text);
  outline: none;
  font-size: 10.5px;
}
.color {
  width: 26px;
  height: 20px;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: transparent;
  cursor: pointer;
}
.segmented {
  display: flex;
  gap: 2px;
  padding: 2px;
  border-radius: 6px;
  background: var(--fill-2);
}
.segmented button {
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 10px;
  color: var(--text-dim);
}
.segmented button.on {
  background: var(--panel-bg);
  color: var(--text);
  font-weight: 500;
}
.spacer {
  margin-left: auto;
}
.stat {
  font-size: 10.5px;
  color: var(--text-faint);
}
.paste {
  flex: none;
  display: flex;
  gap: 8px;
  align-items: stretch;
}
.paste .code {
  flex: 1;
  min-height: 90px;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--input-bg);
  color: var(--text);
  outline: none;
  resize: vertical;
  font-family: 'SF Mono', Menlo, Consolas, monospace;
  font-size: 10.5px;
  line-height: 1.6;
}
.paste-actions {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.err-bar,
.warn-bar,
.tip-bar {
  flex: none;
  margin: 0;
  padding: 5px 9px;
  border-radius: 7px;
  font-size: 10.5px;
  line-height: 1.6;
}
.err-bar {
  background: var(--danger-soft);
  color: var(--danger);
}
.warn-bar {
  background: var(--warn-soft);
  color: var(--warn);
}
.tip-bar {
  background: var(--accent-soft);
  color: var(--accent);
}
.empty-state {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 30px;
  border: 1.5px dashed var(--border);
  border-radius: 12px;
}
.empty-state .big {
  margin: 0;
  font-size: 13px;
  color: var(--text-dim);
}
.empty-state .small {
  margin: 0;
  max-width: 420px;
  text-align: center;
  font-size: 10.5px;
  line-height: 1.7;
  color: var(--text-faint);
}
.body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 210px 1fr;
  gap: 10px;
}
.list {
  min-height: 0;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel-bg);
}
.thumb {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px;
  border-radius: 8px;
  cursor: pointer;
}
.thumb:hover {
  background: var(--fill-1);
}
.thumb.on {
  background: var(--accent-soft);
}
.thumb img {
  width: 34px;
  height: 34px;
  flex: none;
  padding: 3px;
  border-radius: 6px;
  background: #fff;
  object-fit: contain;
}
.thumb-meta {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.thumb-name {
  font-size: 11px;
  color: var(--text);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.thumb-size {
  font-size: 9.5px;
  color: var(--text-faint);
}
.thumb-del {
  position: absolute;
  top: 4px;
  right: 4px;
  padding: 0 4px;
  border-radius: 4px;
  font-size: 9px;
  color: var(--text-faint);
  opacity: 0;
}
.thumb:hover .thumb-del {
  opacity: 1;
}
.thumb-del:hover {
  background: var(--danger-soft);
  color: var(--danger);
}
.detail {
  min-width: 0;
  min-height: 0;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 9px;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel-bg);
}
.preview {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 200px;
  border-radius: 10px;
  padding: 16px;
}
.preview img {
  display: block;
  object-fit: contain;
}
.light,
.scale-cell.light {
  background: #ffffff;
}
.dark,
.scale-cell.dark {
  background: #1c1c1e;
}
.checker,
.scale-cell.checker {
  background-color: #fff;
  background-image: linear-gradient(45deg, #e6e6e6 25%, transparent 25%),
    linear-gradient(-45deg, #e6e6e6 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #e6e6e6 75%),
    linear-gradient(-45deg, transparent 75%, #e6e6e6 75%);
  background-size: 12px 12px;
  background-position: 0 0, 0 6px, 6px -6px, -6px 0;
}
.scale-row {
  flex: none;
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.scale-cell {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 4px 8px;
  border: 1px solid var(--border);
  border-radius: 7px;
}
.scale-cell span {
  font-size: 9px;
  color: var(--text-faint);
}
.info {
  flex: none;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 6px 18px;
}
.row {
  display: flex;
  gap: 8px;
  font-size: 11px;
  line-height: 1.7;
}
.k {
  width: 58px;
  flex: none;
  color: var(--text-faint);
}
.v {
  min-width: 0;
  color: var(--text);
  word-break: break-all;
}
.v em {
  margin-left: 6px;
  font-style: normal;
  font-size: 10px;
  color: var(--success);
}
.mono {
  font-family: 'SF Mono', Menlo, Consolas, monospace;
  font-size: 10.5px;
}
.colors {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.swatch {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 9.5px;
  color: var(--text-dim);
  font-family: 'SF Mono', Menlo, Consolas, monospace;
}
.swatch i {
  width: 11px;
  height: 11px;
  border: 1px solid var(--border);
  border-radius: 3px;
}
.dim {
  color: var(--text-faint);
}
.actions {
  flex: none;
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  padding-top: 2px;
}
.drop-mask {
  position: absolute;
  inset: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  background: rgba(10, 132, 255, 0.08);
  border: 2px dashed var(--accent);
  pointer-events: none;
}
.drop-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 18px 28px;
  border-radius: 12px;
  background: var(--panel-bg);
  box-shadow: var(--shadow-2);
}
.drop-icon {
  font-size: 22px;
  color: var(--accent);
  line-height: 1;
}
.drop-title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
}
.drop-sub {
  margin: 0;
  font-size: 10.5px;
  color: var(--text-faint);
}
</style>
