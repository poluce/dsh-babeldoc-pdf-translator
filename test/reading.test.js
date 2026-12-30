import test from 'node:test'
import assert from 'node:assert/strict'

import {
  MAX_READ_PAGES,
  READ_PAGE_CHARS,
  findDocument,
  listReadingDocuments,
  parsePageSelection,
  readOutline,
  readPdfPages,
  searchPdf,
} from '../lib/reading.js'
import { createFakeStore } from './fake-store.js'

function failure(expectedStatus, expectedCode) {
  return (error) => {
    const actual = /** @type {any} */ (error)
    return actual?.status === expectedStatus && actual?.code === expectedCode
  }
}

function makeStore(overrides = {}) {
  return createFakeStore({
    docs: overrides.docs || [
      { id: 'paper1', name: 'Paper.pdf', pages: 5, size: 1000, updatedAt: 1700000000000 },
      { id: 'manual2', name: 'manual.pdf', pages: 2, size: 100, updatedAt: 1600000000000 },
    ],
    original: overrides.original || {
      paper1: {
        1: 'Alpha beta',
        2: 'Beta PDF text',
        3: 'third page',
        4: 'fourth page',
        5: 'fifth page',
      },
      manual2: { 1: 'manual one', 2: 'manual two' },
    },
    translations: overrides.translations || {
      paper1: {
        zh: { 1: '第一页译文', 2: '第二页译文', 3: '搜索关键词：PDF', 5: '第五页译文' },
      },
    },
    outlines: overrides.outlines || {
      paper1: [
        { level: 1, title: '第一章', page: 1 },
        { level: 2, title: '1.1 小节', page: 2 },
      ],
    },
  })
}

test('findDocument 支持 id、文件名、大小写和省略 .pdf 后缀', async () => {
  const store = makeStore()
  assert.equal((await findDocument(store, 'paper1')).name, 'Paper.pdf')
  assert.equal((await findDocument(store, 'Paper.pdf')).id, 'paper1')
  assert.equal((await findDocument(store, 'paper')).id, 'paper1')
  assert.equal((await findDocument(store, 'MANUAL.PDF')).id, 'manual2')
})

test('findDocument 找不到时给出可用文档，重复文件名时要求改用 id', async () => {
  const store = makeStore()
  await assert.rejects(() => findDocument(store, 'missing.pdf'), failure(404, 'DOC_NOT_FOUND'))

  const duplicated = makeStore({
    docs: [
      { id: 'dup1', name: 'same.pdf', pages: 1 },
      { id: 'dup2', name: 'same.pdf', pages: 1 },
    ],
    original: {},
    translations: {},
  })
  await assert.rejects(() => findDocument(duplicated, 'same.pdf'), failure(409, 'BAD_REQUEST'))
})

test('parsePageSelection 支持默认、范围、列表、all，并拒绝越界与非数字', () => {
  assert.deepEqual(parsePageSelection(undefined, 5), [1, 2, 3])
  assert.deepEqual(parsePageSelection('2-4,1', 5), [1, 2, 3, 4])
  assert.deepEqual(parsePageSelection('5,3-4', 5), [3, 4, 5])
  assert.deepEqual(parsePageSelection('all', 3), [1, 2, 3])
  assert.deepEqual(parsePageSelection('1', 1), [1])
  assert.throws(() => parsePageSelection('0-2', 5), failure(400, 'INVALID_PAGE'))
  assert.throws(() => parsePageSelection('4-9', 5), failure(400, 'INVALID_PAGE'))
  assert.throws(() => parsePageSelection('abc', 5), failure(400, 'INVALID_PAGE'))
})

test('listReadingDocuments 返回页数、更新时间和已缓存译文语言', async () => {
  const store = makeStore()
  const result = await listReadingDocuments(store)
  assert.equal(result.docs.length, 2)
  assert.deepEqual(result.docs[0], {
    id: 'paper1',
    name: 'Paper.pdf',
    pages: 5,
    size: 1000,
    updatedAt: new Date(1700000000000).toISOString(),
    translated: ['zh'],
  })
  assert.deepEqual(result.docs[1].translated, [])
})

