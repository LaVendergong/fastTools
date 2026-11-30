<script setup>
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import { useI18n } from '../lib/useI18n'

const { t } = useI18n()

const props = defineProps({
  tools: { type: Array, required: true },
  view: { type: String, default: 'grid' },
  sortable: { type: Boolean, default: false },
})
const emit = defineEmits(['open', 'reorder', 'reorder-end'])

const rootEl = ref(null)

// 拖动状态：ghost 跟着鼠标，原卡片留一个半透明占位
const drag = reactive({
  active: false,
  tool: null,
  x: 0,
  y: 0,
  offsetX: 0,
  offsetY: 0,
  width: 0,
  height: 0,
})

let pending = null // 按下但还没超过阈值
let suppressClick = false
let scrollTimer = 0

const dragId = computed(() => drag.tool?.id || '')

function canDrag() {
  return props.sortable && props.view === 'grid'
}

function onPointerDown(event, tool) {
  if (!canDrag()) return
  if (event.pointerType === 'mouse' && event.button !== 0) return
  if (event.target.closest('a, input, textarea')) return

  const el = event.currentTarget
  const rect = el.getBoundingClientRect()
  pending = {
    tool,
    startX: event.clientX,
    startY: event.clientY,
    offsetX: event.clientX - rect.left,
    offsetY: event.clientY - rect.top,
    width: rect.width,
    height: rect.height,
    pointerId: event.pointerId,
  }

  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pointercancel', onPointerUp)
}

function startDrag(event) {
  drag.active = true
  drag.tool = pending.tool
  drag.width = pending.width
  drag.height = pending.height
  drag.offsetX = pending.offsetX
  drag.offsetY = pending.offsetY
  drag.x = event.clientX
  drag.y = event.clientY
  document.body.classList.add('is-sorting')
}

/**
 * 指针落在第几个槽位上。
 * 用 offsetLeft/offsetTop（布局坐标，不受 transform 影响），
 * 因为换位动画期间卡片正被 translate 移走，elementFromPoint 会命中错位元素。
 */
function slotIndexAt(clientX, clientY) {
  const box = rootEl.value
  if (!box) return -1

  const rect = box.getBoundingClientRect()
  const px = clientX - rect.left + box.scrollLeft
  const py = clientY - rect.top + box.scrollTop

  const cards = box.querySelectorAll('.card')
  let best = -1
  let bestScore = Infinity

  cards.forEach((el, index) => {
    const cx = el.offsetLeft + el.offsetWidth / 2
    const cy = el.offsetTop + el.offsetHeight / 2
    // 纵向权重更大：先在同一行里找最近的，避免斜着跳到隔壁行
    const score = Math.abs(cy - py) * 1000 + Math.abs(cx - px)
    if (score < bestScore) {
      bestScore = score
      best = index
    }
  })

  return best
}

function onPointerMove(event) {
  if (!pending) return

  if (!drag.active) {
    const moved = Math.hypot(event.clientX - pending.startX, event.clientY - pending.startY)
    if (moved < 6) return // 阈值内当作点击，不进入拖动
    startDrag(event)
  }

  event.preventDefault()
  drag.x = event.clientX
  drag.y = event.clientY

  const slot = slotIndexAt(event.clientX, event.clientY)
  const targetId = slot >= 0 ? props.tools[slot]?.id : ''
  if (targetId && targetId !== dragId.value) {
    emit('reorder', { fromId: dragId.value, toId: targetId })
  }

  autoScroll(event.clientY)
}

function autoScroll(clientY) {
  const box = rootEl.value
  if (!box) return

  const rect = box.getBoundingClientRect()
  const edge = 64
  let delta = 0
  if (clientY < rect.top + edge) delta = -14
  else if (clientY > rect.bottom - edge) delta = 14
  if (!delta) return

  // 拖动时用 rAF 连续滚动，松手后停止
  if (scrollTimer) return
  const step = () => {
    if (!drag.active) {
      scrollTimer = 0
      return
    }
    box.scrollTop += delta
    scrollTimer = requestAnimationFrame(step)
  }
  scrollTimer = requestAnimationFrame(step)
}

function stopAutoScroll() {
  if (scrollTimer) {
    cancelAnimationFrame(scrollTimer)
    scrollTimer = 0
  }
}

function onPointerUp() {
  const wasDragging = drag.active
  cleanup()

  if (wasDragging) {
    // 拖完会紧接着触发 click，这里挡掉，避免误开工具
    suppressClick = true
    setTimeout(() => (suppressClick = false), 0)
    emit('reorder-end')
  }
}

