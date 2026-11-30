/**
 * SVG 图标的解析、清理与导出（纯函数）
 * 只做文本处理，不依赖 DOM —— 渲染交给 <img src="data:...">，天然不会执行脚本
 */

export function isSvg(text) {
  const source = String(text ?? '').trim()
  return source.startsWith('<svg') || /<svg[\s>]/i.test(source.slice(0, 400))
}

function attr(source, name) {
  const match = new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i').exec(source)
  if (!match) return ''
  return match[2] ?? match[3] ?? ''
}

/** 提取图标的关键信息，用于信息面板 */
export function parseSvgInfo(input) {
  const source = String(input ?? '')
  const clean = source.replace(/<!--[\s\S]*?-->/g, '')

  const viewBox = attr(clean, 'viewBox')
  const width = attr(clean, 'width')
  const height = attr(clean, 'height')

  const elements = (clean.match(/<[a-zA-Z][a-zA-Z0-9:-]*/g) || []).length
  const paths = (clean.match(/<path[\s>]/gi) || []).length

  // 颜色：只统计 fill / stroke 的具体值
  const colors = new Set()
  const colorRe = /(?:fill|stroke)\s*=\s*"([^"]*)"/gi
  let match
  while ((match = colorRe.exec(clean)) !== null) {
    const value = match[1].trim()
    if (!value || value === 'none' || value === 'currentColor') continue
    if (value.startsWith('url(')) continue
    colors.add(value)
  }

  const hasScript = /<script\b|\son[a-z]+\s*=/i.test(clean)
  const hasExternal = /<image\b|xlink:href\s*=\s*"https?:|href\s*=\s*"https?:/i.test(clean)
  const hasForeign = /<foreignObject\b/i.test(clean)

  return {
    viewBox,
    width,
    height,
    elements,
    paths,
    colors: [...colors],
    bytes: new Blob([source]).size,
    hasScript,
    hasExternal,
    hasForeign,
    // 没有 viewBox 时缩放会失真，提示一下
    scalable: Boolean(viewBox) || (!width && !height),
  }
}

const EDITOR_SIGNS = /\b(?:inkscape|sodipodi|adobe|sketch|figma|serif|xlink)\b/i

/** 清理导出：去掉编辑器垃圾与注释，压缩空白 */
export function optimizeSvg(input) {
  let out = String(input ?? '')

  out = out.replace(/<\?xml[\s\S]*?\?>/gi, '')
  out = out.replace(/<!DOCTYPE[\s\S]*?>/gi, '')
  out = out.replace(/<!--[\s\S]*?-->/g, '')
  out = out.replace(/<metadata[\s\S]*?<\/metadata>/gi, '')
  out = out.replace(/<sodipodi:[\s\S]*?\/>/gi, '')
  out = out.replace(/<sodipodi:[\s\S]*?<\/sodipodi:[^>]*>/gi, '')

  // 编辑器专属属性
  out = out.replace(/\sdata-[\w:-]+\s*=\s*"[^"]*"/gi, '')
  out = out.replace(/\s(?:inkscape|sodipodi|serif|sketch|figma|adobe):[\w:-]+\s*=\s*"[^"]*"/gi, '')
  out = out.replace(/\sxmlns:(?:inkscape|sodipodi|serif|sketch|figma|adobe|x|i|graph)\s*=\s*"[^"]*"/gi, '')
  out = out.replace(/\s(?:enable-background|xml:space)\s*=\s*"[^"]*"/gi, '')

  // 标签之间的空白折叠成无
  out = out.replace(/>\s+</g, '><')
  out = out.replace(/\s{2,}/g, ' ')
  out = out.replace(/\s+\/>/g, '/>')
  return out.trim()
}

/** 是否还残留编辑器痕迹（用于提示"优化可减少 x 字节"） */
export function hasEditorJunk(input) {
  const source = String(input ?? '')
  return EDITOR_SIGNS.test(source) || /<!--/.test(source) || /<\?xml/i.test(source)
}

/** data URL，用于 <img> 预览（不会执行脚本） */
export function toDataUrl(input) {
  const compact = String(input ?? '').replace(/\s+/g, ' ').trim()
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(compact)}`
}

/** CSS 背景图写法 */
export function toCssBackground(input) {
  return `background-image: url("${toDataUrl(input)}");`
}

/**
 * 换色：把 fill / stroke 的具体色值替换成目标色。
 * none 与 url(#...) 保持不动，否则会破坏渐变与镂空。
 */
export function recolor(input, color) {
  if (!color) return String(input ?? '')
  return String(input ?? '')
    .replace(/(fill\s*=\s*")([^"]*)(")/gi, (all, open, value, close) =>
      !value || value === 'none' || value.startsWith('url(') || value === 'currentColor'
        ? all
        : `${open}${color}${close}`,
    )
    .replace(/(stroke\s*=\s*")([^"]*)(")/gi, (all, open, value, close) =>
      !value || value === 'none' || value.startsWith('url(') || value === 'currentColor'
        ? all
        : `${open}${color}${close}`,
    )
}

function toComponentName(name) {
  const base = String(name || 'icon')
    .replace(/\.svg$/i, '')
    .replace(/[^a-zA-Z0-9]+(.)/g, (_, c) => c.toUpperCase())
    .replace(/^[a-z]/, (c) => c.toUpperCase())
    .replace(/^[^A-Za-z]/, 'I')
  return `${base || 'Icon'}`
}

/** 生成可直接落盘的 Vue SFC */
export function toVueComponent(name, input) {
  const component = toComponentName(name)
  const svg = optimizeSvg(input)
    .replace(/<svg\b([^>]*)>/i, (all, attrs) => {
      const cleaned = attrs
        .replace(/\s(width|height)\s*=\s*"[^"]*"/gi, '')
        .replace(/\sfill\s*=\s*"[^"]*"/gi, '')
      return `<svg${cleaned} width="1em" height="1em" fill="currentColor">`
    })

  return `<template>\n  ${svg}\n</template>\n\n<script setup>\ndefineProps({\n  size: { type: [Number, String], default: '1em' },\n})\n</script>\n\n<!-- 用法：<${component} :size="24" style="color: #2d70b3" /> -->\n`
}
