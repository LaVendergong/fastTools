/**
 * 用 MyMemory 批量翻译 scripts/i18n-pending.json 里的中文文案。
 * 结果写入 scripts/i18n-dict.json（全局 zh→en），按工具生成 i18n/en.json。
 * 支持断点续跑：已翻译的条目直接复用。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const pending = JSON.parse(readFileSync('scripts/i18n-pending.json', 'utf8'))
const dictPath = 'scripts/i18n-dict.json'
let dict = existsSync(dictPath) ? JSON.parse(readFileSync(dictPath, 'utf8')) : {}

const all = [...new Set(Object.values(pending).flat())]
const todo = all.filter((s) => !dict[s])
console.log(`总计 ${all.length} 条，待译 ${todo.length} 条`)

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function request(text, attempt = 0) {
  const body = new URLSearchParams()
  body.set('q', text)
  body.set('langpair', 'zh-CN|en')
  body.set('de', 'toolbox@example.com')
  try {
    const res = await fetch('https://api.mymemory.translated.net/get', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json()
    if (data.quotaFinished) throw new Error('QUOTA')
    if (data.responseStatus !== 200) throw new Error(data.responseDetails || 'bad status')
    return data.responseData.translatedText
  } catch (e) {
    if (attempt < 3 && e.message !== 'QUOTA') {
      await sleep(2000 * (attempt + 1))
      return request(text, attempt + 1)
    }
    throw e
  }
}

const BATCH_SIZE = 25
const MAX_BATCHES = Number(process.argv[2] || Infinity)
const batches = []
for (let i = 0; i < todo.length; i += BATCH_SIZE) {
  batches.push(todo.slice(i, i + BATCH_SIZE))
}
const run = batches.slice(0, MAX_BATCHES)

let done = 0
let failed = 0
for (let i = 0; i < run.length; i++) {
  const batch = run[i]
  const text = batch.join('\n')
  try {
    const out = await request(text)
    const lines = out.split('\n')
    if (lines.length === batch.length) {
      batch.forEach((zh, j) => {
        const en = lines[j].trim()
        if (en && en !== zh) dict[zh] = en
      })
    } else {
      // 行数不齐时逐条翻译，保证对齐
      for (const zh of batch) {
        try {
          const en = (await request(zh)).trim()
          if (en && en !== zh) dict[zh] = en
          await sleep(400)
        } catch {
          failed++
        }
      }
    }
    done += batch.length
  } catch (e) {
    failed += batch.length
    console.log(`✗ 批次 ${i + 1}/${run.length}：${e.message}`)
    if (e.message === 'QUOTA') break
  }
  writeFileSync(dictPath, JSON.stringify(dict, null, 2), 'utf8')
  if ((i + 1) % 10 === 0 || i === run.length - 1) {
    console.log(`进度 ${i + 1}/${run.length}，已译 ${done}，失败 ${failed}`)
  }
  await sleep(400)
}

// 按工具生成 i18n/en.json，只保留真正翻译出来的词条
let generated = 0
for (const [tool, keys] of Object.entries(pending)) {
  const entries = {}
  for (const zh of keys) {
    const en = dict[zh]
    if (en && en !== zh) entries[zh] = en
  }
  if (!Object.keys(entries).length) continue
  const dir = join('src/tools', tool, 'i18n')
  mkdirSync(dir, { recursive: true })
  const target = join(dir, 'en.json')
  if (existsSync(target)) {
    const old = JSON.parse(readFileSync(target, 'utf8'))
    Object.assign(entries, old)
  }
  writeFileSync(target, JSON.stringify(entries, null, 2) + '\n', 'utf8')
  generated++
}

console.log(`完成：词典 ${Object.keys(dict).length} 条，生成 ${generated} 个工具词表`)
