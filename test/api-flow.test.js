/**
 * Host API 流程测试：真实 DocStore + 真实路由表，只把 Python 子进程替换成假 runtime。
 * 覆盖上传 → 列表 → 详情 → 原文流 → 未翻译页 404 → 删除 的完整闭环。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { createApi } from '../lib/api.js'
import { DocStore } from '../lib/docs.js'
import { ERROR_CODES } from '../lib/errors.js'
import { call } from './helpers.js'

function fakeRuntime() {
  return {
    async run(script, args) {
      if (script === 'pdf_query.py' && args[0] === 'inspect') {
        return {
          code: 0,
          stdout: JSON.stringify({
            pages: 2,
            dims: [
              { w: 595, h: 842 },
              { w: 595, h: 842 },
            ],
          }),
          stderr: '',
        }
      }
      if (script === 'pdf_query.py' && args[0] === 'outline') {
        return { code: 0, stdout: JSON.stringify({ outline: [{ level: 1, title: 'Chapter 1', page: 1 }] }), stderr: '' }
      }
      throw new Error('unexpected runtime call: ' + script + ' ' + args.join(' '))
    },
  }
}

async function withApi(fn) {
  const dataDir = await mkdtemp(path.join(tmpdir(), 'babeldoc-api-'))
  const runtime = fakeRuntime()
  const store = new DocStore({ dataDir, runtime, logger: {} })
  await store.init()
  const handler = createApi({
    config: { maxUploadMB: 200, qps: 16, batchSize: 8, parallel: 3 },
    store,
    runtime: { ...runtime, status: async () => ({ ready: true }) },
    jobs: { cancelDoc() {} },
    logger: { warn() {}, info() {} },
    dataDir,
    startedAt: Date.now(),
    version: '0.0.0-test',
    getLlm: () => undefined,
  })
  try {
    return await fn(handler, store)
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
}

test('上传 → 列表 → 详情 → 原文 HEAD → 未翻译页 404 → 删除', async () => {
  await withApi(async (handler, store) => {
    const pdf = Buffer.from('%PDF-1.4\nfake api flow body\n')
    const uploaded = await call(handler, {
      url: '/babeldoc/api/docs?lang=zh',
      method: 'POST',
      headers: { 'content-type': 'application/pdf', 'x-file-name': encodeURIComponent('示例.pdf') },
      body: pdf,
    })
    assert.equal(uploaded.statusCode, 200)
    const uploadBody = JSON.parse(String(uploaded.body))
    assert.equal(uploadBody.ok, true)
    assert.equal(uploadBody.doc.name, '示例.pdf')
    assert.equal(uploadBody.doc.pages, 2)
    assert.deepEqual(uploadBody.doc.translated, [])
    const id = uploadBody.doc.id

    const listed = await call(handler, { url: '/babeldoc/api/docs' })
    assert.equal(listed.statusCode, 200)
    assert.equal(JSON.parse(String(listed.body)).docs.length, 1)

    const detail = await call(handler, { url: '/babeldoc/api/docs/' + id + '?lang=zh' })
    assert.equal(detail.statusCode, 200)
    assert.equal(JSON.parse(String(detail.body)).doc.id, id)

    const outline = await call(handler, { url: '/babeldoc/api/docs/' + id + '/outline' })
    assert.equal(outline.statusCode, 200)
    assert.deepEqual(JSON.parse(String(outline.body)).outline, [{ level: 1, title: 'Chapter 1', page: 1 }])

    const head = await call(handler, { url: '/babeldoc/api/docs/' + id + '/pdf', method: 'HEAD' })
    assert.equal(head.statusCode, 200)
    assert.equal(head.headers['content-type'], 'application/pdf')
    assert.equal(head.headers['accept-ranges'], 'bytes')
    assert.equal(Number(head.headers['content-length']), pdf.length)

    const page = await call(handler, { url: '/babeldoc/api/docs/' + id + '/page/1/pdf?lang=zh' })
    assert.equal(page.statusCode, 404)
    assert.equal(JSON.parse(String(page.body)).code, ERROR_CODES.PAGE_NOT_TRANSLATED)

    const removed = await call(handler, { url: '/babeldoc/api/docs/' + id, method: 'DELETE' })
    assert.equal(removed.statusCode, 200)
    const after = await call(handler, { url: '/babeldoc/api/docs/' + id + '?lang=zh' })
    assert.equal(after.statusCode, 404)
    assert.equal(JSON.parse(String(after.body)).code, ERROR_CODES.DOC_NOT_FOUND)
    assert.equal((await store.listDocuments()).length, 0)
  })
})

test('上传非 PDF 文件返回 400，不进入存储', async () => {
  await withApi(async (handler, store) => {
    const res = await call(handler, {
      url: '/babeldoc/api/docs',
      method: 'POST',
      headers: { 'content-type': 'application/pdf' },
      body: 'not a pdf',
    })
    assert.equal(res.statusCode, 400)
    assert.equal(JSON.parse(String(res.body)).code, ERROR_CODES.INVALID_PDF)
    assert.equal((await store.listDocuments()).length, 0)
  })
})
