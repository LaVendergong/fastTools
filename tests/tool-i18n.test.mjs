// 工具自带的 i18n JSON：格式正确、key 与组件里的中文原文对得上
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

function collectDirs(root) {
  const out = []
  for (const name of readdirSync(root)) {
    const full = join(root, name)
    if (!statSync(full).isDirectory()) continue
    out.push(full)
    out.push(...collectDirs(full))
  }
  return out
}

/** 找出所有 src/tools/<x>/i18n/<lang>.json */
function findToolLocales() {
  const files = []
  for (const dir of collectDirs('src/tools')) {
    if (!dir.endsWith('i18n')) continue
    const toolDir = dir.replace(/[\\/]i18n$/, '')
    for (const name of readdirSync(dir)) {
      if (!name.endsWith('.json')) continue
      files.push({
        toolDir,
        lang: name.replace(/\.json$/, ''),
        path: join(dir, name),
      })
    }
  }
  return files
}

const LOCALES = findToolLocales()

test('至少有一个工具接入了翻译', () => {
  assert.ok(LOCALES.length > 0, '没有找到任何 src/tools/*/i18n/*.json')
})

test('翻译文件都能解析，且值是字符串', () => {
  for (const item of LOCALES) {
    const raw = readFileSync(item.path, 'utf8')
    let dict
    assert.doesNotThrow(() => {
      dict = JSON.parse(raw)
    }, `${item.path} 不是合法 JSON`)

    for (const [key, value] of Object.entries(dict)) {
      assert.equal(typeof value, 'string', `${item.path} 的 ${key} 不是字符串`)
      assert.ok(value.trim(), `${item.path} 的 ${key} 是空字符串`)
      assert.notEqual(value, key, `${item.path} 的 ${key} 没有真正翻译`)
    }
  }
})

test('翻译的 key 能在对应组件里找到原文', () => {
  const problems = []

  for (const item of LOCALES) {
    const dict = JSON.parse(readFileSync(item.path, 'utf8'))
    // 文案可能来自组件，也可能来自同目录的数据模块（如 git 场景名）
    const files = readdirSync(item.toolDir).filter(
      (name) => name.endsWith('.vue') || name.endsWith('.js'),
    )
    const source = files
      .map((name) => readFileSync(join(item.toolDir, name), 'utf8'))
      .join('\n')

    // 文案已被包成 tt('...')，引号与反斜杠会被转义；把 tt 的实参还原出来一起比对
    const unwrapped = [...source.matchAll(/\btt\(\s*(['"])((?:\\.|(?!\1)[^\\])*)\1/g)]
      .map((m) => m[2].replace(/\\'/g, "'").replace(/\\"/g, '"').replace(/\\\\/g, '\\'))
    const haystack = source + '\n' + unwrapped.join('\n')
    const decode = (s) =>
      s.replace(/\\'/g, "'").replace(/\\"/g, '"').replace(/&quot;/g, '"').replace(/\\\\/g, '\\')

    for (const key of Object.keys(dict)) {
      if (!haystack.includes(key) && !haystack.includes(decode(key))) {
        problems.push(`${item.toolDir}/${item.lang}: "${key}" 在组件里找不到`)
      }
    }
  }

  assert.deepEqual(problems, [], problems.join('\n'))
})

test('组件里用了 tt(...) 就必须真的引入了 useToolT', () => {
  const problems = []

  for (const item of LOCALES) {
    for (const name of readdirSync(item.toolDir).filter((n) => n.endsWith('.vue'))) {
      const file = join(item.toolDir, name)
      const source = readFileSync(file, 'utf8')
      const uses = source.includes('tt(')
      const imported = source.includes('useToolT')
      if (uses && !imported) problems.push(`${file} 用了 tt() 但没引入 useToolT`)
      if (imported && !uses) problems.push(`${file} 引入了 useToolT 但没用`)
    }
  }

  assert.deepEqual(problems, [], problems.join('\n'))
})
