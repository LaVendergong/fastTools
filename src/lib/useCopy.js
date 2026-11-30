import { onBeforeUnmount, ref } from 'vue'

/**
 * 统一的「复制并提示」逻辑。
 * 各工具原来各自实现了一份：写剪贴板、把 copied 设成某个 key、1.2 秒后清空。
 *
 * const { copied, copy } = useCopy()
 * copy(text, 'json')   // 模板里 copied === 'json' 时显示「已复制」
 */
export function useCopy(resetDelay = 1200) {
  const copied = ref('')
  let timer = null

  async function copy(text, tag = '') {
    if (text === null || text === undefined || text === '') return false

    // 防呆：模板里写成 @click="copy" 时，第一个参数会是 PointerEvent，
    // 直接 String(event) 会复制出 "[object PointerEvent]"。
    // 数字、布尔等基本类型仍然允许（内部会转成字符串）。
    if (typeof text === 'object' || typeof text === 'function') {
      if (import.meta.env.DEV) {
        console.warn('[useCopy] 需要传入要复制的文本，收到的是对象，已忽略：', text)
      }
      return false
    }

    const value = String(text)
    if (!value) return false

    try {
      await navigator.clipboard.writeText(value)
      copied.value = tag
      clearTimeout(timer)
      timer = setTimeout(() => {
        if (copied.value === tag) copied.value = ''
      }, resetDelay)
      return true
    } catch {
      // 非安全上下文或用户拒绝授权时静默失败
      return false
    }
  }

  onBeforeUnmount(() => clearTimeout(timer))

  return { copied, copy }
}
