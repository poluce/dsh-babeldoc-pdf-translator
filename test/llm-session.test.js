/**
 * 模型会话标识与内部模型桥：
 * - 会话身份由 Host 按「文档 + 目标语言」生成，所有翻译调用共用；
 * - BabelDOC 子进程通过插件自己的 127.0.0.1 内部桥访问模型，不经过 DSH webServer。
 */
import test from 'node:test'
import assert from 'node:assert/strict'

import { ModelBridgeServer } from '../lib/bridge-server.js'
import { documentSessionId, resolveLlmSessionId, runGeneration } from '../lib/llm.js'

function fakeLlm(streams) {
  return {
    async *stream(options) {
      streams.push(options)
      yield { type: 'text-delta', text: 'ok' }
      yield { type: 'finish', reason: { kind: 'stop' } }
    },
  }
}

test('resolveLlmSessionId 拒绝空值和换行，其余原样返回', () => {
  assert.equal(resolveLlmSessionId('abc-123', 'fallback'), 'abc-123')
  assert.equal(resolveLlmSessionId('  abc  ', 'fallback'), 'abc')
  assert.equal(resolveLlmSessionId('', 'fallback'), 'fallback')
  assert.equal(resolveLlmSessionId(null, 'fallback'), 'fallback')
  assert.equal(resolveLlmSessionId('a\r\nb', 'fallback'), 'fallback')
  assert.equal(resolveLlmSessionId('x'.repeat(201), 'fallback'), 'fallback')
})

test('documentSessionId 按文档和目标语言生成稳定、可安全放进 URL/请求头的值', () => {
  assert.equal(documentSessionId('doc1', 'zh'), 'babeldoc-doc1-zh')
  assert.equal(documentSessionId('doc1', 'zh'), documentSessionId('doc1', 'zh'))
  assert.notEqual(documentSessionId('doc1', 'zh'), documentSessionId('doc2', 'zh'))
  assert.notEqual(documentSessionId('doc1', 'zh'), documentSessionId('doc1', 'en'))
  assert.equal(documentSessionId('a b/c', 'zh'), 'babeldoc-a_b_c-zh')
  assert.ok(!/[\r\n/]/.test(documentSessionId('doc1', 'zh')))
})

test('模型调用缺少 sessionId 时直接报错，不再随机兜底', async () => {
  const llm = {
    stream() {
      throw new Error('不应该调用模型')
    },
  }
  await assert.rejects(() => runGeneration(llm, { provider: 'p', model: 'm', messages: [] }), /sessionId/)
})

test('内部模型桥只监听 127.0.0.1，按 Bearer key 鉴权并传递路径里的会话 id', async () => {
  const streams = []
  const bridge = new ModelBridgeServer({ getLlm: () => fakeLlm(streams), logger: console, dataDir: 'unused' })
  const origin = await bridge.start()
  try {
    assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/)
    assert.ok(!origin.includes('0.0.0.0'))
    const url = origin + '/llm/babeldoc-doc1-zh/commandcode/m/v1/chat/completions'
    const body = JSON.stringify({ model: 'm', messages: [{ role: 'user', content: 'hello' }] })

    let res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body })
    assert.equal(res.status, 401, '没有 key 不能访问内部桥')

    res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer wrong' },
      body,
    })
    assert.equal(res.status, 401, 'key 不对不能访问内部桥')

    res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + bridge.key },
      body,
    })
    assert.equal(res.status, 200)
    assert.equal(streams.length, 1)
    assert.equal(streams[0].sessionId, 'babeldoc-doc1-zh')

    res = await fetch(origin + '/llm/babeldoc-doc1-zh/commandcode/m/v1/chat/completions', { method: 'GET' })
    assert.equal(res.status, 404)
  } finally {
    await bridge.stop()
  }
})
