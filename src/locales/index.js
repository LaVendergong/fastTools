import zhCN from './zh-CN.js'
import enUS from './en-US.js'

/** 所有可用语言，顺序即切换菜单里的顺序 */
export const LOCALES = [zhCN, enUS]

export const DEFAULT_LOCALE = 'zh-CN'

const MESSAGES = {
  'zh-CN': zhCN,
  'en-US': enUS,
}

/** 取某语言的词条；未知语言回落到默认语言 */
export function messagesOf(code) {
  return MESSAGES[code] || MESSAGES[DEFAULT_LOCALE]
}

export const LOCALE_CODES = LOCALES.map((item) => item.meta.code)
