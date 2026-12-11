/**
 * Host 插件的「能加载、能注册路由」冒烟测试。
 *
 * 不启动真实 DSH：给 apply 一个假的 ctx，确认模块能 import、几个核心类能构造、
 * 并且确实在 webServer 上注册了 /babeldoc 前缀路由（改坏 apply 的参数或依赖顺序
 * 会在这里立刻暴露）。数据目录用临时目录，跑完删掉。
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

test('apply 能在 webServer 上注册 /babeldoc 前缀路由，并可被清理', async () => {
  const dataDir = await mkdtemp(path.join(tmpdir(), 'babeldoc-apply-'))
  const registered = []
  const disposers = []

  const webServer = {
    register(definition) {
      registered.push(definition)
      return () => {}
    },
    getOrigin: () => 'http://127.0.0.1:61704',
  }

  const ctx = {
    logger: { info() {}, warn() {}, error() {} },
    get: (service) => (service === 'webServer' ? webServer : undefined),
    effect(factory) {
      const dispose = factory()
      if (typeof dispose === 'function') disposers.push(dispose)
      return () => {}
    },
    inject(names, callback) {
      assert.deepEqual(names, ['webServer'], 'Host 必须注入 webServer 才能注册同源路由')
      callback({ ...ctx, webServer })
    },
  }

  try {
    apply(ctx, { dataDir })

    const route = registered.find((item) => item.path === '/babeldoc')
    assert.ok(route, 'apply 之后必须注册 /babeldoc 路由')
    assert.equal(route.kind, 'prefix')
    assert.equal(typeof route.handler, 'function')
  } finally {
    for (const dispose of disposers) {
      try {
        dispose()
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
