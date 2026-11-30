/**
 * 极简 i18n 核心（纯函数，不依赖 Vue）
 *
 * 设计目标：
 * - 词条是普通对象，支持 `a.b.c` 点号路径，方便按模块分组
 * - 缺词条时按 fallback 语言兜底，再不行返回 key 本身（界面上能一眼看出漏翻）
 * - 记录缺失项，开发时能打印「哪些 key 还没翻」
 */

/** 取 `a.b.c` 这样的嵌套值，取不到返回 undefined */
export function lookup(messages, key) {
  if (!messages || !key) return undefined
  if (Object.prototype.hasOwnProperty.call(messages, key)) return messages[key]

  let node = messages
  for (const part of String(key).split('.')) {
    if (node == null || typeof node !== 'object') return undefined
    node = node[part]
  }
  return node
}

/**
 * 占位符替换：`{name}` → params.name
 * 没有对应参数时保留原样，方便发现漏传
 */
export function interpolate(template, params) {
  const text = String(template ?? '')
  if (!params || typeof params !== 'object') return text

  return text.replace(/\{(\w+)\}/g, (all, name) =>
    params[name] === undefined || params[name] === null ? all : String(params[name]),
  )
}

/**
 * 翻译一条词条
 * @returns {string} 永远返回字符串，绝不返回对象或 undefined
 */
export function translate(messages, key, options = {}) {
  const { params, fallback, fallbackOn } = options
  const raw = lookup(messages, key)

  // 命中的是对象说明 key 指到了分组，不是具体文案
  if (typeof raw === 'string') return interpolate(raw, params)
  if (raw !== undefined && typeof raw !== 'string') return key

  if (fallbackOn !== false && fallback) {
    const backup = lookup(fallback, key)
    if (typeof backup === 'string') return interpolate(backup, params)
  }

  return key
}

/**
 * 收集某个语言里缺失（相对基准语言）的 key，用于开发期检查
 * @returns {string[]}
 */
export function missingKeys(baseMessages, messages, prefix = '') {
  const missing = []

  for (const [key, value] of Object.entries(baseMessages || {})) {
    const path = prefix ? `${prefix}.${key}` : key

    if (value && typeof value === 'object') {
      missing.push(...missingKeys(value, messages?.[key] || {}, path))
      continue
    }

    if (typeof messages?.[key] !== 'string') missing.push(path)
  }

  return missing
}

/** 收集语言里多出来的 key（基准语言没有），通常是改名后忘了删 */
export function extraKeys(baseMessages, messages, prefix = '') {
  const extra = []

  for (const [key, value] of Object.entries(messages || {})) {
    const path = prefix ? `${prefix}.${key}` : key

    if (value && typeof value === 'object') {
      extra.push(...extraKeys(baseMessages?.[key] || {}, value, path))
      continue
    }

    if (typeof baseMessages?.[key] !== 'string') extra.push(path)
  }

  return extra
}

/**
 * 根据浏览器语言列表挑一个可用语言
 * 先精确匹配（en-US），再匹配主语言（en），最后用默认值
 */
export function detectLocale(available, candidates, fallback) {
  const list = (candidates || []).map((item) => String(item || '').toLowerCase())

  for (const candidate of list) {
    const exact = available.find((code) => code.toLowerCase() === candidate)
    if (exact) return exact
  }

  for (const candidate of list) {
    const main = candidate.split('-')[0]
    const loose = available.find((code) => code.toLowerCase().split('-')[0] === main)
    if (loose) return loose
  }

  return fallback || available[0]
}
