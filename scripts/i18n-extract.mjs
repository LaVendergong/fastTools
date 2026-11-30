/**
 * 扫描 src/tools 下所有 .vue，提取包含中文的「用户可见文案」，按工具目录汇总。
 * 输出 scripts/i18n-pending.json，供批量翻译与包裹使用。
 *
 * 只取单行、长度合理的字符串；跳过代码注释、多行模板串、含 JS 语法的片段。
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const CJK = /[\u3400-\u9fff]/
const MAX_LEN = 160
const CODE_HINT = /(?:function\s|\bconst\s|\blet\s|\breturn\b|=>|\bif\s*\(|\bnew\s+|\bawait\b|\.value\s*=|\{\{|\}\})/

function vueFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) vueFiles(full, out)
    else if (name.endsWith('.vue')) out.push(full)
  }
  return out
}

function norm(s) {
  return s.replace(/\s+/g, ' ').trim()
}

function keep(s) {
  if (!s || !CJK.test(s) || s.length > MAX_LEN) return false
  if (CODE_HINT.test(s)) return false
  if (/^<\/?[a-zA-Z!]/.test(s)) return false
  if (/^https?:\/\//.test(s)) return false
  return true
}

/** 把含插值的文本拆成纯文本片段，只收中文片段 */
function addSegments(text, found) {
  for (const part of String(text).split(/(\{\{[\s\S]*?\}\})/)) {
    if (!part || /^\{\{/.test(part)) continue
    if (keep(part)) found.add(norm(part))
  }
}

/** 根 <template> 里可能嵌套 <template v-if>，要取到最后一个 </template> */
function rootTemplate(src) {
  const start = src.indexOf('<template>')
  if (start < 0) return ''
  const scriptAt = src.indexOf('<script', start)
  const end = src.lastIndexOf('</template>', scriptAt > 0 ? scriptAt : src.length)
  return end > start ? src.slice(start + '<template>'.length, end) : ''
}

function extract(file) {
  // 已经包过 tt() 的文案不再当新词条
  const src = readFileSync(file, 'utf8').replace(
    /\btt\(\s*(['"])(?:\\.|(?!\1)[^\\])*\1\s*\)/g,
    '',
  )
  const found = new Set()

  // 模板区：文本节点 + 带引号的属性值 + {{ }} 内的字符串字面量
  const template = rootTemplate(src)

  for (const m of template.matchAll(/>([^<>]*<)/g)) {
    addSegments(m[1].replace(/<$/, ''), found)
  }
  for (const m of template.matchAll(/(?:^|\s)([\w:.-]+)=(["'])([^"']*)\2/g)) {
    addSegments(m[3], found)
  }
  // {{ ... }} 表达式里的中文字符串字面量
  for (const m of template.matchAll(/\{\{([\s\S]*?)\}\}/g)) {
    for (const q of m[1].matchAll(/'([^'\n]*[\u3400-\u9fff][^'\n]*)'/g)) {
      if (keep(q[1])) found.add(norm(q[1]))
    }
  }

  // 脚本区：单行字符串字面量（单/双引号），跳过多行反引号
  const script = (src.match(/<script[^>]*>([\s\S]*?)<\/script>/) || [])[1] || ''
  for (const m of script.matchAll(/(['"])((?:(?!\1)[^\\\n])*)\1/g)) {
    if (keep(m[2])) found.add(norm(m[2]))
  }
  for (const m of script.matchAll(/`([^`\n]*[\u3400-\u9fff][^`\n]*)`/g)) {
    if (keep(m[1])) found.add(norm(m[1]))
  }

  return [...found]
}

const root = 'src/tools'
const result = {}
// 这 6 个工具此前已人工完整适配，跳过；其余工具即使刚生成了部分词表也要重新扫描
const already = new Set(['base64', 'diff', 'hash', 'image-editor', 'json', 'uuid'])

for (const name of readdirSync(root)) {
  const dir = join(root, name)
  if (!statSync(dir).isDirectory() || already.has(name)) continue
  const files = vueFiles(dir)
  const set = new Set()
  for (const file of files) for (const s of extract(file)) set.add(s)
  if (set.size) result[name] = [...set].sort()
}

writeFileSync('scripts/i18n-pending.json', JSON.stringify(result, null, 2), 'utf8')
const tools = Object.keys(result)
const total = tools.reduce((n, id) => n + result[id].length, 0)
const all = new Set(tools.flatMap((id) => result[id]))
console.log(`待处理工具：${tools.length}`)
console.log(`待译文案：${total} 条（全局去重 ${all.size} 条）`)
console.log('输出：scripts/i18n-pending.json')
