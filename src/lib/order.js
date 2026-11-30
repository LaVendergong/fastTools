/**
 * 工具顺序的纯逻辑：把保存的 id 顺序套用到当前工具列表上
 * 单独成模块是为了能在 Node 里测，不依赖 Vue
 */

/**
 * 按 ids 重排 items。
 * - ids 里存在但 items 里没有的忽略（工具被删了）
 * - items 里存在但 ids 里没有的追加到末尾（版本新增的工具）
 * 中间夹着不可见项时保持它们的相对位置不受影响。
 */
export function applyOrder(items, ids, key = 'id') {
  const pool = new Map(items.map((item) => [item[key], item]))
  const ordered = []

  for (const id of Array.isArray(ids) ? ids : []) {
    const item = pool.get(id)
    if (!item) continue
    ordered.push(item)
    pool.delete(id)
  }

  for (const item of items) {
    if (pool.has(item[key])) ordered.push(item)
  }

  return ordered
}

/** 把 from 位置的元素移到 to 位置；越界或原地不动时原样返回 */
export function moveItem(list, from, to) {
  const size = list.length
  if (from === to) return list
  if (from < 0 || to < 0 || from >= size || to >= size) return list

  const next = list.slice()
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

/**
 * 按 id 移动：把 fromId 放到 toId 现在占的位置。
 * 用 id 而不是下标，是因为列表可能被分类 / 搜索过滤过，下标对不上。
 */
export function moveBefore(list, fromId, toId) {
  if (fromId === toId) return list
  const from = list.findIndex((item) => item.id === fromId)
  const to = list.findIndex((item) => item.id === toId)
  if (from < 0 || to < 0) return list
  return moveItem(list, from, to)
}

export function idsOf(list) {
  return (list || []).map((item) => item.id)
}

/** 读到的存档可能是脏数据，收敛成干净的 id 数组 */
export function sanitizeIds(raw) {
  if (!Array.isArray(raw)) return []
  const seen = new Set()
  const out = []
  for (const id of raw) {
    if (typeof id !== 'string' || !id || seen.has(id)) continue
    seen.add(id)
    out.push(id)
  }
  return out
}
