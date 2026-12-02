<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useToolT } from '../../lib/useI18n.js'
import { BUILTIN_SITES, GROUPS } from './sites'
import { TREASURES } from './treasures'
import { createWriter, readJSON } from '../../lib/storage'

const tt = useToolT('nav')

const STORAGE_KEY = 'toolbox:nav'
const saved = readJSON(STORAGE_KEY)

const custom = ref(Array.isArray(saved.custom) ? saved.custom : [])
const group = ref('all')
const keyword = ref('')
const dialogVisible = ref(false)
const editing = ref(null)
const importEl = ref(null)
const importMessage = ref('')
const clock = ref('')
const activeIndex = ref(0)
const searchEl = ref(null)
const scrollEl = ref(null)
const exploreMode = ref(false)
const treasureBatch = ref([])

const form = reactive({ name: '', url: '', group: 'custom', desc: '' })

// 分组色引用 CSS 变量，浅色/深色两套在样式中定义，跟随系统主题
const GROUP_TINT = {
  hot: 'var(--tint-hot)',
  search: 'var(--tint-search)',
  ai: 'var(--tint-ai)',
  dev: 'var(--tint-dev)',
  design: 'var(--tint-design)',
  doc: 'var(--tint-doc)',
  efficiency: 'var(--tint-efficiency)',
  learn: 'var(--tint-learn)',
  media: 'var(--tint-media)',
  life: 'var(--tint-life)',
  cloud: 'var(--tint-cloud)',
  security: 'var(--tint-security)',
  custom: 'var(--tint-custom)',
}

let clockTimer = null
function tick() {
  clock.value = new Date().toLocaleTimeString('zh-CN', { hour12: false })
}

const allSites = computed(() => {
  const seen = new Set()
  const out = []
  for (const s of [...BUILTIN_SITES, ...custom.value.map((x) => ({ ...x, custom: true }))]) {
    if (seen.has(s.url)) continue
    seen.add(s.url)
    out.push(s)
  }
  return out
})

const groupedSites = computed(() => {
  const map = {}
  for (const s of allSites.value) (map[s.group] ||= []).push(s)
  return map
})

const counts = computed(() => {
  const map = { all: allSites.value.length }
  for (const s of allSites.value) map[s.group] = (map[s.group] || 0) + 1
  return map
})

const results = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  // 有关键词时全局搜索，不受当前分类限制
  if (!kw) {
    return allSites.value.filter((s) => group.value === 'all' || s.group === group.value)
  }
  return allSites.value.filter((s) => `${s.name}${s.desc || ''}${s.url}`.toLowerCase().includes(kw))
})

const searching = computed(() => keyword.value.trim().length > 0)

const shownGroups = computed(() => {
  const list = group.value === 'all' ? GROUPS : GROUPS.filter((g) => g.id === group.value)
  return list.filter((g) => counts.value[g.id])
})

watch(results, () => setActive(0))

function tintOf(site) {
  return GROUP_TINT[site.group] || 'var(--accent)'
}

function pad(n) {
  return String(n).padStart(2, '0')
}

function hueOf(text) {
  let h = 0
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 360
  return h
}

/* ---------------- 图标抓取与缓存 ---------------- */

const ICON_CACHE_KEY = 'toolbox:nav:icons'
const iconData = reactive(readJSON(ICON_CACHE_KEY, {}))
const iconWriter = createWriter(ICON_CACHE_KEY, 600)
const iconLoading = new Set()
const iconLevel = reactive(new Map())

function hostOf(url, keepWww = false) {
  try {
    const host = new URL(url).hostname
    return keepWww ? host : host.replace(/^www\./, '')
  } catch {
    return url
  }
}

async function toDataUrl(url, timeout = 8000) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeout)
  try {
    const res = await fetch(url, { signal: ctrl.signal })
    if (!res.ok) throw new Error(`http ${res.status}`)
    const blob = await res.blob()
    if (!blob.size || !blob.type.startsWith('image/')) throw new Error('not image')
    return await new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result)
      reader.onerror = reject
      reader.readAsDataURL(blob)
    })
  } finally {
    clearTimeout(timer)
  }
}

// 抓取并缓存图标：weserv 代理原站 favicon（保留真实图标）→ icon.horse 兜底
async function grabIcon(host) {
  for (const src of [
    `https://images.weserv.nl/?url=${host}/favicon.ico`,
    `https://icon.horse/icon/${host}`,
  ]) {
    try {
      iconData[host] = await toDataUrl(src)
      iconWriter.schedule({ ...iconData })
      return
    } catch {
      /* 换下一个源 */
    }
  }
}

