/**
 * i18n 静态一致性检查。
 *
 * 客户端 DICT 定义在 src/client/i18n.js 里，结构是稳定的：
 * `const DICT = { en: {...}, zh: {...} }`，键按 4 空格缩进排列。
 * 这里直接读源码做配对检查，防止「加了一条中文忘了加英文」这类漂移。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const CLIENT_DIR = fileURLToPath(new URL('../src/client/', import.meta.url))
const source = readFileSync(path.join(CLIENT_DIR, 'i18n.js'), 'utf8')
const usageSource = readdirSync(CLIENT_DIR)
  .filter((name) => name.endsWith('.js'))
  .map((name) => readFileSync(path.join(CLIENT_DIR, name), 'utf8'))
  .join('\n')

function dictSource() {
  const start = source.indexOf('const DICT = {')
  const end = source.indexOf('let t = (key) => key')
  assert.ok(start >= 0 && end > start, '没能定位 DICT 常量，测试需要跟着 client.js 结构调整')
  return source.slice(start, end)
}

/** 取出某个语言块里的键（DICT 内层固定 4 空格缩进）。 */
function keysOf(block) {
  const keys = []
  const re = /^ {4}(\w+):/gm
  let match
  while ((match = re.exec(block))) keys.push(match[1])
  return keys
}

const dict = dictSource()
const enKeys = keysOf(dict.slice(dict.indexOf('en: {'), dict.indexOf('zh: {')))
const zhKeys = keysOf(dict.slice(dict.indexOf('zh: {')))

test('en / zh 两条语言链的键完全一致', () => {
  assert.ok(enKeys.length > 50, '键数量异常，DICT 可能被改名或换了缩进')
  assert.deepEqual(
    enKeys.filter((key) => !zhKeys.includes(key)),
    [],
    '这些键只有英文，缺中文',
  )
  assert.deepEqual(
    zhKeys.filter((key) => !enKeys.includes(key)),
    [],
    '这些键只有中文，缺英文',
  )
})

test('源码里 t() 引用的每个键都在 DICT 中', () => {
  const used = new Set()
  const re = /\bt\(\s*'(\w+)'/g
  let match
  while ((match = re.exec(usageSource))) used.add(match[1])
  assert.ok(used.size > 50, '没扫描到 t() 调用，正则可能需要跟着写法调整')
  const missing = [...used].filter((key) => !enKeys.includes(key))
  assert.deepEqual(missing, [], '源码引用了 DICT 里不存在的键（运行时会原样显示键名）')
})

test('DICT 里没有从未使用的死键', () => {
  const used = new Set()
  const re = /\bt\(\s*'(\w+)'/g
  let match
  while ((match = re.exec(usageSource))) used.add(match[1])
  const dead = enKeys.filter((key) => !used.has(key))
  assert.deepEqual(dead, [], '这些键定义了但没人用，应删除或补上引用')
})
