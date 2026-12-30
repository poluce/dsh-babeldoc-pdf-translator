/**
 * 客户端构建校验：src/client 模块 → lib/client.js 必须保持同步，
 * 且生成物仍是 DSH 能直接注入的单入口普通脚本。
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import vm from 'node:vm'

import { buildClient, buildClientSource, listSourceFiles } from '../scripts/build-client.mjs'

const OUTPUT = fileURLToPath(new URL('../lib/client.js', import.meta.url))

test('lib/client.js 与 src/client 模块保持一致（改完源码记得 npm run build:client）', () => {
  const current = readFileSync(OUTPUT, 'utf8')
  assert.equal(current, buildClientSource(), 'lib/client.js 已过期，请运行 npm run build:client')
})

test('src/client 下每个模块都被入口引用，没有孤儿模块', () => {
  const files = listSourceFiles()
  const { inputs } = buildClient()
  assert.deepEqual([...inputs].sort(), [...files].sort(), '有模块没有被入口引用，或有模块未被收集')
  assert.ok(inputs.includes('apply.js'), '入口 apply.js 没有被收集')
})

test('生成物是单入口普通脚本：没有 import/export，由 __ModuleLoader__ 注册', () => {
  const source = buildClientSource()
  assert.match(source, /^\/\/ 由 scripts\/build-client\.mjs 用 esbuild 从 src\/client\/ 打包生成/)
  assert.match(
    source,
    /window\.__ModuleLoader__\.load\(\{\n {2}id: 'dsh-babeldoc-pdf-translator',\n {2}factory\(require\) \{/,
  )
  assert.doesNotMatch(source, /^\s*(?:import|export)\s/m, '生成物不能出现 import/export')
})

test('每个源码模块都非空', () => {
  for (const name of listSourceFiles()) {
    const body = readFileSync(new URL('../src/client/' + name, import.meta.url), 'utf8')
    assert.ok(body.trim().length > 0, name + ' 为空')
  }
})

test('生成物在浏览器式环境里注册 factory，并返回插件导出', () => {
  const source = readFileSync(OUTPUT, 'utf8')
  let registered = null
  const sandbox = {
    window: {
      __ModuleLoader__: {
        load(mod) {
          registered = mod
        },
      },
    },
  }
  vm.runInNewContext(source, sandbox, { filename: 'lib/client.js' })
  assert.ok(registered, '没有调用 __ModuleLoader__.load')
  assert.equal(registered.id, 'dsh-babeldoc-pdf-translator')
  assert.equal(typeof registered.factory, 'function')
  const ReactStub = {
    createElement: () => null,
    memo: (component) => component,
    useState: () => [],
    useEffect: () => {},
    useRef: () => ({ current: null }),
    useCallback: (fn) => fn,
    useMemo: (fn) => fn(),
  }
  const plugin = registered.factory((name) => {
    assert.equal(name, 'react')
    return ReactStub
  })
  assert.ok(plugin && typeof plugin.apply === 'function', 'factory 没有返回带 apply 的插件对象')
  assert.ok(Array.isArray(plugin.inject) && plugin.inject.includes('slots'))
})