const iconQueue = []
let iconBusy = 0
const ICON_CONCURRENCY = 4

function drainIconQueue() {
  while (iconBusy < ICON_CONCURRENCY && iconQueue.length) {
    const host = iconQueue.shift()
    iconBusy++
    grabIcon(host).finally(() => {
      iconBusy--
      drainIconQueue()
    })
  }
}

function cacheIcon(host) {
  if (iconLoading.has(host)) return
  iconLoading.add(host)
  iconQueue.push(host)
  drainIconQueue()
}

function iconSrc(site) {
  const host = hostOf(site.url, true)
  if (iconData[host]) return iconData[host]
  cacheIcon(host)
  const level = iconLevel.get(site.url) ?? 0
  if (level === 0) return `https://${host}/favicon.ico`
  if (level === 1) return `https://icons.duckduckgo.com/ip3/${host}.ico`
  return ''
}

function onIconError(site) {
  iconLevel.set(site.url, (iconLevel.get(site.url) ?? 0) + 1)
}

function iconStyle(site) {
  const hue = hueOf(site.name)
  return {
    background: `linear-gradient(145deg, hsl(${hue} 70% 58%), hsl(${hue + 24} 62% 44%))`,
  }
}

function initialOf(site) {
  return site.name.trim().slice(0, 1).toUpperCase()
}

/* ---------------- 交互 ---------------- */

function open(site) {
  window.open(site.url, '_blank', 'noopener,noreferrer')
}

const TREASURE_COUNT = 8

function shuffleTreasures() {
  const pool = TREASURES.slice()
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  treasureBatch.value = pool.slice(0, TREASURE_COUNT)
}

function toggleExplore() {
  exploreMode.value = !exploreMode.value
  if (exploreMode.value) {
    keyword.value = ''
    shuffleTreasures()
  }
}

function pickGroup(id) {
  exploreMode.value = false
  group.value = id
}

function setActive(i) {
  activeIndex.value = i
}

function scrollActiveIntoView() {
  nextTick(() => {
    scrollEl.value?.querySelector('.row.active')?.scrollIntoView({ block: 'nearest' })
  })
}

function onSearchKeydown(e) {
  const list = results.value
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    activeIndex.value = Math.min(activeIndex.value + 1, list.length - 1)
    scrollActiveIntoView()
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    activeIndex.value = Math.max(activeIndex.value - 1, 0)
    scrollActiveIntoView()
  } else if (e.key === 'Enter') {
    e.preventDefault()
    if (list[activeIndex.value]) open(list[activeIndex.value])
  } else if (e.key === 'Escape') {
    keyword.value = ''
    e.target.blur?.()
  }
}

function onGlobalKey(e) {
  const el = document.activeElement
  const typing = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    searchEl.value?.focus()
  } else if (e.key === '/' && !typing) {
    e.preventDefault()
    searchEl.value?.focus()
  }
}

/* ---------------- 自定义站点 ---------------- */

function normalizeUrl(url) {
  const value = url.trim()
  if (!value) return ''
  return /^https?:\/\//i.test(value) ? value : `https://${value}`
}

function openDialog(site) {
  editing.value = site || null
  if (site) {
    Object.assign(form, { name: site.name, url: site.url, group: site.group, desc: site.desc || '' })
  } else {
    Object.assign(form, { name: '', url: '', group: group.value === 'all' ? 'custom' : group.value, desc: '' })
  }
  dialogVisible.value = true
}

function saveSite() {
  const url = normalizeUrl(form.url)
  if (!form.name.trim() || !url) return
  if (!/^https?:\/\/[^\s]+\.[^\s]+/i.test(url)) {
    importMessage.value = tt('请输入有效的网址')
    return
  }

  if (editing.value) {
    const target = custom.value.find((s) => s.url === editing.value.url && s.name === editing.value.name)
    if (target) Object.assign(target, { name: form.name.trim(), url, group: form.group, desc: form.desc.trim() })
  } else {
    custom.value.push({ name: form.name.trim(), url, group: form.group, desc: form.desc.trim() })
  }
  dialogVisible.value = false
  importMessage.value = ''
  persist()
}

function removeSite(site) {
  if (!window.confirm(`确定删除「${site.name}」？`)) return
  custom.value = custom.value.filter((s) => !(s.name === site.name && s.url === site.url))
  persist()
}

/* ---------------- 导入导出 ---------------- */

