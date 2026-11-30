<script setup>
import { useToolT } from '../../lib/useI18n.js'

const tt = useToolT('qr-batch')

import { computed, ref, watch } from 'vue'
import QRCode from 'qrcode'
import JSZip from 'jszip'
import { readJSON } from '../../lib/storage'
import { buildFileNames, capacityWarning, parseEntries } from './entries.js'

const STORAGE_KEY = 'toolbox:qr-batch'
const saved = readJSON(STORAGE_KEY)

const SAMPLE = `https://example.com/asset/A-001
https://example.com/asset/A-002
https://example.com/asset/A-003
https://example.com/asset/A-004`

const input = ref(saved.input ?? SAMPLE)
const withName = ref(saved.withName ?? false)
const size = ref(saved.size ?? 512)
const level = ref(saved.level ?? 'M')
const dark = ref(saved.dark ?? '#111111')
const light = ref(saved.light ?? '#ffffff')
const margin = ref(saved.margin ?? 4)

const busy = ref(false)
const progress = ref(0)
const message = ref('')
const previews = ref([])
const previewTimer = ref(null)

const SIZES = [256, 512, 1024]
const LEVELS = [
  { id: 'L', name: 'L（7%）' },
  { id: 'M', name: 'M（15%）' },
  { id: 'Q', name: 'Q（25%）' },
  { id: 'H', name: 'H（30%）' },
]

const parsed = computed(() => parseEntries(input.value, { withName: withName.value }))
const items = computed(() => parsed.value.items)
const overflow = computed(() => capacityWarning(items.value))

const options = computed(() => ({
  width: size.value,
  margin: margin.value,
  errorCorrectionLevel: level.value,
  color: { dark: dark.value, light: light.value },
}))

// 预览只渲染前 8 条，输入变化后延迟 300ms 再算，避免每敲一个字都重画
watch(
  [items, options],
  () => {
    clearTimeout(previewTimer.value)
    previewTimer.value = setTimeout(async () => {
      const list = []
      for (const item of items.value.slice(0, 8)) {
        try {
          list.push({ url: await QRCode.toDataURL(item.content, { ...options.value, width: 160 }), ...item })
        } catch {
          /* 单条失败不影响其他 */
        }
      }
      previews.value = list
    }, 300)
  },
  { deep: true, immediate: true },
)

async function generate() {
  if (!items.value.length || busy.value) return

  busy.value = true
  progress.value = 0
  message.value = ''

  try {
    const zip = new JSZip()
    const folder = zip.folder('qrcodes')
    const names = buildFileNames(items.value)
    const rows = [['序号', '文件名', '内容']]

    for (const [index, item] of items.value.entries()) {
      const dataUrl = await QRCode.toDataURL(item.content, options.value)
      folder.file(names[index], dataUrl.split(',')[1], { base64: true })
      rows.push([String(index + 1), names[index], item.content])
      progress.value = Math.round(((index + 1) / items.value.length) * 100)
    }

    // 附一份索引，方便核对哪个码对应哪条内容
    const csv = rows
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n')
    zip.file('index.csv', `\uFEFF${csv}`)

    const blob = await zip.generateAsync({ type: 'blob' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `qrcodes-${items.value.length}.zip`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 5000)

    message.value = `已生成 ${items.value.length} 个二维码（${(blob.size / 1024).toFixed(1)} KB）`
  } catch (e) {
    message.value = `生成失败：${e.message}`
  } finally {
    busy.value = false
    progress.value = 0
  }
}

let saveTimer = null
watch(
  [input, withName, size, level, dark, light, margin],
  () => {
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          input: input.value,
          withName: withName.value,
          size: size.value,
          level: level.value,
          dark: dark.value,
          light: light.value,
          margin: margin.value,
        }),
      )
    }, 400)
  },
)
</script>

