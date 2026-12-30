/**
 * 模型会话标识与内部模型桥：
 * - 会话身份由 Host 按「文档 + 目标语言」生成，所有翻译调用共用；
 * - BabelDOC 子进程通过插件自己的 127.0.0.1 内部桥访问模型，不经过 DSH webServer；
 * - CommandCode 渠道的 CommandCode-Session-Id 由 request-headers waterfall 补齐。
 */
import test from 'node:test'
import assert from 'node:assert/strict'

import { ModelBridgeServer } from '../lib/bridge-server.js'
import { documentSessionId, registerCommandCodeSessionHeader, resolveLlmSessionId, runGeneration } from '../lib/llm.js'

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

test('CommandCode 请求头：按会话补 CommandCode-Session-Id，其他渠道不动，已有的不覆盖', () => {
  let handler = null
  const ctx = {
    on(name, fn) {
      assert.equal(name, 'llm-pi-ai/request-headers')
      handler = fn
    },
  }
  registerCommandCodeSessionHeader(ctx, console)
  assert.equal(typeof handler, 'function')
  const run = (request, headers) => handler(request, headers, () => headers)

  let headers = new Headers()
  run({ provider: 'commandcode', baseURL: 'https://api.commandcode.ai/provider/v1', sessionId: 'sess-1' }, headers)
  assert.equal(headers.get('CommandCode-Session-Id'), 'sess-1')

  headers = new Headers()
  run({ provider: 'openai', baseURL: 'https://api.openai.com/v1', sessionId: 'sess-2' }, headers)
  assert.equal(headers.get('CommandCode-Session-Id'), null)

  headers = new Headers({ 'CommandCode-Session-Id': 'given' })
  run({ provider: 'commandcode', sessionId: 'sess-3' }, headers)
  assert.equal(headers.get('CommandCode-Session-Id'), 'given')
})
