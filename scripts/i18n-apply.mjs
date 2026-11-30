/**
 * 按每个工具目录的 i18n/en.json，把组件里的中文文案包成 tt('...')。
 * 用法：node scripts/i18n-apply.mjs [工具目录名]
 * 不带参数时处理全部已有 en.json 的工具。
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const CJK = /[\u3400-\u9fff]/
const esc = (s) =>
  String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;')
const rx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** 用占位符保护已生成的片段，避免长词翻译后再被短词二次包裹 */
function protection() {
  const tokens = []
  const stash = (s) => `\u0001${tokens.push(s) - 1}\u0001`
  const restore = (s) => s.replace(/\u0001(\d+)\u0001/g, (_m, i) => tokens[Number(i)])
  return { stash, restore }
}

function wrapPlain(text, keys) {
  const { stash, restore } = protection()
  let out = text
  for (const zh of keys) {
    if (out.includes(zh)) {
      out = out.split(zh).join(stash(`tt('${esc(zh)}')`))
      continue
    }
    if (!zh.includes(' ')) continue
    out = out.replace(new RegExp(rx(zh).replace(/ /g, '\\s+'), 'g'), () =>
      stash(`tt('${esc(zh)}')`),
    )
  }
  return restore(out)
}

/** 表达式里的 '中文' / "中文" -> tt('中文') */
function wrapExpr(expr, keys) {
  const { stash, restore } = protection()
  let out = expr.replace(/tt\((?:'[^'\n]*'|"[^"\n]*")\)/g, (m) => stash(m))
  for (const zh of keys) {
    for (const q of ["'", '"']) {
      const from = `${q}${zh}${q}`
      if (out.includes(from)) out = out.split(from).join(stash(`tt('${esc(zh)}')`))
    }
  }
  return restore(out)
}

/** 文本节点：插值外直接包成 {{ tt() }}，插值内走 wrapExpr */
function wrapText(text, keys) {
  return text
    .split(/(\{\{[\s\S]*?\}\})/)
    .map((part) => {
      if (!part) return part
      if (part.startsWith('{{')) return wrapExpr(part, keys)
      const { stash, restore } = protection()
      let out = part
      for (const zh of keys) {
        const token = `{{ tt('${esc(zh)}') }}`
        if (out.includes(zh)) {
          out = out.split(zh).join(stash(token))
          continue
        }
        if (!zh.includes(' ')) continue
        out = out.replace(
          new RegExp(rx(zh).replace(/ /g, '\\s+'), 'g'),
          () => stash(token),
        )
      }
      return restore(out)
    })
    .join('')
}

const DISPLAY_ATTRS = [
  'title', 'alt', 'placeholder', 'label', 'name', 'desc',
  'aria-label', 'content', 'summary', 'caption',
]
const DISPLAY_FIELDS =
  /(label|name|desc|title|hint|text|placeholder|message|tip|content|unit|category|group|note|summary|description|help)/

/** script 区只包裹显示型上下文，避开比较、键名、方法参数等数据用途 */
function wrapScript(script, keys) {
  return script
    .split('\n')
    .map((line) => {
      if (!CJK.test(line) || /^\s*(\/\/|\*|\/\*)/.test(line)) return line
      // 示例 JSON / 样例常量里的中文是数据，不翻译
      if (/jsonInput|const SAMPLE|SAMPLE\s*=|JSON\.stringify/.test(line)) return line
      const { stash, restore } = protection()
      let out = line.replace(/tt\((?:'[^'\n]*'|"[^"\n]*")\)/g, (m) => stash(m))

      for (const zh of keys) {
        const q1 = `'${zh}'`
        const q2 = `"${zh}"`
        if (!out.includes(q1) && !out.includes(q2)) continue

        // 比较、方法调用参数、对象键、索引访问属于数据用途
        if (
          new RegExp(`(?:===|!==|==|!=|\\.\\w+\\()\\s*['"]${rx(zh)}['"]`).test(out) ||
          new RegExp(`['"]${rx(zh)}['"]\\s*:`).test(out) ||
          new RegExp(`\\[['"]${rx(zh)}['"]\\]`).test(out)
        ) continue

        const display =
          DISPLAY_FIELDS.test(out) ||
          /(?<![=!])=\s*['"]/.test(out) ||
          /\breturn\s+['"]/.test(out) ||
          /^\s*['"]/.test(out)
        if (!display) continue

        out = out.split(q1).join(stash(`tt('${esc(zh)}')`))
        out = out.split(q2).join(stash(`tt('${esc(zh)}')`))
      }
      return restore(out)
    })
    .join('\n')
}

function wrapTemplate(tpl, keys) {
  let out = tpl

  // 静态属性：title="中文" -> :title="tt('中文')"
  for (const attr of DISPLAY_ATTRS) {
    for (const zh of keys) {
      const re = new RegExp(`(\\s)${attr}="([^"{}]*${rx(zh)}[^"{}]*)"`, 'g')
      out = out.replace(re, (_m, sp, value) => `${sp}:${attr}="${wrapPlain(value, keys)}"`)
    }
  }

  // 动态属性保留引号，只隐藏值；插值整段隐藏
  const exprs = []
  const hide = (m) => `\u0000${exprs.push(m) - 1}\u0000`
  out = out.replace(/:([\w:.-]+)="([^"]*)"/g, (_m, attr, value) => `:${attr}="${hide(value)}"`)
  out = out.replace(/\{\{[\s\S]*?\}\}/g, hide)

  // 文本节点
  out = out.replace(/>([^<>]*[\u3400-\u9fff][^<>]*)</g, (m, content) =>
    '>' + wrapText(content, keys) + '<',
  )

  return out.replace(/\u0000(\d+)\u0000/g, (_m, i) => wrapExpr(exprs[Number(i)], keys))
}

function wrapFile(file, toolId, keys) {
  let src = readFileSync(file, 'utf8')
  const before = src

  const tplStart = src.indexOf('<template>')
  if (tplStart >= 0) {
    const scriptAt = src.indexOf('<script', tplStart)
    const tplEnd = src.lastIndexOf('</template>', scriptAt > 0 ? scriptAt : src.length)
    if (tplEnd > tplStart) {
      const openLen = '<template>'.length
      const out = wrapTemplate(src.slice(tplStart + openLen, tplEnd), keys)
      src = src.slice(0, tplStart + openLen) + out + src.slice(tplEnd)
    }
  }

  src = src.replace(/<script([^>]*)>([\s\S]*?)<\/script>/g, (_full, attrs, body) =>
    `<script${attrs}>${wrapScript(body, keys)}</script>`,
  )

  if (src === before) return 0

  if (!src.includes('useToolT')) {
    src = src.replace(
      /(<script setup>\r?\n)/,
      "$1import { useToolT } from '../../lib/useI18n.js'\r\n\r\nconst tt = useToolT('" +
        toolId +
        "')\r\n\r\n",
    )
  }

  writeFileSync(file, src, 'utf8')
  return 1
}

function vueFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) vueFiles(full, out)
    else if (name.endsWith('.vue')) out.push(full)
  }
  return out
}

const filter = process.argv[2]
const root = 'src/tools'
const targets = readdirSync(root).filter((name) => {
  if (filter && name !== filter) return false
  try {
    return statSync(join(root, name, 'i18n', 'en.json')).isFile()
  } catch {
    return false
  }
})

let changed = 0
for (const tool of targets) {
  const dict = JSON.parse(readFileSync(join(root, tool, 'i18n', 'en.json'), 'utf8'))
  const keys = Object.keys(dict).sort((a, b) => b.length - a.length)
  if (!keys.length) continue
  for (const file of vueFiles(join(root, tool))) changed += wrapFile(file, tool, keys)
}
console.log(`处理工具 ${targets.length} 个，改动组件 ${changed} 个`)
