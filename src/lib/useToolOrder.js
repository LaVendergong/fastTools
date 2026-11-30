/**
 * 工具顺序的持久化：默认按注册表顺序，用户拖动后记到 localStorage
 */
import { computed, ref } from 'vue'
import { readJSON, writeJSON } from './storage'
import { applyOrder, idsOf, moveBefore, sanitizeIds } from './order'

const STORAGE_KEY = 'toolbox:toolOrder'

export function useToolOrder(source) {
  const saved = sanitizeIds(readJSON(STORAGE_KEY, []))
  const ordered = ref(applyOrder(source, saved))
  const defaultIds = idsOf(applyOrder(source, [])).join(',')

  // 顺序是否被用户改过（决定要不要显示「恢复默认」）
  const customized = computed(() => idsOf(ordered.value).join(',') !== defaultIds)

  /** 把 fromId 拖到 toId 的位置 */
  function moveById(fromId, toId) {
    const next = moveBefore(ordered.value, fromId, toId)
    if (next === ordered.value) return
    ordered.value = next
  }

  /** 拖动结束后才落盘，避免拖动过程中频繁写 */
  function persist() {
    writeJSON(STORAGE_KEY, idsOf(ordered.value))
  }

  /** 恢复注册表默认顺序 */
  function reset() {
    ordered.value = applyOrder(source, [])
    writeJSON(STORAGE_KEY, [])
  }

  return { ordered, customized, moveById, persist, reset }
}