function exportSites() {
  const data = JSON.stringify(custom.value, null, 2)
  const blob = new Blob([data], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'bookmarks.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 3000)
}

function pickImport() {
  importEl.value?.click()
}

async function onImportFile(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  try {
    const list = JSON.parse(await file.text())
    if (!Array.isArray(list)) throw new Error('格式不正确，应为数组')
    let added = 0
    for (const item of list) {
      const url = normalizeUrl(String(item.url || ''))
      if (!item.name || !url) continue
      if (custom.value.some((s) => s.url === url)) continue
      custom.value.push({
        name: String(item.name).trim(),
        url,
        group: item.group || 'custom',
        desc: String(item.desc || '').trim(),
      })
      added += 1
    }
    persist()
    importMessage.value = `已导入 ${added} 条`
  } catch (err) {
    importMessage.value = `导入失败：${err.message}`
  }
}

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ custom: custom.value }))
}

onMounted(() => {
  tick()
  clockTimer = setInterval(tick, 1000)
  window.addEventListener('keydown', onGlobalKey)
})
onBeforeUnmount(() => {
  clearInterval(clockTimer)
  window.removeEventListener('keydown', onGlobalKey)
})
</script>

<template>
  <div class="nav">
    <div class="grid-bg" />
    <div class="glow glow-a" />
    <div class="glow glow-b" />
    <div class="scan" />

    <header class="hero">
      <div class="hero-copy">
        <span class="beacon" />
        <h1 class="brand">LINK<span class="slash">/</span>PORTAL</h1>
        <span class="tagline">{{ tt('把常去的地方，收进一个传送门') }}</span>
      </div>
      <div class="hero-meta">
        <div class="metric">
          <b>{{ pad(counts.all) }}</b>
          <span>{{ tt('个站点已接入') }}</span>
        </div>
        <div class="clock">{{ clock }}</div>
      </div>
    </header>

    <div class="toolbar">
      <div class="search-wrap">
        <span class="prompt">›</span>
        <input
          ref="searchEl"
          v-model="keyword"
          class="search"
          :placeholder="tt('检索名称 / 描述 / 域名')"
          spellcheck="false"
          autocomplete="off"
          @keydown="onSearchKeydown"
        />
        <button v-if="keyword" class="clear" :title="tt('清空')" @click="keyword = ''">✕</button>
      </div>
      <div class="actions">
        <button class="btn primary" @click="openDialog(null)">{{ tt('＋ 添加站点') }}</button>
        <button class="btn" @click="pickImport">{{ tt('导入') }}</button>
        <button class="btn" @click="exportSites">{{ tt('导出') }}</button>
      </div>
    </div>

    <div class="tabs" :class="{ dimmed: searching }">
      <button class="ex-toggle" :class="{ on: exploreMode }" @click="toggleExplore">
        <span class="ex-mark">✦</span>{{ tt('探索') }}
      </button>
      <button :class="{ on: group === 'all' && !exploreMode }" @click="pickGroup('all')">
        <span class="tab-dot" />{{ tt('全部') }}<em>{{ counts.all }}</em>
      </button>
      <button
        v-for="g in GROUPS"
        :key="g.id"
        :class="{ on: group === g.id && !exploreMode }"
        :disabled="!counts[g.id] && g.id === 'custom'"
        @click="pickGroup(g.id)"
      >
        <span class="tab-dot" :style="{ background: GROUP_TINT[g.id] }" />{{ tt(g.name) }}<em>{{ counts[g.id] || 0 }}</em>
      </button>
    </div>

    <p v-if="importMessage" class="msg">{{ importMessage }}</p>

    <div ref="scrollEl" class="scroll">
      <!-- 搜索模式：单列命令面板，支持 ↑↓ / Enter -->
      <template v-if="searching">
        <div class="result-head">
          <span class="rh-title">{{ tt('搜索结果') }}</span>
          <span class="rh-line" />
          <span class="rh-count">{{ pad(results.length) }}</span>
        </div>
        <div v-if="!results.length" class="empty">
          <span class="empty-code">404</span>
          <p>{{ tt('没有匹配的站点') }}</p>
        </div>
        <div v-else class="search-list">
          <button
            v-for="(s, i) in results"
            :key="s.url"
            class="row wide"
            :class="{ active: i === activeIndex }"
            :style="{ '--tint': tintOf(s) }"
            :title="s.url"
            @click="open(s)"
            @mouseenter="setActive(i)"
            @contextmenu.prevent="s.custom && openDialog(s)"
          >
            <span class="ico" :style="iconStyle(s)">
              <img v-if="iconSrc(s)" :src="iconSrc(s)" class="fav" alt="" loading="lazy" referrerpolicy="no-referrer" @error="onIconError(s)" />
              <span v-else class="letter">{{ initialOf(s) }}</span>
            </span>
            <span class="meta">
              <span class="nm">{{ tt(s.name) }}</span>
              <span class="dm">{{ hostOf(s.url) }}</span>
            </span>
            <span class="ds">{{ s.desc ? tt(s.desc) : '' }}</span>
            <span v-if="s.custom" class="tag">{{ tt('自定义') }}</span>
            <span v-if="s.custom" class="del" :title="tt('删除')" @click.stop="removeSite(s)">✕</span>
          </button>
        </div>
      </template>

      <!-- 探索模式：随机抽取宝藏站点 -->
      <template v-else-if="exploreMode">
        <div class="explore">
          <div class="ex-bar">
            <span class="ex-title">✦ {{ tt('发现宝藏') }}</span>
            <span class="ex-sub">{{ tt('从精选宝藏站点中随机探索') }}</span>
            <button class="btn" @click="shuffleTreasures">{{ tt('换一批') }} ↻</button>
          </div>
          <div class="ex-grid">
            <button
              v-for="(t, i) in treasureBatch"
              :key="t.url"
              class="ex-card"
              :style="{ '--tint': `hsl(${hueOf(t.name)} 65% 55%)`, '--i': i }"
              :title="t.url"
              @click="open(t)"
            >
              <span class="ex-cat">{{ t.cat }}</span>
              <span class="ex-ico" :style="iconStyle(t)">
                <img v-if="iconSrc(t)" :src="iconSrc(t)" class="fav" alt="" loading="lazy" referrerpolicy="no-referrer" @error="onIconError(t)" />
                <span v-else class="letter">{{ initialOf(t) }}</span>
              </span>
              <span class="ex-name">{{ t.name }}</span>
              <span class="ex-host">{{ hostOf(t.url) }}</span>
              <span class="ex-desc">{{ t.desc }}</span>
            </button>
          </div>
        </div>
      </template>

      <!-- 浏览模式：按分类分区的高密度多栏列表 -->
      <template v-else>
        <div v-if="!shownGroups.length" class="empty">
          <span class="empty-code">404</span>
          <p>{{ tt('这个分组还没有站点') }}</p>
        </div>
        <div v-for="g in shownGroups" :key="g.id" class="group" :style="{ '--tint': GROUP_TINT[g.id] }">
          <div class="group-head">
            <span class="gh-dot" />
            <span class="gh-name">{{ tt(g.name) }}</span>
            <span class="gh-line" />
            <span class="gh-count">{{ pad(counts[g.id] || 0) }}</span>
          </div>
          <div class="list">
            <button
              v-for="s in groupedSites[g.id]"
              :key="s.url"
              class="row"
              :title="s.url"
              @click="open(s)"
              @contextmenu.prevent="s.custom && openDialog(s)"
            >
              <span class="ico" :style="iconStyle(s)">
                <img v-if="iconSrc(s)" :src="iconSrc(s)" class="fav" alt="" loading="lazy" referrerpolicy="no-referrer" @error="onIconError(s)" />
                <span v-else class="letter">{{ initialOf(s) }}</span>
              </span>
              <span class="meta">
                <span class="nm">{{ tt(s.name) }}</span>
                <span class="dm">{{ hostOf(s.url) }}</span>
              </span>
              <span v-if="s.custom" class="del" :title="tt('删除')" @click.stop="removeSite(s)">✕</span>
            </button>
          </div>
        </div>
      </template>
    </div>

    <div class="statusbar">
      <span>SYS://PORTAL</span>
      <span class="statusbar-mid">{{ exploreMode ? tt('点击卡片直接打开，换一批换种心情') : tt('↑↓ 选择 · Enter 打开 · / 搜索 · 右键编辑') }}</span>
      <span>{{ exploreMode ? pad(treasureBatch.length) + ' / ' + pad(TREASURES.length) : pad(results.length) + ' / ' + pad(counts.all) }}</span>
    </div>

    <div v-if="dialogVisible" class="mask" @click.self="dialogVisible = false">
      <div class="dialog">
        <div class="dialog-head">
          <span class="dialog-title">{{ editing ? tt('编辑站点') : tt('添加站点') }}</span>
          <button class="close" @click="dialogVisible = false">✕</button>
        </div>

        <div class="field">
          <label>{{ tt('名称') }}</label>
          <input v-model="form.name" :placeholder="tt('例如：GitHub')" spellcheck="false" />
        </div>
        <div class="field">
          <label>{{ tt('网址') }}</label>
          <input v-model="form.url" :placeholder="tt('github.com 或 https://github.com')" spellcheck="false" />
        </div>
        <div class="field">
          <label>{{ tt('分组') }}</label>
          <select v-model="form.group">
            <option v-for="g in GROUPS" :key="g.id" :value="g.id">{{ tt(g.name) }}</option>
          </select>
        </div>
        <div class="field">
          <label>{{ tt('描述') }}</label>
          <input v-model="form.desc" :placeholder="tt('一句话说明（可选）')" spellcheck="false" />
        </div>

        <div class="dialog-foot">
          <button class="btn" @click="dialogVisible = false">{{ tt('取消') }}</button>
          <button class="btn primary" @click="saveSite">{{ tt('保存') }}</button>
        </div>
      </div>
    </div>

    <input ref="importEl" type="file" accept="application/json,.json" hidden @change="onImportFile" />
  </div>
