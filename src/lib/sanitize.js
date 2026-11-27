/**
 * HTML 净化：用于把用户内容（Markdown 预览）安全地渲染出来。
 *
 * 正则净化挡不住 `jav&#x61;script:` 这类实体编码绕过，所以这里改成
 * 先交给浏览器解析成 DOM，再按白名单逐节点处理 —— 属性值此时已被解码，
 * 判定的是真实协议。
 */

export const ALLOWED_TAGS = [
  'a', 'b', 'blockquote', 'br', 'code', 'dd', 'del', 'div', 'dl', 'dt', 'em', 'font', 'h1',
  'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'i', 'img', 'ins', 'kbd', 'li', 'mark', 'ol', 'p', 'pre',
  's', 'small', 'span', 'strong', 'sub', 'sup', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead',
  'tr', 'u', 'ul',
]

/** 直接整体删除的标签（连内容一起），避免留下可利用的骨架 */
export const DROP_TAGS = [
  'script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'select',
  'textarea', 'link', 'meta', 'base', 'svg', 'math', 'template', 'noscript', 'audio', 'video',
  'source', 'track', 'canvas',
]

/** 允许保留的属性（其余一律删掉，含全部 on* 事件属性） */
const ALLOWED_ATTRS = new Set([
  'href', 'src', 'alt', 'title', 'width', 'height', 'colspan', 'rowspan', 'align', 'start',
  'color', 'size', 'face', 'lang', 'dir', 'rel', 'target', 'class',
])

const URL_ATTRS = new Set(['href', 'src', 'action', 'formaction', 'xlink:href', 'poster'])
const SAFE_SCHEMES = new Set(['http', 'https', 'mailto', 'tel', 'ftp', 'blob'])

/**
 * 判断链接是否安全。
 * 相对路径、锚点、协议相对地址都放行；data: 只允许图片。
 */
export function isSafeUrl(rawUrl, { allowDataImage = false } = {}) {
  const url = String(rawUrl ?? '').trim()
  if (!url) return true

  // 去掉不可见字符，防止 "java\tscript:" 这类绕过
  const normalized = url.replace(/[\u0000-\u0020\u007f-\u009f]/g, '')
  if (!normalized) return true

  if (normalized.startsWith('#') || normalized.startsWith('/') || normalized.startsWith('./')) {
    return true
  }
  if (normalized.startsWith('?')) return true

  const match = /^([a-z][a-z0-9+.-]*):/i.exec(normalized)
  if (!match) return true // 相对路径，如 a/b.png

  const scheme = match[1].toLowerCase()
  if (SAFE_SCHEMES.has(scheme)) return true
  if (scheme === 'data') {
    return allowDataImage && /^data:image\/(png|jpeg|jpg|gif|webp|svg\+xml);/i.test(normalized)
  }
  return false
}

function cleanElement(el) {
  const tag = el.tagName.toLowerCase()

  for (const attr of [...el.attributes]) {
    const name = attr.name.toLowerCase()

    if (!ALLOWED_ATTRS.has(name)) {
      el.removeAttribute(attr.name)
      continue
    }

    if (URL_ATTRS.has(name)) {
      const allowData = name === 'src' && tag === 'img'
      if (!isSafeUrl(attr.value, { allowDataImage: allowData })) {
        el.removeAttribute(attr.name)
      }
    }
  }

  // 新窗口打开时补上防反向控制
  if (tag === 'a' && el.getAttribute('target') === '_blank') {
    el.setAttribute('rel', 'noopener noreferrer')
  }
}

function walk(parent) {
  for (const node of [...parent.childNodes]) {
    if (node.nodeType === 3) continue // 文本

    if (node.nodeType !== 1) {
      // 注释、处理指令等直接丢弃
      node.remove()
      continue
    }

    const tag = node.tagName.toLowerCase()

    if (DROP_TAGS.includes(tag)) {
      node.remove()
      continue
    }

    if (!ALLOWED_TAGS.includes(tag)) {
      // 不认识的标签：保留文字，去掉壳
      const text = document.createTextNode(node.textContent || '')
      node.replaceWith(text)
      continue
    }

    cleanElement(node)
    walk(node)
  }
}

/** 浏览器环境下做 DOM 级净化；非浏览器环境退化为空字符串（不应发生） */
export function sanitizeHtmlDom(html) {
  const source = String(html ?? '')
  if (!source) return ''
  if (typeof document === 'undefined') return ''

  const tpl = document.createElement('template')
  tpl.innerHTML = source
  walk(tpl.content)
  return tpl.innerHTML
}
