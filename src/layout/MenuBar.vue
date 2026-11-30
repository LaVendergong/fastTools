<script setup>
import { onUnmounted, ref } from 'vue'

const menus = ['文件', '编辑', '视图', '工具', '窗口', '帮助']
const emit = defineEmits(['open-tool', 'reset-order'])

const openMenu = ref('')

// 「文件」直接打开文件管理器；「帮助」弹出下拉，其余暂为占位
function onMenuClick(name) {
  if (name === '文件') {
    emit('open-tool', 'files')
    openMenu.value = ''
    return
  }
  if (name === '帮助') {
    openMenu.value = openMenu.value === name ? '' : name
    return
  }
  openMenu.value = ''
}

function resetOrder() {
  emit('reset-order')
  openMenu.value = ''
}

// 点空白处收起下拉
function onDocClick(event) {
  if (!event.target.closest?.('nav')) openMenu.value = ''
}
document.addEventListener('click', onDocClick)
onUnmounted(() => document.removeEventListener('click', onDocClick))

const THEME_KEY = 'toolbox:theme'
const dark = ref(document.documentElement.classList.contains('dark'))

function toggleTheme() {
  dark.value = !dark.value
  document.documentElement.classList.toggle('dark', dark.value)
  localStorage.setItem(THEME_KEY, dark.value ? 'dark' : 'light')
}
const clock = ref('')
const tick = () => {
  const now = new Date()
  clock.value = `${now.getMonth() + 1}月${now.getDate()}日 ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
}
tick()
const timer = setInterval(tick, 10000)
onUnmounted(() => clearInterval(timer))
</script>

<template>
  <header class="menubar">
    <span class="apple" aria-label="Apple">
      <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor">
        <path
          d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z"
        />
      </svg>
    </span>
    <strong class="app-name">工具箱</strong>
    <nav>
      <div v-for="m in menus" :key="m" class="menu-item">
        <button
          :class="{ actionable: m === '文件' || m === '帮助', on: openMenu === m }"
          :title="m === '文件' ? '打开文件管理器' : ''"
          @click="onMenuClick(m)"
        >
          {{ m }}
        </button>

        <div v-if="m === '帮助' && openMenu === '帮助'" class="dropdown">
          <button class="drop-item" @click="resetOrder">
            恢复默认图标顺序
            <span class="drop-hint">拖乱之后点这里复位</span>
          </button>
        </div>
      </div>
    </nav>

    <div class="status">
      <button class="theme" :title="dark ? '切换到浅色' : '切换到深色'" @click="toggleTheme">
        {{ dark ? '☀' : '☾' }}
      </button>
      <span>🔋</span>
      <span>📶</span>
      <span>🔍</span>
      <span class="clock">{{ clock }}</span>
    </div>
  </header>
</template>

<style scoped>
.menubar {
  /* 下拉菜单要盖在窗口之上：backdrop-filter 会自成层叠上下文，这里抬高整条菜单栏 */
  position: relative;
  z-index: 100;
  height: 28px;
  flex: none;
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 0 14px;
  color: #fff;
  background: var(--menubar-bg);
  backdrop-filter: blur(24px);
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
  font-size: 12.5px;
}
.apple {
  display: flex;
}
.app-name {
  font-size: 13px;
  font-weight: 600;
}
nav {
  display: flex;
  gap: 16px;
}
nav button {
  color: rgba(255, 255, 255, 0.92);
  padding: 1px 2px;
  border-radius: 4px;
}
nav button:hover {
  color: #fff;
}
nav button.actionable {
  cursor: pointer;
}
nav button.actionable:hover {
  background: rgba(255, 255, 255, 0.16);
}
nav button.on {
  background: rgba(255, 255, 255, 0.2);
}
.menu-item {
  position: relative;
}
.dropdown {
  position: absolute;
  top: calc(100% + 8px);
  left: -10px;
  z-index: 60;
  min-width: 186px;
  padding: 4px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: var(--panel-bg);
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.22);
}
.drop-item {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 1px;
  width: 100%;
  padding: 6px 9px;
  border-radius: 6px;
  text-align: left;
  font-size: 11.5px;
  color: var(--text);
}
.drop-item:hover {
  background: var(--accent-soft);
  color: var(--accent);
}
.drop-hint {
  font-size: 9.5px;
  color: var(--text-faint);
}
.status {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 12px;
}
.clock {
  font-variant-numeric: tabular-nums;
}
.theme {
  padding: 0 4px;
  font-size: 13px;
  line-height: 1;
  color: rgba(255, 255, 255, 0.92);
  border-radius: 4px;
}
.theme:hover {
  color: #fff;
  background: rgba(255, 255, 255, 0.16);
}
</style>