test('readOutline 返回书签并按上限截断', async () => {
  const store = makeStore()
  const full = await readOutline(store, 'Paper.pdf')
  assert.equal(full.doc.id, 'paper1')
  assert.equal(full.outline.length, 2)
  assert.equal(full.truncated, false)

  const limited = await readOutline(store, 'paper1', 1)
  assert.equal(limited.outline.length, 1)
  assert.equal(limited.truncated, true)
})

test('readPdfPages 默认读前 3 页原文', async () => {
  const store = makeStore()
  const result = await readPdfPages(store, { doc: 'Paper.pdf' })
  assert.equal(result.source, 'original')
  assert.equal(result.lang, '')
  assert.deepEqual(
    result.pages.map((page) => page.page),
    [1, 2, 3],
  )
  assert.equal(result.pages[1].text, 'Beta PDF text')
  assert.deepEqual(result.missingPages, [])
  assert.equal(result.truncated, false)
})

test('readPdfPages 读译文时报告缺失页，不把原文冒充译文', async () => {
  const store = makeStore()
  const result = await readPdfPages(store, {
    doc: 'paper1',
    pages: '1-5',
    source: 'translated',
    lang: 'zh',
  })
  assert.equal(result.source, 'translated')
  assert.equal(result.lang, 'zh')
  assert.deepEqual(
    result.pages.map((page) => page.page),
    [1, 2, 3, 5],
  )
  assert.deepEqual(result.missingPages, [4])
  assert.equal(result.pages[2].text, '搜索关键词：PDF')
})

test('readPdfPages 超过单页上限会截断并标记', async () => {
  const long = 'x'.repeat(READ_PAGE_CHARS + 500)
  const store = makeStore({
    docs: [{ id: 'long1', name: 'long.pdf', pages: 1 }],
    original: { long1: { 1: long } },
    translations: {},
  })
  const result = await readPdfPages(store, { doc: 'long1', pages: '1' })
  assert.equal(result.pages[0].text.length, READ_PAGE_CHARS)
  assert.equal(result.pages[0].truncated, true)
  assert.equal(result.truncated, true)
})

test('readPdfPages 一次最多读 MAX_READ_PAGES 页并标记截断', async () => {
  const pages = Array.from({ length: MAX_READ_PAGES + 3 }, (_, index) => index + 1)
  const docs = [{ id: 'big1', name: 'big.pdf', pages: pages.length }]
  const original = { big1: Object.fromEntries(pages.map((page) => [page, 'text ' + page])) }
  const store = makeStore({ docs, original, translations: {} })
  const result = await readPdfPages(store, { doc: 'big1', pages: 'all' })
  assert.equal(result.pages.length, MAX_READ_PAGES)
  assert.equal(result.truncated, true)
  assert.equal(result.pages[0].page, 1)
  assert.equal(result.pages[MAX_READ_PAGES - 1].page, MAX_READ_PAGES)
})

test('searchPdf 原文搜索大小写不敏感并返回片段', async () => {
  const store = makeStore()
  const result = await searchPdf(store, { doc: 'paper1', query: 'pdf' })
  assert.equal(result.matches.length, 1)
  assert.equal(result.matches[0].page, 2)
  assert.match(result.matches[0].snippet, /PDF/)
  assert.equal(result.searchedPages, 5)
  assert.equal(result.source, 'original')
})

test('searchPdf 可搜译文；没有译文时返回 noTranslation', async () => {
  const store = makeStore()
  const translated = await searchPdf(store, {
    doc: 'paper1',
    query: '关键词',
    source: 'translated',
    lang: 'zh',
  })
  assert.equal(translated.matches.length, 1)
  assert.equal(translated.matches[0].page, 3)
  assert.equal(translated.lang, 'zh')

  const missing = await searchPdf(store, {
    doc: 'manual2',
    query: 'anything',
    source: 'translated',
    lang: 'zh',
  })
  assert.equal(missing.noTranslation, true)
  assert.deepEqual(missing.matches, [])
})

test('searchPdf 遵守 maxResults 并在达到上限时标记截断', async () => {
  const store = makeStore({
    docs: [{ id: 'multi', name: 'multi.pdf', pages: 1 }],
    original: { multi: { 1: 'foo foo foo foo' } },
    translations: {},
  })
  const result = await searchPdf(store, { doc: 'multi', query: 'foo', maxResults: 2 })
  assert.equal(result.matches.length, 2)
  assert.equal(result.truncated, true)
})