</template>

<style scoped>
.nav {
  /* 语义令牌映射到系统主题变量，明暗自动适配 */
  --line: var(--border);
  --acid: var(--accent);
  --coral: var(--danger);
  --ice: var(--accent-strong);
  --cream: var(--text);
  --dim: var(--text-dim);
  --mono: 'Cascadia Mono', 'JetBrains Mono', 'SFMono-Regular', Consolas, monospace;
  --display: 'Bahnschrift SemiCondensed', 'DIN Alternate', 'Arial Narrow', 'Segoe UI', sans-serif;

  /* 分组点缀色：浅色主题用较饱和深色，保证白底可读 */
  --tint-hot: #b45309;
  --tint-search: #0284c7;
  --tint-ai: #7c3aed;
  --tint-dev: #4d7c0f;
  --tint-design: #db2777;
  --tint-doc: #0d9488;
  --tint-efficiency: #4f46e5;
  --tint-learn: #ca8a04;
  --tint-media: #e11d48;
  --tint-life: #d9480f;
  --tint-cloud: #0891b2;
  --tint-security: #dc2626;
  --tint-custom: #a21caf;

  position: relative;
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 10px 14px 8px;
  overflow: hidden;
  color: var(--text);
  background: var(--panel-bg);
  isolation: isolate;
}

