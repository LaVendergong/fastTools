/**
 * 用 Google OSV 漏洞库核验 package-lock.json 里的全部依赖。
 * OSV-Scanner 用的就是这个数据源，这里直接查 API，不依赖二进制下载。
 *
 * 用法：node scripts/osv-scan.mjs
 */
import { readFileSync } from 'node:fs'

const OSV_BATCH = 'https://api.osv.dev/v1/querybatch'
const OSV_VULN = 'https://api.osv.dev/v1/vulns'

const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'))
const packages = Object.entries(lock.packages || {})
  .filter(([path, meta]) => path && meta.version && !meta.dev)
  .map(([path, meta]) => ({ name: path.replace(/^.*node_modules\//, ''), version: meta.version }))

console.log(`检查 ${packages.length} 个生产依赖…`)

const chunkSize = 100
const hits = []

for (let i = 0; i < packages.length; i += chunkSize) {
  const batch = packages.slice(i, i + chunkSize)
  const res = await fetch(OSV_BATCH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      queries: batch.map((p) => ({ package: { name: p.name, ecosystem: 'npm' }, version: p.version })),
    }),
  })

  if (!res.ok) {
    console.error('OSV 请求失败：', res.status, await res.text())
    process.exit(2)
  }

  const data = await res.json()
  ;(data.results || []).forEach((result, index) => {
    const vulns = result.vulns || []
    if (!vulns.length) return
    hits.push({
      name: batch[index].name,
      version: batch[index].version,
      ids: vulns.map((v) => v.id),
    })
  })
}

// 有依据的误报豁免：清单里必须写明理由与公告链接
let allowlist = []
try {
  allowlist = JSON.parse(readFileSync('security/osv-allowlist.json', 'utf8'))
} catch {
  /* 没有清单就按全部未知处理 */
}

const isAllowed = (name, id) =>
  allowlist.find((item) => item.id === id && (!item.package || item.package === name))

const real = []
const suppressed = []

for (const hit of hits) {
  for (const id of hit.ids) {
    const allow = isAllowed(hit.name, id)
    if (allow) suppressed.push({ ...hit, id, reason: allow.reason, reference: allow.reference })
    else real.push({ ...hit, id })
  }
}

if (suppressed.length) {
  console.log(`\n已豁免 ${suppressed.length} 条（OSV 数据滞后造成的误报）：`)
  for (const item of suppressed) {
    console.log(`- ${item.name}@${item.version} ${item.id}`)
    console.log(`  理由：${item.reason}`)
    if (item.reference) console.log(`  依据：${item.reference}`)
  }
}

if (!real.length) {
  console.log('\n✓ 没有未处理的高危依赖')
  process.exit(0)
}

console.log(`\n✗ 发现 ${real.length} 条未处理漏洞：`)
for (const hit of real) {
  console.log(`- ${hit.name}@${hit.version}: ${hit.id}`)
  try {
    const detail = await fetch(`${OSV_VULN}/${hit.id}`).then((r) => r.json())
    const severity = detail.database_specific?.severity || detail.severity?.[0]?.score || '-'
    console.log(`    [${severity}] ${(detail.summary || '').slice(0, 100)}`)
  } catch {
    /* 详情拉取失败不影响主结论 */
  }
}
process.exit(1)
