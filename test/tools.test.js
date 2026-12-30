import test from 'node:test'
import assert from 'node:assert/strict'

import { PDF_TOOL_NAMES, registerPdfTools } from '../lib/tools.js'
import { createFakeStore } from './fake-store.js'

function failure(expectedStatus, expectedCode) {
  return (error) => {
    const actual = /** @type {any} */ (error)
    return actual?.status === expectedStatus && actual?.code === expectedCode
  }
}

function makeStore() {
  return createFakeStore({
    docs: [{ id: 'paper1', name: 'Paper.pdf', pages: 5, size: 1000, updatedAt: 1700000000000 }],
    original: { paper1: { 1: 'Alpha beta', 2: 'Beta PDF text', 3: 'third page' } },
    translations: { paper1: { zh: { 1: '第一页译文', 2: '第二页译文' } } },
    outlines: { paper1: [{ level: 1, title: '第一章', page: 1 }] },
  })
}

function makeTools() {
  const definitions = new Map()
  const disposed = []
  return {
    definitions,
    disposed,
    register(definition) {
      definitions.set(definition.name, definition)
      return () => disposed.push(definition.name)
    },
  }
}

function runTool(tools, name, args) {
  const definition = tools.definitions.get(name)
  assert.ok(definition, '工具未注册：' + name)
  return definition.execute(args, { signal: new AbortController().signal })
}

test('registerPdfTools 注册四个工具，清理时逐个反注册', () => {
  const tools = makeTools()
  const dispose = registerPdfTools(tools, { store: makeStore() })
  assert.deepEqual([...tools.definitions.keys()].sort(), [...PDF_TOOL_NAMES].sort())
  dispose()
  assert.equal(tools.disposed.length, 4)
})

test('pdf_list 渲染文档清单，pdf_outline 渲染目录', async () => {
  const tools = makeTools()
  registerPdfTools(tools, { store: makeStore() })

  const listDef = tools.definitions.get('pdf_list')
  const list = await listDef.execute({}, {})
  assert.equal(list.docs[0].id, 'paper1')
  const listText = listDef.output.render({}, list)[0].text
  assert.match(listText, /Paper\.pdf/)
  assert.match(listText, /已译：zh/)

  const outlineDef = tools.definitions.get('pdf_outline')
  const outline = await runTool(tools, 'pdf_outline', { doc: 'Paper.pdf' })
  const outlineText = outlineDef.output.render({}, outline)[0].text
  assert.match(outlineText, /第一章 — 第 1 页/)
})

test('pdf_read 返回原文与译文页面文本', async () => {
  const tools = makeTools()
  registerPdfTools(tools, { store: makeStore() })
  const readDef = tools.definitions.get('pdf_read')

  const original = await runTool(tools, 'pdf_read', { doc: 'paper1', pages: '1-2' })
  assert.deepEqual(
    original.pages.map((page) => page.page),
    [1, 2],
  )
  const originalText = readDef.output.render({}, original)[0].text
  assert.match(originalText, /原文/)
  assert.match(originalText, /Beta PDF text/)

  const translated = await runTool(tools, 'pdf_read', {
    doc: 'paper1',
    pages: '1-3',
    source: 'translated',
    lang: 'zh',
  })
  assert.deepEqual(translated.missingPages, [3])
  const translatedText = readDef.output.render({}, translated)[0].text
  assert.match(translatedText, /译文 zh/)
  assert.match(translatedText, /第一页译文/)
  assert.match(translatedText, /缺少 zh 译文的页：3/)
})

test('pdf_search 返回匹配片段，无译文时给出明确提示', async () => {
  const tools = makeTools()
  registerPdfTools(tools, { store: makeStore() })
  const searchDef = tools.definitions.get('pdf_search')

  const found = await runTool(tools, 'pdf_search', { doc: 'paper1', query: 'pdf' })
  assert.equal(found.matches[0].page, 2)
  assert.match(searchDef.output.render({}, found)[0].text, /找到 1 处/)

  const empty = await runTool(tools, 'pdf_search', {
    doc: 'paper1',
    query: '不存在',
    source: 'translated',
    lang: 'zh',
  })
  assert.equal(empty.matches.length, 0)
  assert.match(searchDef.output.render({}, empty)[0].text, /没有找到匹配内容/)
})

test('工具参数校验：空 doc、非数字 maxResults 等返回 400', async () => {
  const tools = makeTools()
  registerPdfTools(tools, { store: makeStore() })
  await assert.rejects(() => runTool(tools, 'pdf_read', { doc: '' }), failure(400, 'BAD_REQUEST'))
  await assert.rejects(() => runTool(tools, 'pdf_read', { doc: 123 }), failure(400, 'BAD_REQUEST'))
  await assert.rejects(
    () => runTool(tools, 'pdf_search', { doc: 'paper1', query: 'x', maxResults: 0 }),
    failure(400, 'BAD_REQUEST'),
  )
  await assert.rejects(() => runTool(tools, 'pdf_search', { doc: 'paper1', query: '   ' }), failure(400, 'BAD_REQUEST'))
})