function cleanup() {
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', onPointerUp)
  window.removeEventListener('pointercancel', onPointerUp)
  stopAutoScroll()
  drag.active = false
  drag.tool = null
  pending = null
  document.body.classList.remove('is-sorting')
}

function onClick(tool) {
  if (suppressClick) return
  if (drag.active) return
  emit('open', tool)
}

onBeforeUnmount(() => {
  cleanup()
})

const ghostStyle = computed(() => ({
  width: `${drag.width}px`,
  height: `${drag.height}px`,
  transform: `translate3d(${drag.x - drag.offsetX}px, ${drag.y - drag.offsetY}px, 0)`,
}))
</script>

<template>
  <div ref="rootEl" class="scroll">
    <p v-if="!tools.length" class="empty">{{ t('grid.empty') }}</p>

    <TransitionGroup v-else-if="view === 'grid'" name="tile" tag="div" class="grid">
      <button
        v-for="t in tools"
        :key="t.id"
        class="card"
        :class="{ sorting: drag.active && drag.tool?.id === t.id }"
        :data-id="t.id"
        @pointerdown="onPointerDown($event, t)"
        @click="onClick(t)"
      >
        <AppIcon :glyph="t.glyph" :hue="t.hue" :size="56" />
        <span class="name">{{ t.name }}</span>
        <span class="desc">{{ t.desc }}</span>
      </button>
    </TransitionGroup>

    <div v-else class="list">
      <button v-for="t in tools" :key="t.id" class="line" @click="onClick(t)">
        <AppIcon :glyph="t.glyph" :hue="t.hue" :size="22" />
        <span class="name">{{ t.name }}</span>
        <span class="desc">{{ t.desc }}</span>
      </button>
    </div>

    <!-- 跟随鼠标的悬浮卡片 -->
    <div v-if="drag.active && drag.tool" class="ghost" :style="ghostStyle">
      <AppIcon :glyph="drag.tool.glyph" :hue="drag.tool.hue" :size="56" />
      <span class="name">{{ drag.tool.name }}</span>
      <span class="desc">{{ drag.tool.desc }}</span>
    </div>
  </div>
</template>

<style scoped>
.scroll {
  /* 作为卡片的 offsetParent，拖动时才能拿到稳定的布局坐标 */
  position: relative;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 20px;
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(118px, 1fr));
  gap: 22px 14px;
  align-content: start;
}
.card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 8px 6px;
  border-radius: 8px;
  /* 拖动时不要触发浏览器的滚动手势 / 长按选中 */
  touch-action: manipulation;
  user-select: none;
  cursor: grab;
}
.card:hover {
  background: var(--fill-1);
}
.card.sorting {
  opacity: 0.25;
  cursor: grabbing;
}
.card .name {
  font-weight: 500;
  color: var(--text);
}
.card .desc {
  font-size: 11px;
  line-height: 1.4;
  color: var(--text-dim);
  text-align: center;
}

/* 其余卡片让位时的位移过渡（TransitionGroup 的 FLIP） */
.tile-move {
  transition: transform 0.26s cubic-bezier(0.22, 0.61, 0.36, 1);
}

.ghost {
  position: fixed;
  top: 0;
  left: 0;
  z-index: 9999;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 8px 6px;
  border-radius: 12px;
  background: var(--panel-bg);
  box-shadow: 0 14px 32px rgba(0, 0, 0, 0.24), 0 2px 6px rgba(0, 0, 0, 0.12);
  pointer-events: none;
  will-change: transform;
  transform-origin: center;
  animation: pop 0.16s ease-out;
}
.ghost .name {
  font-weight: 500;
  color: var(--text);
}
.ghost .desc {
  font-size: 11px;
  line-height: 1.4;
  color: var(--text-dim);
  text-align: center;
}
@keyframes pop {
  from {
    opacity: 0.6;
    scale: 0.96;
  }
  to {
    opacity: 1;
    scale: 1.04;
  }
}

.list {
  display: flex;
  flex-direction: column;
}
.line {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 7px 8px;
  border-radius: 6px;
  text-align: left;
}
.line:hover {
  background: var(--hover);
}
.line .name {
  width: 130px;
  flex: none;
  font-weight: 500;
}
.line .desc {
  color: var(--text-dim);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.empty {
  margin: 40px 0;
  text-align: center;
  color: var(--text-dim);
}
</style>
