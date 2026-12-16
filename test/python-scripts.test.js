/**
 * Python helper 脚本与 Host 调用点的对齐检查。
 *
 * Host 侧是 `runtime.run('<脚本名>.py', argv)` 的硬编码字符串，脚本改名/合并时
 * 这一层没有任何编译期保护，改漏一个就是运行到那一步才 500。
 * 这里静态扫 lib/*.js，断言「引用的脚本都存在」「没有孤儿脚本」。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const PYTHON_DIR = path.join(ROOT, 'python')
const HOST_FILES = readdirSync(path.join(ROOT, 'lib')).filter((name) => name.endsWith('.js') && name !== 'client.js')

/** python/ 下真实的脚本文件（不含共享模块）。 */
function pythonScripts() {
  return new Set(
    readdirSync(PYTHON_DIR)
      .filter((name) => name.endsWith('.py') && !name.startsWith('_'))
      .map((name) => name),
  )
}

/** lib/*.js 里所有 runtime.run('x.py') 引用。 */
function referencedScripts() {
  const refs = new Map()
  for (const file of HOST_FILES) {
    const source = readFileSync(path.join(ROOT, 'lib', file), 'utf8')
    const pattern = /\.run\(\s*'([\w.-]+\.py)'/g
    let match
    while ((match = pattern.exec(source))) {
      const name = match[1]
      if (!refs.has(name)) refs.set(name, new Set())
      refs.get(name).add(file)
    }
  }
  return refs
}

test('lib/ 里引用的每个 Python 脚本都真实存在', () => {
  const scripts = pythonScripts()
  assert.ok(scripts.size >= 5, 'python/ 下的脚本数量异常，检查是否被误删')
  const missing = [...referencedScripts().keys()].filter((name) => !scripts.has(name))
  assert.deepEqual(missing, [], '这些脚本被 Host 调用但 python/ 下不存在（改名/合并后漏改调用点）')
})

test('每个 Python 入口脚本都被 Host 用到，没有孤儿文件', () => {
  const referenced = referencedScripts()
  const orphans = [...pythonScripts()].filter((name) => !referenced.has(name))
  assert.deepEqual(orphans, [], '这些脚本没有任何调用点，合并或删除时容易漏掉')
})

test('共享模块 _common.py 存在（合并后的脚本都依赖它）', () => {
  const scripts = readdirSync(PYTHON_DIR)
  assert.ok(scripts.includes('_common.py'), 'python/_common.py 丢失会让所有合并后的脚本 import 失败')
})

test('合并后的脚本按预期分布', () => {
  const scripts = pythonScripts()
  // 2026-12 的合并结果：9 个入口收敛成 5 个
  for (const name of ['pdf_query.py', 'page_cache.py', 'patch_page.py', 'fix_toc.py', 'babeldoc_run.py']) {
    assert.ok(scripts.has(name), '缺少入口脚本 ' + name)
  }
  for (const gone of [
    'inspect_pdf.py',
    'outline.py',
    'toc_pages.py',
    'extract_text.py',
    'split_pages.py',
    'merge_pages.py',
  ]) {
    assert.ok(!scripts.has(gone), gone + ' 已被合并进 pdf_query.py / page_cache.py，不应再出现')
  }
})
