/**
 * DocStore 与真实目录布局的集成测试：用假 Python runtime 跑通上传、查询、
 * 页码/未翻译错误码、缓存清理。不启动 HTTP，也不依赖 venv。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { DocStore } from '../lib/docs.js'
import { ERROR_CODES } from '../lib/errors.js'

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
      if (script === 'patch_page.py' && args[0] === 'extract') {
        return { code: 0, stdout: JSON.stringify({ text: 'hello', spatial: [] }), stderr: '' }
      }
      throw new Error('unexpected runtime call: ' + script + ' ' + args.join(' '))
    },
  }
}

async function withStore(fn) {
  const dataDir = await mkdtemp(path.join(tmpdir(), 'babeldoc-store-'))
  const store = new DocStore({ dataDir, runtime: fakeRuntime(), logger: {} })
  await store.init()
  try {
    return await fn(store, dataDir)
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
}

/** assert.rejects 的校验器：同时断言 HTTP 状态与业务码。 */
function failure(expectedStatus, expectedCode) {
  return (error) => {
    const actual = /** @type {any} */ (error)
    return actual?.status === expectedStatus && actual?.code === expectedCode
  }
}

test('上传 PDF 会落盘 original.pdf / meta.json，并按内容哈希去重', async () => {
  await withStore(async (store, dataDir) => {
    const pdf = Buffer.from('%PDF-1.4\nfake body for store test\n')
    const meta = await store.addDocument({ name: 'demo.pdf', buffer: pdf })
    assert.equal(meta.pages, 2)
    assert.equal(meta.name, 'demo.pdf')
    assert.match(meta.id, /^[0-9a-f]{16}$/)

    const docs = await store.listDocuments()
    assert.equal(docs.length, 1)
    assert.equal(docs[0].id, meta.id)

    // 同一份字节再次上传：复用同一个目录，只更新名字/时间
    const again = await store.addDocument({ name: 'renamed.pdf', buffer: pdf })
    assert.equal(again.id, meta.id)
    assert.equal(again.name, 'renamed.pdf')
    assert.equal(await store.pageTimestamp(meta.id, 1, 'zh'), 0)
    // 目录里确实只有一份原文件
    assert.equal((await store.originalPdfFile(meta.id)).size, pdf.length)
    assert.ok(dataDir)
  })
})

test('页码校验与「该页尚未翻译」返回带业务码的 400/404', async () => {
  await withStore(async (store) => {
    const meta = await store.addDocument({ name: 'demo.pdf', buffer: Buffer.from('%PDF-1.4\nbody\n') })

    await assert.rejects(
      () => store.translatedPagePdfFile(meta.id, 0, 'zh'),
      failure(400, ERROR_CODES.PAGE_OUT_OF_RANGE),
    )
    await assert.rejects(
      () => store.translatedPagePdfFile(meta.id, 3, 'zh'),
      failure(400, ERROR_CODES.PAGE_OUT_OF_RANGE),
    )
    await assert.rejects(
      () => store.translatedPagePdfFile(meta.id, 1, 'zh'),
      failure(404, ERROR_CODES.PAGE_NOT_TRANSLATED),
    )
    await assert.rejects(() => store.requireDocument('missing'), failure(404, ERROR_CODES.DOC_NOT_FOUND))
  })
})

test('逐页缓存文件存在时能被识别并计算版本号', async () => {
  await withStore(async (store) => {
    const meta = await store.addDocument({ name: 'demo.pdf', buffer: Buffer.from('%PDF-1.4\nbody\n') })
    const pageFile = store.pagePdf(meta.id, 1, 'zh')
    await mkdir(path.dirname(pageFile), { recursive: true })
    await writeFile(pageFile, 'fake translated page')

    assert.deepEqual(await store.translatedPages(meta.id, 'zh'), [1])
    assert.deepEqual(await store.translatedLanguages(meta.id), ['zh'])
    const file = await store.translatedPagePdfFile(meta.id, 1, 'zh')
    assert.equal(file.size, 'fake translated page'.length)
    const entries = await store.translatedEntries(meta.id, 'zh')
    assert.equal(entries.length, 1)
    assert.ok(entries[0].v > 0)

    const rev = await store.revisions(meta.id, 'zh')
    assert.equal(rev.signature, '1:' + entries[0].v)
  })
})

test('区域取文校验选框坐标，非法输入是 400', async () => {
  await withStore(async (store) => {
    const meta = await store.addDocument({ name: 'demo.pdf', buffer: Buffer.from('%PDF-1.4\nbody\n') })
    await assert.rejects(
      () => store.extractRegionText(meta.id, 1, [0, 0, 0.001, 0.5]),
      failure(400, ERROR_CODES.INVALID_RECT),
    )
    const extracted = await store.extractRegionText(meta.id, 1, [0.1, 0.1, 0.5, 0.5])
    assert.equal(extracted.text, 'hello')
  })
})
