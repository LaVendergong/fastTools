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

// 放进 tt('...') 时，单引号要转义；放进双引号属性里，双引号也要转义
// 双引号在 Vue 属性里要用实体，否则模板解析会截断
const esc = (text) =>
  String(text).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;')

for (const zh of Object.keys(dict)) {
  // 已经是 tt(...) 的跳过，保证可重复执行
  if (source.includes(`tt('${zh}')`) || source.includes(`tt("${zh}")`)) {
    report.push(`  跳过（已包裹）  ${zh}`)
    continue
  }

  const q = esc(zh)
  const patterns = [
    // 文本节点：>文案<（也处理独占一行、带缩进的情况）
    [`>${zh}<`, `>{{ tt('${q}') }}<`],
    [`>\r\n${' '.repeat(8)}${zh}\r\n${' '.repeat(6)}<`, `>{{ tt('${q}') }}<`],
    [`>\r\n${' '.repeat(10)}${zh}\r\n${' '.repeat(8)}<`, `>{{ tt('${q}') }}<`],
    // 属性：title / alt / placeholder，双引号与单引号都要处理
    [`title="${zh}"`, `:title="tt('${q}')"`],
    [`alt="${zh}"`, `:alt="tt('${q}')"`],
    [`placeholder="${zh}"`, `:placeholder="tt('${q}')"`],
    [`placeholder='${zh}'`, `:placeholder="tt('${q}')"`],
    // 三目与 || 兜底：字符串字面量单独出现时可以直接包
    [`? '${zh}'`, `? tt('${q}')`],
    [`: '${zh}'`, `: tt('${q}')`],
    [`|| '${zh}'`, `|| tt('${q}')`],
    // 脚本里对象字段的文案
    [`label: '${zh}'`, `label: tt('${q}')`],
    [`name: '${zh}'`, `name: tt('${q}')`],
    [`desc: '${zh}'`, `desc: tt('${q}')`],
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