/* 深色下分组色提亮，保证深底可读 */
:global(html.dark) .nav {
  --tint-hot: #f0b429;
  --tint-search: #4cc9f0;
  --tint-ai: #b78cf7;
  --tint-dev: #a3e635;
  --tint-design: #ff7ab8;
  --tint-doc: #34d399;
  --tint-efficiency: #818cf8;
  --tint-learn: #fbbf24;
  --tint-media: #fb7185;
  --tint-life: #ff8a5c;
  --tint-cloud: #38bdf8;
  --tint-security: #f87171;
  --tint-custom: #e879f9;
}

.grid-bg {
  position: absolute;
  inset: 0;
  z-index: -3;
  pointer-events: none;
  background-image:
    linear-gradient(var(--border) 1px, transparent 1px),
    linear-gradient(90deg, var(--border) 1px, transparent 1px);
  background-size: 32px 32px;
  opacity: 0.5;
  mask-image: linear-gradient(180deg, rgba(0, 0, 0, 0.55), transparent 60%);
}
.glow {
  position: absolute;
  z-index: -2;
  width: 360px;
  height: 360px;
  border-radius: 50%;
  filter: blur(100px);
  pointer-events: none;
  opacity: 0.1;
  background: var(--accent);
}
.glow-a { top: -200px; left: -140px; }
.glow-b { bottom: -240px; right: -150px; }
.scan {
  position: absolute;
  left: 0;
  right: 0;
  height: 140px;
  z-index: -1;
  pointer-events: none;
  background: linear-gradient(180deg, transparent, var(--accent-soft), transparent);
  opacity: 0.5;
  animation: sweep 9s linear infinite;
}
@keyframes sweep {
  from { top: -160px; }
  to { top: 100%; }
}

