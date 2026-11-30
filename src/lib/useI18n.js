/**
 * i18n 的 Vue 封装：语言状态 + 持久化 + 上下文注入。
 * 纯逻辑（取值、插值、回落）都在 ./i18n.js，这里只管响应式。
 */
import { inject, provide, ref } from 'vue'
import { readJSON, writeJSON } from './storage.js'
import { detectLocale, interpolate, translate } from './i18n.js'
import { DEFAULT_LOCALE, LOCALES, LOCALE_CODES, messagesOf } from '../locales/index.js'

/**
 * 每个工具自带翻译文件：src/tools/<目录>/i18n/<语言>.json
 * 用 glob 自动收集，新增工具只要放一个 JSON，不用改任何注册表。
 * 文件内容是「中文原文 → 译文」，没收录的文案运行时回落中文。
 */
const TOOL_FILES = import.meta.glob('../tools/*/i18n/*.json', { eager: true })

const TOOL_MESSAGES = (() => {
  const table = {}
  for (const [path, mod] of Object.entries(TOOL_FILES)) {
    const match = /\/tools\/([^/]+)\/i18n\/([^.]+)\.json$/.exec(path)
    if (!match) continue
    const [, folder, lang] = match
    const dict = mod.default || mod
    if (!dict || typeof dict !== 'object') continue
    table[lang] ||= {}
    table[lang][folder] = dict
  }
  return table
})()

/** 取某语言下某个工具的词表；'en-US' 找不到时退到 'en' */
export function toolMessages(toolId, locale) {
  const exact = TOOL_MESSAGES[locale]
  if (exact?.[toolId]) return exact[toolId]
  const main = String(locale).split('-')[0]
  return TOOL_MESSAGES[main]?.[toolId] || null
}

const STORAGE_KEY = 'toolbox:locale'
const INJECT_KEY = Symbol.for('toolbox:i18n')

function makeTranslator(localeRef) {
  return function t(key, params) {
    return translate(messagesOf(localeRef.value), key, {
      params,
      fallback: messagesOf(DEFAULT_LOCALE),
    })
  }
}

/** 在根组件调用一次，子组件用 useI18n() 取用 */
export function provideI18n() {
  const saved = readJSON(STORAGE_KEY, '')
  const browserLanguages =
    typeof navigator === 'undefined' ? [] : navigator.languages || [navigator.language]

  const initial = LOCALE_CODES.includes(saved)
    ? saved
    : detectLocale(LOCALE_CODES, browserLanguages, DEFAULT_LOCALE)

  const locale = ref(initial)
  const t = makeTranslator(locale)

  function setLocale(code) {
    if (!LOCALE_CODES.includes(code) || code === locale.value) return
    locale.value = code
    writeJSON(STORAGE_KEY, code)
    if (typeof document !== 'undefined') document.documentElement.setAttribute('lang', code)
  }

  const ctx = { locale, t, locales: LOCALES, setLocale }
  provide(INJECT_KEY, ctx)
  return ctx
}

/**
 * 工具内部文案的翻译函数：以中文原文为 key
 *
 * const tt = useToolT('image')
 * tt('打开图片')                    // zh: 打开图片 / en: Open image
 * tt('比原图小 {n}%', { n: 12 })    // 支持占位符
 *
 * 没收录的文案原样返回中文，因此可以逐个工具增量接入。
 */
export function useToolT(toolId) {
  const { locale } = useI18n()

  return function tt(zh, params) {
    if (locale.value === DEFAULT_LOCALE) return interpolate(zh, params)

    const hit = toolMessages(toolId, locale.value)?.[zh]
    return interpolate(hit || zh, params)
  }
}

/** 组件内取用；没被 provide 时给一份兜底，避免组件单独使用时报错 */
export function useI18n() {
  const injected = inject(INJECT_KEY, null)
  if (injected) return injected

  const locale = ref(DEFAULT_LOCALE)
  return { locale, t: makeTranslator(locale), locales: LOCALES, setLocale: () => {} }
}