<template>
  <div class="qrb">
    <div class="toolbar">
      <label class="chk">
        <input v-model="withName" type="checkbox" />
        {{ tt('每行带文件名') }}
      </label>
      <label class="field">
        {{ tt('尺寸') }}
        <select v-model.number="size" class="select">
          <option v-for="s in SIZES" :key="s" :value="s">{{ s }}px</option>
        </select>
      </label>
      <label class="field">
        {{ tt('纠错') }}
        <select v-model="level" class="select">
          <option v-for="l in LEVELS" :key="l.id" :value="l.id">{{ l.name }}</option>
        </select>
      </label>
      <label class="field">
        {{ tt('前景') }}
        <input v-model="dark" type="color" class="color" />
      </label>
      <label class="field">
        {{ tt('背景') }}
        <input v-model="light" type="color" class="color" />
      </label>

      <span class="spacer" />
      <span class="stat">{{ items.length }} {{ tt('条') }}</span>
      <button class="btn primary" :disabled="!items.length || busy" @click="generate">
        {{ busy ? `生成中 ${progress}%` : tt('生成并下载 zip') }}
      </button>
    </div>

    <div class="body">
      <section class="pane">
        <header>
          <span class="pane-title">{{ tt('内容清单') }}</span>
          <span class="pane-meta">
            {{ withName ? tt('内容,文件名') : tt('每行一条') }}
          </span>
        </header>
        <textarea
          v-model="input"
          class="code"
          spellcheck="false"
          :placeholder="withName ? 'https://example.com/a,A-001' : '每行一个链接或文本'"
        />
      </section>

      <section class="pane preview">
        <header>
          <span class="pane-title">{{ tt('预览') }}</span>
          <span class="pane-meta">{{ tt('前') }} {{ Math.min(items.length, 8) }} {{ tt('个') }}</span>
        </header>

        <div class="grid">
          <figure v-for="(item, i) in previews" :key="i" class="cell">
            <img :src="item.url" alt="" />
            <figcaption>{{ item.name || `第 ${item.line} 行` }}</figcaption>
          </figure>
          <p v-if="!previews.length" class="empty">{{ tt('左侧粘贴内容后这里会显示预览') }}</p>
        </div>
      </section>
    </div>

    <p v-if="parsed.invalid.length" class="warn-bar">
      {{ tt('第') }} {{ parsed.invalid.map((i) => i.line).join('、') }}{{ tt('行格式不对（') }} {{ parsed.invalid[0].reason }}{{ tt('），已跳过') }}
    </p>
    <p v-if="overflow.length" class="warn-bar">
      {{ tt('第') }} {{ overflow.join('、') }} {{ tt('行内容过长，超出二维码容量后可能生成失败，建议调高纠错级别前先精简内容') }}
    </p>
    <p v-if="message" class="ok-bar">{{ message }}</p>

    <p class="hint">
      {{ tt('勾选「每行带文件名」后按') }} <code>{{ tt('内容,文件名') }}</code> {{ tt('写，逗号只按第一个拆，内容里可以再带逗号； 不勾选则自动命名为') }} <code>qr-001.png</code> {{ tt('并保证与输入顺序一致。下载包内含') }}
      <code>qrcodes/</code> {{ tt('目录与') }} <code>index.csv</code> {{ tt('对照表。') }}
    </p>
  </div>
</template>

<style scoped>
.qrb {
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
.chk,
.field {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 10.5px;
  color: var(--text-dim);
  white-space: nowrap;
}
.chk {
  cursor: pointer;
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
.spacer {
  margin-left: auto;
}
.stat {
  font-size: 10.5px;
  color: var(--text-faint);
  font-variant-numeric: tabular-nums;
}
.btn {
  padding: 5px 12px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--panel-bg);
  font-size: 11.5px;
  color: var(--text);
  white-space: nowrap;
}
.btn.primary {
  border-color: transparent;
  background: var(--accent);
  color: #fff;
}
.btn.primary:hover:not(:disabled) {
  background: var(--accent-strong);
}
.btn:disabled {
  opacity: 0.5;
  cursor: default;
}
.body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.pane {
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel-bg);
  overflow: hidden;
}
header {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border-bottom: 1px solid var(--border);
  background: var(--fill-1);
}
.pane-title {
  font-size: 11.5px;
  font-weight: 600;
}
.pane-meta {
  margin-left: auto;
  font-size: 9.5px;
  color: var(--text-faint);
}
.code {
  flex: 1;
  min-height: 0;
  margin: 0;
  padding: 10px 12px;
  border: none;
  outline: none;
  resize: none;
  background: transparent;
  color: var(--text);
  font-family: 'SF Mono', Menlo, Consolas, monospace;
  font-size: 11px;
  line-height: 1.7;
  overflow: auto;
}
.grid {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 10px;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
  gap: 10px;
  align-content: start;
}
.cell {
  margin: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}
.cell img {
  width: 88px;
  height: 88px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: #fff;
}
.cell figcaption {
  max-width: 96px;
  font-size: 9px;
  color: var(--text-faint);
  text-align: center;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.empty {
  grid-column: 1 / -1;
  margin: 24px 0;
  text-align: center;
  font-size: 11.5px;
  color: var(--text-faint);
}
.warn-bar {
  flex: none;
  margin: 0;
  padding: 5px 9px;
  border-radius: 7px;
  background: var(--warn-soft);
  font-size: 10.5px;
  color: var(--warn);
}
.ok-bar {
  flex: none;
  margin: 0;
  padding: 5px 9px;
  border-radius: 7px;
  background: var(--success-soft);
  font-size: 10.5px;
  color: var(--success);
}
.hint {
  flex: none;
  margin: 0;
  font-size: 10px;
  line-height: 1.6;
  color: var(--text-faint);
}
.hint code {
  padding: 0 3px;
  border-radius: 3px;
  background: var(--fill-2);
}
</style>
