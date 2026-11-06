/**
 * 批量二维码的输入解析与命名（纯函数）
 */

/** 文件名里不能出现的字符 */
export function safeFileName(input, fallback = 'qr') {
  const cleaned = String(input ?? '')
    .trim()
    // eslint-disable-next-line no-control-regex
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '')
    .replace(/\s+/g, '-')
    .slice(0, 40)
  return cleaned || fallback
}

/** 序号补零，保证 zip 里按名称排序与输入顺序一致 */
export function padIndex(index, total) {
  const width = String(Math.max(total, 1)).length
  return String(index + 1).padStart(Math.max(3, width), '0')
}

/**
 * 解析输入文本。
 * 每行一条；withName 为 true 时按「内容,文件名」拆分（只按第一个逗号拆，内容里可以再带逗号）。
 * @returns {{items: Array<{content: string, name: string, line: number}>, invalid: Array<{line: number, reason: string}>}}
 */
export function parseEntries(text, { withName = false } = {}) {
  const items = []
  const invalid = []
  const lines = String(text ?? '').split('\n')

  lines.forEach((raw, index) => {
    const line = raw.trim()
    if (!line) return

    let content = line
    let name = ''

    if (withName) {
      const comma = line.indexOf(',')
      if (comma === -1) {
        invalid.push({ line: index + 1, reason: '缺少逗号分隔的文件名' })
        return
      }
      content = line.slice(0, comma).trim()
      name = line.slice(comma + 1).trim()
      if (!content) {
        invalid.push({ line: index + 1, reason: '内容为空' })
        return
      }
    }

    items.push({ content, name, line: index + 1 })
  })

  return { items, invalid }
}

/** 按内容长度和纠错级别给个粗略的容量提示 */
export function capacityWarning(items) {
  return items.filter((item) => item.content.length > 1200).map((item) => item.line)
}

/** 生成 zip 内文件名，重名时自动加 -2、-3 */
export function buildFileNames(items, prefix = 'qr') {
  const used = new Map()
  return items.map((item, index) => {
    const base = item.name ? safeFileName(item.name) : `${prefix}-${padIndex(index, items.length)}`
    const count = (used.get(base) || 0) + 1
    used.set(base, count)
    return `${count > 1 ? `${base}-${count}` : base}.png`
  })
}
