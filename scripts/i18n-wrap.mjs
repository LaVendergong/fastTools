/**
 * 把工具组件里的中文文案包成 tt('...')，方便逐个工具接入多语言。
 *
 * 用法：node scripts/i18n-wrap.mjs <组件路径> <工具id>
 * 例：  node scripts/i18n-wrap.mjs src/tools/image-editor/ImageEditor.vue image
 *
 * 只会处理 src/locales/tools.ui.en.js 里已经给出译文的条目，
 * 其余中文原样保留（运行时也会回落，不影响显示）。
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const [file, toolId] = process.argv.slice(2)

if (!file || !toolId) {
  console.error('用法：node scripts/i18n-wrap.mjs <组件路径> <工具目录名>')
  process.exit(1)
}

// 译文放在组件同目录的 i18n/<语言>.json
const dictPath = join(dirname(file), 'i18n', 'en.json')
let dict
try {
  dict = JSON.parse(readFileSync(dictPath, 'utf8'))
} catch (e) {
  console.error(`✗ 读不到 ${dictPath}：${e.message}`)
  process.exit(1)
}

let source = readFileSync(file, 'utf8')
const report = []

for (const zh of Object.keys(dict)) {
  // 已经是 tt(...) 的跳过，保证可重复执行
  if (source.includes(`tt('${zh}')`) || source.includes(`tt("${zh}")`)) {
    report.push(`  跳过（已包裹）  ${zh}`)
    continue
  }

  const patterns = [
    // 文本节点：>文案<（也处理独占一行、带缩进的情况）
    [`>${zh}<`, `>{{ tt('${zh}') }}<`],
    [`>\r\n${' '.repeat(8)}${zh}\r\n${' '.repeat(6)}<`, `>{{ tt('${zh}') }}<`],
    [`>\r\n${' '.repeat(10)}${zh}\r\n${' '.repeat(8)}<`, `>{{ tt('${zh}') }}<`],
    // 属性：title="文案" / alt="文案" / placeholder="文案"
    [`title="${zh}"`, `:title="tt('${zh}')"`],
    [`alt="${zh}"`, `:alt="tt('${zh}')"`],
    [`placeholder="${zh}"`, `:placeholder="tt('${zh}')"`],
    // 脚本里的对象字段：label: '文案'
    [`label: '${zh}'`, `label: tt('${zh}')`],
  ]

  let hit = 0
  for (const [from, to] of patterns) {
    const count = source.split(from).length - 1
    if (!count) continue
    source = source.split(from).join(to)
    hit += count
  }

  if (hit) report.push(`  ✓ 包裹 ${hit} 处  ${zh}`)
  else report.push(`  · 未找到（可能在更复杂的表达式里）  ${zh}`)
}

// 补上 import 与 tt 定义
if (!source.includes('useToolT')) {
  // 兼容 CRLF：Windows 检出时行尾是 \r\n
  source = source.replace(
    /(<script setup>\r?\n)/,
    "$1import { useToolT } from '../../lib/useI18n.js'\r\n\r\nconst tt = useToolT('" +
      toolId +
      "')\r\n\r\n",
  )
}

writeFileSync(file, source, 'utf8')
console.log(`${file}：`)
console.log(report.join('\n'))
