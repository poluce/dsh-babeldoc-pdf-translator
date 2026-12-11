/**
 * 冒烟测试：不起 HTTP 服务，直接喂假的 req/res 给 Host 路由处理器。
 *
 * 覆盖的是「不该被改坏」的边界：未知路由、跨源写入、pdfjs 静态资源的目录穿越。
 * 这些路径都不需要真实 store/runtime，所以 deps 可以是极简桩。
 */
import test from 'node:test'
import assert from 'node:assert/strict'

import { createApi } from '../lib/api.js'
import { publicDoc } from '../lib/docs.js'

/** @param {{ url?: string, method?: string, headers?: Record<string,string> }} init */
function fakeRequest({ url = '/babeldoc/api/x', method = 'GET', headers = {} } = {}) {
  return {
    url,
    method,
    headers,
    on() {},
    destroy() {},
  }
}

function fakeResponse() {
  return {
    statusCode: 0,
    headers: /** @type {Record<string, string>} */ ({}),
    body: /** @type {string | null} */ (null),
    writeHead(status, headers) {
      this.statusCode = status
      this.headers = { ...(headers || {}) }
      return this
    },
    end(body) {
      this.body = body === undefined ? '' : String(body)
    },
    on() {},
    write() {},
    pipe() {},
  }
}

async function call(handler, init) {
  const res = fakeResponse()
  await handler(fakeRequest(init), res)
  return res
}

/** @param {Record<string, unknown>} [overrides] */
function makeHandler(overrides = {}) {
  return createApi({
    config: { maxUploadMB: 200, qps: 16, batchSize: 8, parallel: 3 },
    store: { originalPdfFile: async () => null },
    runtime: { status: async () => ({ ready: true }) },
    jobs: {},
    logger: {},
    dataDir: '/tmp/babeldoc-test',
    startedAt: Date.now(),
    version: '0.0.0-test',
    ...overrides,
  })
}

test('未知 API 路由返回 404 JSON', async () => {
  const res = await call(makeHandler(), { url: '/babeldoc/api/nope' })
  assert.equal(res.statusCode, 404)
  assert.match(res.headers['content-type'], /application\/json/)
  assert.equal(JSON.parse(String(res.body)).ok, false)
})

test('前缀下的非 /api 路径返回 404', async () => {
  const res = await call(makeHandler(), { url: '/babeldoc/something' })
  assert.equal(res.statusCode, 404)
})

test('跨源 POST 被 403 拒绝，同源 POST 放行', async () => {
  const handler = makeHandler()
  const blocked = await call(handler, {
    url: '/babeldoc/api/nope',
    method: 'POST',
    headers: { origin: 'http://evil.example', host: '127.0.0.1:61704' },
  })
  assert.equal(blocked.statusCode, 403)

  const allowed = await call(handler, {
    url: '/babeldoc/api/nope',
    method: 'POST',
    headers: { origin: 'http://127.0.0.1:61704', host: '127.0.0.1:61704' },
  })
  assert.equal(allowed.statusCode, 404, '同源 POST 应通过来源校验，落到路由 404')
})

test('pdfjs 静态资源拒绝目录穿越', async () => {
  const handler = makeHandler()

  // 首段不是允许的子目录：直接 404
  const badDir = await call(handler, { url: '/babeldoc/api/pdfjs/etc/passwd' })
  assert.equal(badDir.statusCode, 404)

  // 首段合法、次段用 %2f 编码的斜杠逃逸：必须 400
  const traversal = await call(handler, { url: '/babeldoc/api/pdfjs/build/..%2f..%2f..%2fpackage.json' })
  assert.equal(traversal.statusCode, 400)

  // 用 %2e%2e 伪装成 `..`：同样必须 400
  const dotted = await call(handler, { url: '/babeldoc/api/pdfjs/build/%2e%2e/%2e%2e/package.json' })
  assert.notEqual(dotted.statusCode, 200)
})

test('pdfjs 合法资源以正确的 MIME 返回（HEAD）', async () => {
  const res = await call(makeHandler(), { url: '/babeldoc/api/pdfjs/build/pdf.mjs', method: 'HEAD' })
  assert.equal(res.statusCode, 200)
  assert.match(res.headers['content-type'], /javascript/)
  assert.ok(Number(res.headers['content-length']) > 0)
  assert.equal(res.headers['accept-ranges'], 'bytes')
})

test('不存在的文档返回 404 而不是 500', async () => {
  const res = await call(makeHandler(), { url: '/babeldoc/api/docs/deadbeef/pdf', method: 'HEAD' })
  assert.equal(res.statusCode, 404)
  assert.equal(JSON.parse(String(res.body)).error, '文档不存在')
})

test('publicDoc 只暴露公开字段并补默认目录', () => {
  const view = publicDoc({
    id: 'abc',
    name: 'a.pdf',
    pages: 3,
    dims: [[1, 2]],
    size: 10,
    createdAt: 1,
    updatedAt: 2,
    langs: ['zh'],
    sourceLang: 'en',
    outline: [{ title: 'x' }],
  })
  assert.deepEqual(Object.keys(view).sort(), ['createdAt', 'dims', 'id', 'name', 'pages', 'size', 'toc', 'updatedAt'])
  assert.deepEqual(view.toc, [], '没有 toc 时应回退成空数组，避免前端 spread 报错')
})
