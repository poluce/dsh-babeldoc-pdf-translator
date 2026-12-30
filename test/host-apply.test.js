/**
 * Host 插件的「能加载、能注册路由与工具」冒烟测试。
 *
 * 不启动真实 DSH：给 apply 一个假的 ctx，确认模块能 import、几个核心类能构造、
 * 并且确实在 webServer 上注册了 /babeldoc 前缀路由、在 tools 上注册了 PDF 阅读工具。
 * 数据目录用临时目录，跑完删掉。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { apply, name } from '../lib/index.js'

test('Host 模块导出插件名', () => {
  assert.equal(name, 'babeldoc-pdf')
})

test('apply 注册 /babeldoc 路由和 PDF 对话工具，并可被清理', async () => {
  const dataDir = await mkdtemp(path.join(tmpdir(), 'babeldoc-apply-'))
  const registered = []
  const registeredTools = []
  const disposers = []

  const webServer = {
    register(definition) {
      registered.push(definition)
      return () => {}
    },
  }
  const tools = {
    register(definition) {
      registeredTools.push(definition)
      return () => {}
    },
  }

  const ctx = {
    logger: { info() {}, warn() {}, error() {} },
    get: (name) => (name === 'webServer' ? webServer : undefined),
    effect(factory) {
      const dispose = factory()
      if (typeof dispose === 'function') disposers.push(dispose)
      return () => {}
    },
    inject(names, callback) {
      if (names.includes('webServer')) {
        callback({ ...ctx, webServer })
        return
      }
      if (names.includes('tools')) {
        callback({ ...ctx, tools })
        return
      }
      assert.fail('apply 请求了未预期的服务：' + names.join(', '))
    },
  }

  try {
    apply(ctx, { dataDir })

    const route = registered.find((item) => item.path === '/babeldoc')
    assert.ok(route, 'apply 之后必须注册 /babeldoc 路由')
    assert.equal(route.kind, 'prefix')
    assert.equal(typeof route.handler, 'function')

    assert.equal(
      registered.find((item) => item.path === '/babeldoc/api/llm'),
      undefined,
      '模型桥不应注册在 DSH 的浏览器 webServer 上',
    )

    assert.deepEqual(
      registeredTools.map((tool) => tool.name).sort(),
      ['pdf_list', 'pdf_outline', 'pdf_read', 'pdf_search'],
      'apply 之后必须向 DSH 对话注册四个 PDF 阅读工具',
    )
    for (const tool of registeredTools) {
      assert.equal(typeof tool.description, 'string')
      assert.equal(typeof tool.execute, 'function')
      assert.equal(typeof tool.output?.render, 'function')
      assert.equal(tool.parameters?.type, 'object')
    }
  } finally {
    for (const dispose of disposers) {
      try {
        await dispose()
      } catch {
        // 清理里的失败不该影响断言结果
      }
    }
    // store.init() 是 fire-and-forget，稍等一拍再删，避免目录被重新创建
    await new Promise((resolve) => setTimeout(resolve, 50))
    await rm(dataDir, { recursive: true, force: true })
    await rm(dataDir, { recursive: true, force: true })
  }
})
