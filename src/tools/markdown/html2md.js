/**
 * HTML ↔ Markdown：
 * - looksLikeHtml：判断内容是不是 HTML（含被实体转义的那种）
 * - sanitizeHtml：预览用白名单清洗，放行 font/br 等常见标签
 * - htmlToMarkdown：把 HTML 片段转成标准 Markdown
 * 不依赖 DOM，可在 Node 里测
 */

const ENTITY_MAP = {
  '&nbsp;': ' ',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&apos;': "'",
  '&#39;': "'",
  '&mdash;': '—',
  '&ndash;': '–',
  '&hellip;': '…',
  '&middot;': '·',
}

/** 解码常见实体；&amp; 放最后，避免二次解码 */
export function decodeEntities(text) {
  let out = String(text ?? '')
  for (const [entity, char] of Object.entries(ENTITY_MAP)) {
    out = out.split(entity).join(char)
  }
  out = out.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
  out = out.replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
  return out.replace(/&amp;/g, '&')
}

/** 判断内容是否含 HTML（含 &lt;font&gt; 这种被转义过的） */
export function looksLikeHtml(text) {
  const source = String(text ?? '')
  if (!source.trim()) return false

  const rawTags = (source.match(/<\/?[a-z][a-z0-9]*\b[^>]*>/gi) || []).length
  if (rawTags >= 3) return true

  // 从网页/Word 复制时常被转义成 &lt;p&gt;，也算 HTML
  const escapedTags = (source.match(/&lt;\/?[a-z][a-z0-9]*\b/gi) || []).length
  return escapedTags >= 3
}

const ALLOWED_TAGS = [
  'a', 'b', 'blockquote', 'br', 'code', 'del', 'div', 'em', 'font', 'h1', 'h2', 'h3', 'h4',
  'h5', 'h6', 'hr', 'i', 'img', 'li', 'mark', 'ol', 'p', 'pre', 's', 'span', 'strong', 'sub',
  'sup', 'table', 'tbody', 'td', 'th', 'thead', 'tr', 'u', 'ul',
]

/** 预览用的白名单清洗：去掉脚本、事件属性、javascript: 与不认识的标签 */
export function sanitizeHtml(html) {
  return String(html ?? '')
    .replace(/<\s*(script|style|iframe|object|embed|link|meta)\b[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|style|iframe|object|embed|link|meta)\b[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/<([a-z][a-z0-9]*)\b([^>]*)>/gi, (tag, name, rest) =>
      ALLOWED_TAGS.includes(name.toLowerCase()) ? `<${name}${rest}>` : '',
    )
    .replace(/<\/([a-z][a-z0-9]*)\s*>/gi, (tag, name) =>
      ALLOWED_TAGS.includes(name.toLowerCase()) ? `</${name}>` : '',
    )
}

const ATTR_RE = (name) => new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')

function attrOf(tag, name) {
  const m = ATTR_RE(name).exec(tag)
  if (!m) return ''
  return m[2] ?? m[3] ?? m[4] ?? ''
}

/** 行内标签 → Markdown；font/span/u 这类只剥壳保留文字 */
function inline(text) {
  let out = String(text ?? '')

  out = out.replace(/<a\b[^>]*>([\s\S]*?)<\/a>/gi, (tag, inner) => {
    const href = attrOf(tag, 'href')
    const label = inline(inner).trim()
    if (!href) return label
    return `[${label || href}](${href})`
  })

  out = out.replace(/<img\b[^>]*\/?>/gi, (tag) => {
    const src = attrOf(tag, 'src')
    if (!src) return ''
    return `![${attrOf(tag, 'alt')}](${src})`
  })

  out = out.replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi, (_, __, inner) => {
    const body = inline(inner).trim()
    return body ? `**${body}**` : ''
  })
  out = out.replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi, (_, __, inner) => {
    const body = inline(inner).trim()
    return body ? `*${body}*` : ''
  })
  out = out.replace(/<(del|s|strike)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi, (_, __, inner) => {
    const body = inline(inner).trim()
    return body ? `~~${body}~~` : ''
  })
  out = out.replace(/<code\b[^>]*>([\s\S]*?)<\/code\s*>/gi, (_, inner) => {
    const raw = decodeEntities(inner).replace(/\n/g, ' ')
    return raw.trim() ? `\`${raw.trim()}\`` : ''
  })

  // 只保留文字的内联标签
  out = out.replace(/<\/?(font|span|u|sup|sub|small|big|mark|label|abbr|time)\b[^>]*>/gi, '')
  return out
}

// 表格单元格里的换行先用占位符，等所有替换跑完再还原成 <br>
// 否则后面的 <br> → 换行规则会把整行拆散
const CELL_BREAK = '\u0002'

