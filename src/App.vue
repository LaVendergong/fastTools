<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { categories, tools } from './tools'
import MenuBar from './layout/MenuBar.vue'
import Sidebar from './layout/Sidebar.vue'
import Toolbar from './layout/Toolbar.vue'
import ToolGrid from './layout/ToolGrid.vue'
import Dock from './layout/Dock.vue'
import { appBus } from './lib/appBus'
import { useToolOrder } from './lib/useToolOrder'
import { provideI18n } from './lib/useI18n'
import { localizeTool, localizeTools } from './locales/tools.en.js'

// 全局语言状态：子组件通过 useI18n() 取用
const { t, locale } = provideI18n()

const LAST_TOOL_KEY = 'toolbox:lastTool'

const category = ref('all')
const keyword = ref('')
const view = ref('grid')
const activeTool = ref(null)
const toolbarRef = ref(null)

const currentCategory = computed(() => categories.find((c) => c.id === category.value))

// 图标顺序：用户拖过之后按保存的顺序排，新工具追加到末尾
const {
  ordered: orderedTools,
  moveById,
  persist: persistOrder,
  reset: resetOrder,
} = useToolOrder(tools)

// 工具名与描述跟随语言；搜索也在翻译后的文本上做
const localizedTools = computed(() => localizeTools(orderedTools.value, locale.value))

const visibleTools = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  return localizedTools.value.filter(
    (item) =>
      (category.value === 'all' || item.category === category.value) &&
      (!kw || `${item.name}${item.desc}`.toLowerCase().includes(kw)),
  )
})

// 拖动时实时换位，松手才落盘
function onReorder({ fromId, toId }) {
  moveById(fromId, toId)
}
const title = computed(() => {
  if (activeTool.value) return localizeTool(activeTool.value, locale.value).name
  if (currentCategory.value) return t(`categories.${currentCategory.value.id}`)
  return t('app.title')
})

function openTool(tool) {
  // 网格里拿到的是翻译后的副本，这里存回原始对象，标题再按当前语言翻
  activeTool.value = tools.find((item) => item.id === tool.id) || tool
  localStorage.setItem(LAST_TOOL_KEY, tool.id)
}

function openToolById(id) {
  const found = tools.find((t) => t.id === id)
  if (found) openTool(found)
}

function closeTool() {
  activeTool.value = null
  localStorage.removeItem(LAST_TOOL_KEY)
}

function selectCategory(id) {
  category.value = id
  activeTool.value = null
  keyword.value = ''
  localStorage.removeItem(LAST_TOOL_KEY)
}

function onGlobalKey(e) {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    if (activeTool.value) {
      closeTool()
    }
    toolbarRef.value?.focusSearch()
  }
}

onMounted(() => {
  window.addEventListener('keydown', onGlobalKey)
  // 工具之间互相唤起（如文件管理器双击 txt → 文本编辑器）
  appBus.on('open-tool', openToolById)

  // 恢复上次打开的工具
  const lastId = localStorage.getItem(LAST_TOOL_KEY)
  if (!lastId) return
  const found = tools.find((t) => t.id === lastId)
  if (found) {
    activeTool.value = found
    category.value = found.category
  }
})

onBeforeUnmount(() => window.removeEventListener('keydown', onGlobalKey))
</script>

<template>
  <div class="desktop">
    <MenuBar @open-tool="openToolById" @reset-order="resetOrder" />

    <div class="window">
      <Sidebar v-model="category" />

      <div class="content">
        <Toolbar
          ref="toolbarRef"
          v-model:keyword="keyword"
          v-model:view="view"
          :title="title"
          :can-back="!!activeTool"
          @back="closeTool"
        />
        <component :is="activeTool.component" v-if="activeTool" :tool="activeTool" />
        <ToolGrid
          v-else
          :tools="visibleTools"
          :view="view"
          :sortable="true"
          @open="openTool"
          @reorder="onReorder"
          @reorder-end="persistOrder"
        />
      </div>
    </div>

    <Dock @select="selectCategory" />
  </div>
</template>

<style scoped>
.desktop {
  position: relative;
  height: 100%;
  display: flex;
  flex-direction: column;
  padding-bottom: 78px;
}
.window {
  position: relative;
  z-index: 1;
  flex: 1;
  width: calc(100% - 24px);
  max-width: 1240px;
  margin: 6px auto 0;
  display: flex;
  border-radius: 12px;
  overflow: hidden;
  background: var(--window-bg);
  box-shadow: var(--window-shadow), 0 0 0 0.5px var(--border-strong);
}
.content {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
</style>
