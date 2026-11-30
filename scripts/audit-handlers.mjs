/**
 * 审计：`@click="fn"` 直接引用函数（没加括号），而该函数第一个参数
 * 在函数体里完全没被当成事件使用 —— 这通常意味着模板漏传了参数，
 * 运行时会把 PointerEvent 当成业务数据（例如复制出 "[object PointerEvent]"）。
 *
 * 用法：node scripts/audit-handlers.mjs
 */
import { readFileSync } from 'node:fs'
import { execSync } from 'node:child_process'

// 只要出现这些属性访问，就认为它在正经处理事件，不算漏参
const EVENT_HINTS =
  /\b(p|__p)\s*\.\s*(target|currentTarget|preventDefault|stopPropagation|key|files|value|pointerId|button|dataTransfer|clientX|clientY|type)/

const files = execSync('git ls-files "src/**/*.vue"', { encoding: 'utf8' })
  .split('\n')
  .filter(Boolean)

const rows = []

for (const file of files) {
  const source = readFileSync(file, 'utf8')
  const scriptMatch = source.match(/<script setup>([\s\S]*?)<\/script>/)
  if (!scriptMatch) continue
  const script = scriptMatch[1]

  // 收集「第一个参数没有默认值」的函数，并记录参数名
  const candidates = new Map()

  const collect = (name, params) => {
    const list = params
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean)
    if (!list.length) return
    if (list[0].includes('=') || list[0].startsWith('...')) return
    candidates.set(name, list[0])
  }

  let m
  const fnRe = /(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(([^)]*)\)/g
  while ((m = fnRe.exec(script)) !== null) collect(m[1], m[2])

  const arrowRe = /const\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?\(([^)]*)\)\s*=>/g
  while ((m = arrowRe.exec(script)) !== null) collect(m[1], m[2])

  if (!candidates.size) continue

  for (const [name, param] of candidates) {
    // 解构参数这类不是简单标识符，跳过
    if (!/^[A-Za-z_$][\w$]*$/.test(param)) continue

    // 函数体里把首参当事件用了吗
    const bodyHint = new RegExp(
      `\\b${param}\\s*\\.\\s*(target|currentTarget|preventDefault|stopPropagation|key|files|value|pointerId|button|dataTransfer|clientX|clientY|type)`,
    ).test(script)
    if (bodyHint) continue

    // 模板里有没有 @click="name"（不带括号）
    const tplRe = new RegExp(`@click="${name}"`, 'g')
    const hits = (source.match(tplRe) || []).length
    if (hits) rows.push({ file, name, param, hits })
  }
}

if (!rows.length) {
  console.log('✓ 没有发现「@click 漏传参数」的写法')
} else {
  console.log(`✗ 发现 ${rows.length} 处可疑：`)
  for (const r of rows) {
    console.log(`  ${r.file}  @click="${r.name}"（${r.hits} 处，首参 ${r.param} 未被当作事件使用）`)
  }
  process.exit(1)
}