/* ---------- Header ---------- */
.hero {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--line);
}
.hero-copy {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.beacon {
  width: 7px;
  height: 7px;
  flex: none;
  border-radius: 50%;
  background: var(--acid);
  box-shadow: 0 0 10px var(--acid);
  animation: blink 2.4s ease-in-out infinite;
}
@keyframes blink { 50% { opacity: 0.3; } }
.brand {
  margin: 0;
  font-family: var(--display);
  font-size: clamp(20px, 2.6vw, 27px);
  font-weight: 700;
  line-height: 1;
  letter-spacing: -0.6px;
  text-transform: uppercase;
  color: var(--cream);
  white-space: nowrap;
}
.slash {
  display: inline-block;
  margin: 0 4px;
  color: var(--acid);
  transform: skewX(-14deg);
}
.tagline {
  font-size: 11px;
  color: var(--dim);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.hero-meta {
  display: flex;
  align-items: center;
  gap: 14px;
  flex: none;
}
.metric {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  font-family: var(--mono);
}
.metric b {
  font-family: var(--display);
  font-size: 24px;
  line-height: 1;
  color: var(--acid);
  font-variant-numeric: tabular-nums;
}
.metric span {
  font-size: 9px;
  color: var(--dim);
  letter-spacing: 0.8px;
}
.clock {
  padding: 6px 9px;
  border: 1px solid var(--line);
  border-left: 2px solid var(--ice);
  font-family: var(--mono);
  font-size: 12px;
  color: var(--ice);
  font-variant-numeric: tabular-nums;
  background: var(--accent-soft);
}

/* ---------- Toolbar ---------- */
.toolbar {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
}
.search-wrap {
  position: relative;
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  height: 34px;
  border: 1px solid var(--line);
  background: var(--input-bg);
  clip-path: polygon(0 0, calc(100% - 8px) 0, 100% 8px, 100% 100%, 0 100%);
  transition: border-color 0.2s, box-shadow 0.2s;
}
.search-wrap:focus-within {
  border-color: var(--acid);
  box-shadow: inset 0 0 16px var(--accent-soft);
}
.prompt {
  padding-left: 10px;
  font-family: var(--mono);
  font-size: 14px;
  color: var(--acid);
}
.search {
  flex: 1;
  min-width: 0;
  height: 100%;
  padding: 0 30px 0 8px;
  border: none;
  outline: none;
  background: transparent;
  color: var(--cream);
  font-family: var(--mono);
  font-size: 12px;
  caret-color: var(--acid);
}
.search::placeholder { color: var(--text-faint); }
.clear {
  position: absolute;
  right: 10px;
  font-size: 11px;
  color: var(--dim);
}
.clear:hover { color: var(--coral); }
.actions { flex: none; display: flex; gap: 6px; }
.btn {
  padding: 7px 11px;
  border: 1px solid var(--line);
  background: var(--fill-1);
  color: var(--cream);
  font-family: var(--mono);
  font-size: 11px;
  letter-spacing: 0.3px;
  transition: border-color 0.18s, background 0.18s, color 0.18s, transform 0.18s;
}
.btn:hover { transform: translateY(-1px); border-color: var(--ice); color: var(--ice); }
.btn.primary {
  border-color: transparent;
  background: var(--acid);
  color: #fff;
  font-weight: 700;
}
.btn.primary:hover { background: var(--accent-strong); color: #fff; }

/* ---------- Tabs ---------- */
.tabs {
  flex: none;
  display: flex;
  flex-wrap: nowrap;
  gap: 4px;
  overflow-x: auto;
  scrollbar-width: none;
}
.tabs::-webkit-scrollbar { display: none; }
.tabs.dimmed { opacity: 0.4; }
.tabs.dimmed button { pointer-events: none; }
.tabs button {
  flex: none;
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px;
  border: 1px solid transparent;
  border-radius: 4px;
  font-family: var(--mono);
  font-size: 10.5px;
  color: var(--dim);
  background: var(--fill-1);
  white-space: nowrap;
  transition: color 0.18s, background 0.18s, border-color 0.18s;
}
.tabs button:hover:not(:disabled) { color: var(--cream); }
.tabs button.on {
  color: #fff;
  background: var(--acid);
  border-color: var(--acid);
  font-weight: 700;
}
.tabs button:disabled { opacity: 0.35; cursor: default; }
.tab-dot {
  width: 5px;
  height: 5px;
  background: var(--dim);
  transform: rotate(45deg);
}
.tabs button.on .tab-dot { background: #fff; }
.tabs em {
  font-style: normal;
  font-size: 9px;
  opacity: 0.7;
  font-variant-numeric: tabular-nums;
}
.tabs button.ex-toggle {
  border-color: var(--accent);
  color: var(--acid);
  background: var(--accent-soft);
  font-weight: 700;
}
.tabs button.ex-toggle:hover:not(:disabled) { color: var(--acid); }
.tabs button.ex-toggle.on {
  color: #fff;
  background: var(--acid);
  border-color: var(--acid);
}
.ex-mark { font-size: 11px; }
.msg {
  flex: none;
  margin: 0;
  font-family: var(--mono);
  font-size: 11px;
  color: var(--coral);
}

/* ---------- Scroll body ---------- */
.scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 2px 4px 4px 0;
}
.scroll::-webkit-scrollbar { width: 8px; }
.scroll::-webkit-scrollbar-thumb { background: var(--fill-3); border-radius: 4px; }

/* 探索模式 */
.explore { display: flex; flex-direction: column; gap: 10px; }
.ex-bar {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 4px 2px 8px;
  background: var(--panel-bg);
}
.ex-title {
  font-family: var(--display);
  font-size: 15px;
  font-weight: 700;
  letter-spacing: 0.3px;
  color: var(--cream);
  white-space: nowrap;
}
.ex-sub {
  flex: 1;
  font-size: 11px;
  color: var(--dim);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ex-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(232px, 1fr));
  gap: 10px;
  align-content: start;
}
.ex-card {
  --tint: var(--accent);
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 5px;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: linear-gradient(155deg, var(--surface-3), var(--surface-2));
  text-align: left;
  color: var(--text);
  cursor: pointer;
  overflow: hidden;
  transition: transform 0.18s, border-color 0.18s, background 0.18s;
  animation: ex-in 0.35s both;
  animation-delay: calc(min(var(--i, 0), 8) * 35ms);
}
@keyframes ex-in {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: none; }
}
.ex-card::before {
  content: '';
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 2px;
  background: var(--tint);
  opacity: 0.85;
}
.ex-card:hover {
  transform: translateY(-3px);
  border-color: var(--tint);
  background: linear-gradient(155deg, var(--surface-4), var(--surface-3));
}
.ex-cat {
  position: absolute;
  top: 10px;
  right: 10px;
  font-family: var(--mono);
  font-size: 9px;
  letter-spacing: 0.5px;
  color: var(--tint);
}
.ex-ico {
  width: 34px;
  height: 34px;
  margin-top: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  overflow: hidden;
  font-size: 15px;
  font-weight: 700;
  color: #fff;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.16);
}
.ex-ico .fav {
  width: 22px;
  height: 22px;
  padding: 2px;
  border-radius: 4px;
  background: #fff;
  object-fit: contain;
  box-sizing: content-box;
}
.ex-name {
  font-size: 14px;
  font-weight: 700;
  color: var(--cream);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ex-host {
  font-family: var(--mono);
  font-size: 9.5px;
  color: var(--text-faint);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ex-desc { font-size: 11px; line-height: 1.45; color: var(--text-dim); }

/* 分区 */
.group { margin-bottom: 9px; }
.group-head {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 5px 2px;
  background: var(--panel-bg);
}
.gh-dot {
  width: 6px;
  height: 6px;
  flex: none;
  border-radius: 50%;
  background: var(--tint);
  box-shadow: 0 0 8px var(--tint);
}
.gh-name {
  font-family: var(--mono);
  font-size: 11px;
  letter-spacing: 0.6px;
  color: var(--text-dim);
  text-transform: uppercase;
}
.gh-line {
  flex: 1;
  height: 1px;
  background: linear-gradient(90deg, var(--border), transparent);
}
.gh-count {
  font-family: var(--mono);
  font-size: 10px;
  color: var(--text-faint);
  font-variant-numeric: tabular-nums;
}

/* 高密度多栏列表 */
.list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 1px 8px;
}

/* 站点行 */
.row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 7px;
  height: 30px;
  padding: 0 7px;
  border: none;
  border-radius: 5px;
  background: transparent;
  text-align: left;
  color: var(--cream);
  min-width: 0;
  cursor: pointer;
  transition: background 0.15s;
}
.row::before {
  content: '';
  position: absolute;
  left: 1px;
  top: 5px;
  bottom: 5px;
  width: 2px;
  border-radius: 2px;
  background: var(--tint, var(--accent));
  opacity: 0;
  transition: opacity 0.15s;
}
.row:hover { background: var(--fill-1); }
.row:hover::before { opacity: 1; }
.row:hover .nm { color: var(--acid); }
.ico {
  flex: none;
  width: 18px;
  height: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 3px;
  overflow: hidden;
  font-size: 10px;
  font-weight: 700;
  color: #fff;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.16);
}
.fav {
  width: 14px;
  height: 14px;
  padding: 1px;
  border-radius: 2px;
  background: #fff;
  object-fit: contain;
  box-sizing: content-box;
}
.letter { line-height: 1; }
.meta {
  display: flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
  flex: 1;
}
.nm {
  font-size: 12px;
  color: var(--text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex: none;
  max-width: 62%;
  transition: color 0.15s;
}
.dm {
  font-family: var(--mono);
  font-size: 9.5px;
  color: var(--text-faint);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
}
.del {
  position: absolute;
  right: 3px;
  top: 50%;
  transform: translateY(-50%);
  width: 16px;
  height: 16px;
  display: none;
  align-items: center;
  justify-content: center;
  border-radius: 3px;
  font-size: 9px;
  color: var(--dim);
  background: var(--panel-bg);
}
.row:hover .del { display: flex; }
.del:hover { background: var(--coral); color: #fff; }

/* 搜索命令面板 */
.result-head {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 2px 8px;
  background: var(--panel-bg);
}
.rh-title {
  font-family: var(--mono);
  font-size: 11px;
  letter-spacing: 0.6px;
  color: var(--text-dim);
  text-transform: uppercase;
}
.rh-line { flex: 1; height: 1px; background: linear-gradient(90deg, var(--border), transparent); }
.rh-count {
  font-family: var(--mono);
  font-size: 10px;
  color: var(--text-faint);
  font-variant-numeric: tabular-nums;
}
.search-list {
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.row.wide {
  height: 42px;
  padding: 0 10px;
  gap: 10px;
}
.row.wide .ico { width: 24px; height: 24px; }
.row.wide .fav { width: 18px; height: 18px; }
.row.wide .meta { flex: none; gap: 8px; }
.row.wide .nm { font-size: 13px; max-width: none; }
.row.wide .dm { flex: none; font-size: 10.5px; }
.row.wide .ds {
  flex: 1;
  min-width: 0;
  text-align: right;
  font-size: 11px;
  color: var(--text-dim);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.row.wide.active { background: var(--accent-soft); }
.row.wide.active::before { opacity: 1; background: var(--accent); }
.row.wide.active .nm { color: var(--acid); }
.tag {
  flex: none;
  padding: 0 5px;
  border: 1px solid var(--coral);
  border-radius: 3px;
  font-family: var(--mono);
  font-size: 9px;
  color: var(--coral);
}
.empty {
  margin: 40px 0;
  text-align: center;
  font-family: var(--mono);
  color: var(--dim);
}
.empty-code {
  font-family: var(--display);
  font-size: 48px;
  color: var(--line);
  letter-spacing: 4px;
}
.empty p { margin: 4px 0 0; font-size: 12px; }

/* ---------- Status ---------- */
.statusbar {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-top: 6px;
  border-top: 1px solid var(--line);
  font-family: var(--mono);
  font-size: 9.5px;
  letter-spacing: 0.6px;
  color: var(--text-faint);
}
.statusbar-mid { color: var(--dim); letter-spacing: 0.3px; }

/* ---------- Dialog ---------- */
.mask {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.4);
  backdrop-filter: blur(4px);
}
.dialog {
  width: 350px;
  padding: 18px 20px 20px;
  border: 1px solid var(--line);
  border-top: 2px solid var(--acid);
  background: var(--panel-bg);
  box-shadow: var(--shadow-2);
  clip-path: polygon(0 0, calc(100% - 16px) 0, 100% 16px, 100% 100%, 0 100%);
  animation: dialog-in 0.22s ease-out;
}
@keyframes dialog-in {
  from { opacity: 0; transform: translateY(10px) scale(0.98); }
  to { opacity: 1; transform: none; }
}
.dialog-head {
  display: flex;
  align-items: center;
  margin-bottom: 16px;
}
.dialog-title {
  font-family: var(--display);
  font-size: 20px;
  font-weight: 700;
  letter-spacing: 0.5px;
  text-transform: uppercase;
}
.close {
  margin-left: auto;
  width: 22px;
  height: 22px;
  font-size: 11px;
  color: var(--dim);
}
.close:hover { color: var(--coral); }
.field {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}
.field label {
  flex: none;
  width: 38px;
  font-family: var(--mono);
  font-size: 11px;
  color: var(--dim);
}
.field input,
.field select {
  flex: 1;
  min-width: 0;
  padding: 7px 9px;
  border: 1px solid var(--line);
  background: var(--input-bg);
  color: var(--cream);
  outline: none;
  font-family: var(--mono);
  font-size: 12px;
}
.field input:focus,
.field select:focus { border-color: var(--acid); }
.dialog-foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 18px;
}
</style>