/** 表格单元格：保留 <br> 作为换行，转义竖线 */
function cellText(html) {
  const withBreak = String(html).replace(/<br\s*\/?>/gi, CELL_BREAK)
  return inline(withBreak)
    .replace(/<[^>]*>/g, '')
    .replace(/\|/g, '\\|')
    .replace(/[\t\n\r]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function convertTable(table) {
  const rows = []
  const rowRe = /<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/gi
  let rowMatch
  while ((rowMatch = rowRe.exec(table)) !== null) {
    const cells = []
    const cellRe = /<(td|th)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi
    let cellMatch
    while ((cellMatch = cellRe.exec(rowMatch[1])) !== null) {
      cells.push(cellText(cellMatch[2]))
    }
    if (cells.length) rows.push(cells)
  }

  if (!rows.length) return ''

  const width = Math.max(...rows.map((r) => r.length))
  const grid = rows.map((row) => {
    const copy = [...row]
    while (copy.length < width) copy.push('')
    return copy
  })

  const head = grid[0]
  const rest = grid.slice(1)
  const lines = [
    `| ${head.join(' | ')} |`,
    `| ${head.map(() => '---').join(' | ')} |`,
    ...rest.map((row) => `| ${row.join(' | ')} |`),
  ]
  return `\n\n${lines.join('\n')}\n\n`
}

function convertList(listHtml, ordered) {
  const items = []
  const itemRe = /<li\b[^>]*>([\s\S]*?)<\/li\s*>/gi
  let match
  while ((match = itemRe.exec(listHtml)) !== null) {
    const body = inline(match[1]).replace(/\s+/g, ' ').trim()
    if (body) items.push(body)
  }
  if (!items.length) return '\n'
  const lines = items.map((item, i) => `${ordered ? `${i + 1}.` : '-'} ${item}`)
  return `\n\n${lines.join('\n')}\n\n`
}

/**
 * HTML → Markdown
 * @param {string} input
 * @returns {string}
 */
export function htmlToMarkdown(input) {
  let html = String(input ?? '').replace(/\r\n?/g, '\n')
  if (!html.trim()) return ''

  // 被实体转义的 HTML 先还原，否则下面一条都匹配不到
  if (/&lt;\/?[a-z]/i.test(html)) html = decodeEntities(html)

  html = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\s*(script|style|head|meta|title)\b[\s\S]*?<\s*\/\s*\1\s*>/gi, '')

  // 表格要最先处理，单元格里的 <br> 才不会被后面的规则打散
  html = html.replace(/<table\b[\s\S]*?<\/table\s*>/gi, (table) => convertTable(table))

  html = html
    .replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi, (_, level, inner) => {
      const title = inline(inner).replace(/\s+/g, ' ').trim()
      return title ? `\n\n${'#'.repeat(Number(level))} ${title}\n\n` : ''
    })
    .replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote\s*>/gi, (_, inner) => {
      const body = inline(inner).replace(/\s+/g, ' ').trim()
      return body ? `\n\n> ${body}\n\n` : ''
    })
    .replace(/<pre\b[^>]*>([\s\S]*?)<\/pre\s*>/gi, (_, inner) => {
      const code = decodeEntities(inner.replace(/<[^>]*>/g, '')).replace(/^\n+|\n+$/g, '')
      return code ? `\n\n\`\`\`\n${code}\n\`\`\`\n\n` : ''
    })
    .replace(/<ul\b[^>]*>([\s\S]*?)<\/ul\s*>/gi, (_, inner) => convertList(inner, false))
    .replace(/<ol\b[^>]*>([\s\S]*?)<\/ol\s*>/gi, (_, inner) => convertList(inner, true))
    .replace(/<hr\b[^>]*\/?>/gi, '\n\n---\n\n')
    .replace(/<br\b[^>]*\/?>/gi, '\n')
    .replace(/<\/p\s*>/gi, '\n\n')
    .replace(/<p\b[^>]*>/gi, '')
    .replace(/<\/div\s*>/gi, '\n')
    .replace(/<div\b[^>]*>/gi, '')

  html = inline(html)

  // 剩下的未知标签直接剥壳
  html = html.replace(/<[^>]*>/g, '')
  html = decodeEntities(html)

  return html
    .replace(new RegExp(CELL_BREAK, 'g'), '<br>')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** 转换后给一句人话总结，用于界面提示 */
export function describeConversion(before, after) {
  const removed = (String(before).match(/<[a-z][^>]*>/gi) || []).length
  return removed ? `已移除 ${removed} 个 HTML 标签` : '内容已是 Markdown，未做改动'
}
