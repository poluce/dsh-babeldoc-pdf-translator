/**
 * 翻译编排测试：验证前置校验、模型探测、源语言与页码规划的调用顺序，
 * 以及并发参数会按 16 封顶（与设置窗口上限、Host 上限保持一致）。
 */
import test from 'node:test'
import assert from 'node:assert/strict'

import { startTranslation } from '../lib/translate.js'

/** assert.rejects 的校验器：同时断言 HTTP 状态与业务码。 */
function failure(expectedStatus, expectedCode) {
  return (error) => {
    const actual = /** @type {any} */ (error)
    return actual?.status === expectedStatus && actual?.code === expectedCode
  }
}

function fakeLlm() {
  return {
    async *stream() {
      yield { type: 'text-delta', text: 'ping' }
      yield { type: 'finish', reason: { kind: 'stop' } }
    },
  }
}

function makeDeps(overrides = {}) {
  const calls = { probe: 0 }
  const doc = {
    id: 'doc1',
    pages: 5,
    sourceLang: 'en',
    ...(overrides.doc || {}),
  }
  const job = { id: 'job1', docId: doc.id, status: 'queued', pages: [] }
  let created = null
  const deps = {
    store: {
      getDocument: async (id) => (id === doc.id ? doc : null),
      translatedPages: async () => overrides.existing || [],
      saveMeta: async () => {},
      extractText: async () => ({ 1: 'hello world' }),
    },
    runtime: {
      ensureReady: async () => {
        calls.probe += 1
      },
    },
    config: { qps: 16, batchSize: 8, parallel: 3 },
    getLlm: () => (overrides.noLlm ? undefined : fakeLlm()),
    getOrigin: () => 'http://127.0.0.1:61704',
    jobs: {
      create: (input) => {
        created = input
        return job
      },
      view: () => job,
    },
    ...overrides.deps,
  }
  return { deps, calls, doc, getCreated: () => created }
}

test('不存在文档 -> 404，且不触碰运行时', async () => {
  const { deps, calls } = makeDeps()
  await assert.rejects(
    () => startTranslation(deps, 'nope', { provider: 'p', model: 'm' }),
    failure(404, 'DOC_NOT_FOUND'),
  )
  assert.equal(calls.probe, 0)
})

test('全量翻译会探测模型、规划页码、创建任务，qps 封顶 16', async () => {
  const { deps, getCreated } = makeDeps({ existing: [2] })
  const job = await startTranslation(deps, 'doc1', {
    provider: 'openai',
    model: 'gpt-4o',
    qps: 99,
    batchSize: 4,
    parallel: 2,
  })
  assert.equal(job.id, 'job1')
  const created = getCreated()
  assert.deepEqual(created.pages, [1, 3, 4, 5], '应剔除已缓存的第 2 页')
  assert.equal(created.lang, 'zh')
  assert.equal(created.force, false)
  assert.equal(created.cfg.qps, 16, 'qps 超过上限时按 16 处理')
  assert.equal(created.cfg.batchSize, 4)
  assert.equal(created.cfg.baseUrl, 'http://127.0.0.1:61704/babeldoc/api/llm/openai/gpt-4o/v1')
})

test('force 会忽略已缓存页面并重翻全部', async () => {
  const { deps, getCreated } = makeDeps({ existing: [1, 2, 3, 4, 5] })
  await startTranslation(deps, 'doc1', { provider: 'p', model: 'm', force: true })
  assert.deepEqual(getCreated().pages, [1, 2, 3, 4, 5])
  assert.equal(getCreated().force, true)
})

test('全部页面已缓存 -> 409 NO_PAGES，不创建任务', async () => {
  const { deps, getCreated } = makeDeps({ existing: [1, 2, 3, 4, 5] })
  await assert.rejects(() => startTranslation(deps, 'doc1', { provider: 'p', model: 'm' }), failure(409, 'NO_PAGES'))
  assert.equal(getCreated(), null)
})

test('没有 LLM 服务 -> 503 MODEL_UNAVAILABLE', async () => {
  const { deps } = makeDeps({ noLlm: true })
  await assert.rejects(
    () => startTranslation(deps, 'doc1', { provider: 'p', model: 'm' }),
    failure(503, 'MODEL_UNAVAILABLE'),
  )
})

test('缺少模型选择 -> 400', async () => {
  const { deps } = makeDeps()
  await assert.rejects(() => startTranslation(deps, 'doc1', {}), failure(400, 'BAD_REQUEST'))
})
