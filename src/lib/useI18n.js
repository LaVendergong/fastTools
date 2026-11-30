/**
 * i18n 的 Vue 封装：语言状态 + 持久化 + 上下文注入。
 * 纯逻辑（取值、插值、回落）都在 ./i18n.js，这里只管响应式。
 */
import { inject, provide, ref } from 'vue'
import { readJSON, writeJSON } from './storage.js'
import { detectLocale, translate } from './i18n.js'
import { DEFAULT_LOCALE, LOCALES, LOCALE_CODES, messagesOf } from '../locales/index.js'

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

/** 组件内取用；没被 provide 时给一份兜底，避免组件单独使用时报错 */
export function useI18n() {
  const injected = inject(INJECT_KEY, null)
  if (injected) return injected

  const locale = ref(DEFAULT_LOCALE)
  return { locale, t: makeTranslator(locale), locales: LOCALES, setLocale: () => {} }
}
