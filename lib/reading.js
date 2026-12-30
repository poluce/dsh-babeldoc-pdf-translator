/**
 * PDF 阅读与检索服务。
 *
 * 面向 DSH 对话里的阅读工具：按 id / 文件名定位文档、按页读取原文或译文、
 * 跨页搜索。所有文本读取最终都走 `pdf_query.py`，与阅读器共用同一份逐页缓存。
 * 这里不拼 HTTP，也不关心工具协议；tools.js 只做参数校验与结果渲染。
 */

import { ERROR_CODES, httpError } from './errors.js'

/** 单页返回上限；超过后由 reading 层截断并标记，避免把整本书塞进模型上下文。 */
export const READ_PAGE_CHARS = 6000
/** 一次读取的总字符上限。 */
export const READ_TOTAL_CHARS = 18000
/** 一次最多读取的页数；页数更多的请求需要分批。 */
export const MAX_READ_PAGES = 20
/** 搜索时单页读取上限；超出会在结果里标记 truncated。 */
export const SEARCH_PAGE_CHARS = 20000
export const MAX_SEARCH_RESULTS = 20

const LANG_RE = /^[A-Za-z][A-Za-z0-9_-]{1,15}$/

/** @param {any} value */
function normalizeLang(value) {
  const lang = String(value || 'zh').trim()
  if (!LANG_RE.test(lang)) throw httpError(400, '无效的语言代码：' + lang, ERROR_CODES.BAD_REQUEST)
  return lang
}

/** @param {any} value */
function normalizeSource(value) {
  const source = value == null || value === '' ? 'original' : String(value)
  if (source !== 'original' && source !== 'translated') {
    throw httpError(400, "source 只能是 'original' 或 'translated'", ERROR_CODES.BAD_REQUEST)
  }
  return source
}

/**
 * 按文档 id 或文件名找文档；文件名不区分大小写，可省略 .pdf 后缀。
 * 找不到或匹配到多份时给出可操作的错误信息。
 *
 * @param {any} store
 * @param {any} ref
 */
export async function findDocument(store, ref) {
  const value = String(ref == null ? '' : ref).trim()
  if (!value) throw httpError(400, '请提供文档 id 或文件名', ERROR_CODES.BAD_REQUEST)
  const direct = await store.getDocument(value)
  if (direct) return direct

  const docs = await store.listDocuments()
  const wanted = value.toLowerCase()
  const wantedNoExt = wanted.replace(/\.pdf$/, '')
  const matches = docs.filter((doc) => {
    const name = String(doc.name || '').toLowerCase()
    return name === wanted || name === wantedNoExt || name.replace(/\.pdf$/, '') === wantedNoExt
  })
  if (matches.length === 1) return await store.getDocument(matches[0].id)
  if (matches.length > 1) {
    throw httpError(
      409,
      '文件名匹配到多份文档，请改用文档 id：' + matches.map((doc) => `${doc.name} (${doc.id})`).join('；'),
      ERROR_CODES.BAD_REQUEST,
    )
  }
  const available = docs
    .slice(0, 8)
    .map((doc) => `${doc.name} (${doc.id})`)
    .join('；')
  throw httpError(
    404,
    '找不到文档：' + value + (available ? '。可用文档：' + available : '。当前还没有导入 PDF 文档'),
    ERROR_CODES.DOC_NOT_FOUND,
  )
}

/**
 * 解析页码参数：`3`、`1-3`、`1,3,5-7` 或 `all`；缺省为前 3 页。
 * 页码越界或格式错误直接报错，避免静默读错页。
 *
 * @param {any} spec
 * @param {number} pageCount
 * @returns {number[]}
 */
export function parsePageSelection(spec, pageCount) {
  const text = spec == null ? '' : String(spec).trim()
  if (!text) return Array.from({ length: Math.min(3, pageCount) }, (_, index) => index + 1)
  if (text.toLowerCase() === 'all') return Array.from({ length: pageCount }, (_, index) => index + 1)

  const pages = new Set()
  for (const rawPart of text.split(',')) {
    const part = rawPart.trim()
    if (!part) continue
    const range = /^(\d+)\s*-\s*(\d+)$/.exec(part)
    if (range) {
      let start = Number.parseInt(range[1], 10)
      let end = Number.parseInt(range[2], 10)
      if (start > end) [start, end] = [end, start]
      if (start < 1 || end > pageCount) {
        throw httpError(400, `页码超出范围（文档共 ${pageCount} 页）：${part}`, ERROR_CODES.INVALID_PAGE)
      }
      for (let page = start; page <= end; page += 1) pages.add(page)
      continue
    }
    if (!/^\d+$/.test(part)) {
      throw httpError(400, `页码格式不正确：${part}；示例：1-3,5 或 all`, ERROR_CODES.INVALID_PAGE)
    }
    const page = Number.parseInt(part, 10)
    if (page < 1 || page > pageCount) {
      throw httpError(400, `页码超出范围（文档共 ${pageCount} 页）：${part}`, ERROR_CODES.INVALID_PAGE)
    }
    pages.add(page)
  }
  if (pages.size === 0) throw httpError(400, '没有选择要读取的页码', ERROR_CODES.INVALID_PAGE)
  return [...pages].sort((a, b) => a - b)
}

/** 列出已导入的 PDF 及已缓存译文语言。 */
export async function listReadingDocuments(store) {
  const docs = await store.listDocuments()
  const summaries = await Promise.all(
    docs.map(async (doc) => ({
      id: doc.id,
      name: doc.name,
      pages: doc.pages,
      size: doc.size,
      updatedAt: Number.isFinite(doc.updatedAt) ? new Date(doc.updatedAt).toISOString() : '',
      translated: await store.translatedLanguages(doc.id),
    })),
  )
  return { docs: summaries }
}

/** 取书签目录；最多返回 maxEntries 条。 */
export async function readOutline(store, ref, maxEntries = 200) {
  const meta = await findDocument(store, ref)
  const outline = (await store.outline(meta.id)) || []
  const limit = Math.max(1, Math.min(500, Number.parseInt(String(maxEntries), 10) || 200))
  return {
    doc: { id: meta.id, name: meta.name, pages: meta.pages },
    outline: outline.slice(0, limit),
    truncated: outline.length > limit,
  }
}

/**
 * 读取若干页的文本（原文或译文）。
 *
 * @param {any} store
 * @param {{ doc: any, pages?: any, source?: any, lang?: any }} options
 */
export async function readPdfPages(store, { doc: ref, pages, source, lang }) {
  const meta = await findDocument(store, ref)
  const mode = normalizeSource(source)
  const language = normalizeLang(lang)
  const requested = parsePageSelection(pages, meta.pages)
  const selected = requested.slice(0, MAX_READ_PAGES)
  let truncated = requested.length > selected.length
  let missingPages = []
  let texts = {}

  if (mode === 'translated') {
    const available = new Set(await store.translatedPages(meta.id, language))
    const present = selected.filter((page) => available.has(page))
    missingPages = selected.filter((page) => !available.has(page))
    if (present.length > 0) {
      texts = await store.extractTranslatedText(meta.id, present, language, READ_PAGE_CHARS + 1)
    }
  } else {
    texts = await store.extractText(meta.id, selected, READ_PAGE_CHARS + 1)
  }

  /** @type {Array<{ page: number, text: string, truncated: boolean }>} */
  const out = []
  let remaining = READ_TOTAL_CHARS
  for (const page of selected) {
    const key = String(page)
    const raw = texts[key]
    if (raw === undefined) {
      if (mode === 'original') missingPages.push(page)
      continue
    }
    let text = String(raw)
    let pageTruncated = false
    if (text.length > READ_PAGE_CHARS) {
      text = text.slice(0, READ_PAGE_CHARS)
      pageTruncated = true
      truncated = true
    }
    if (text.length > remaining) {
      text = text.slice(0, Math.max(0, remaining))
      pageTruncated = true
      truncated = true
    }
    remaining -= text.length
    out.push({ page, text, truncated: pageTruncated })
    if (remaining <= 0) {
      // 还有后续页时才是真的截断；刚好读完最后一页不算。
      if (out.length < selected.length) truncated = true
      break
    }
  }

  return {
    doc: { id: meta.id, name: meta.name, pages: meta.pages },
    source: mode,
    lang: mode === 'translated' ? language : '',
    pages: out,
    missingPages,
    truncated,
  }
}

/**
 * 跨页搜索文本。大小写不敏感，返回带上下文的片段；结果条数与单页字符都有上限。
 *
 * @param {any} store
 * @param {{ doc: any, query: any, source?: any, lang?: any, maxResults?: any }} options
 */
export async function searchPdf(store, { doc: ref, query, source, lang, maxResults }) {
  const meta = await findDocument(store, ref)
  const mode = normalizeSource(source)
  const language = normalizeLang(lang)
  const needle = String(query == null ? '' : query).trim()
  if (!needle) throw httpError(400, '请提供搜索关键词', ERROR_CODES.BAD_REQUEST)
  const rawLimit = maxResults == null ? 8 : Number.parseInt(String(maxResults), 10)
  if (!Number.isFinite(rawLimit) || rawLimit < 1) {
    throw httpError(400, 'maxResults 必须是正整数', ERROR_CODES.BAD_REQUEST)
  }
  const limit = Math.min(MAX_SEARCH_RESULTS, rawLimit)

  let texts
  let searchedPages
  if (mode === 'translated') {
    const available = await store.translatedPages(meta.id, language)
    searchedPages = available.length
    if (available.length === 0) {
      return {
        doc: { id: meta.id, name: meta.name, pages: meta.pages },
        query: needle,
        source: mode,
        lang: language,
        matches: [],
        searchedPages: 0,
        truncated: false,
        noTranslation: true,
      }
    }
    texts = await store.extractTranslatedText(meta.id, available, language, SEARCH_PAGE_CHARS + 1)
  } else {
    const allPages = Array.from({ length: meta.pages }, (_, index) => index + 1)
    searchedPages = meta.pages
    texts = await store.extractText(meta.id, allPages, SEARCH_PAGE_CHARS + 1)
  }

  const loweredNeedle = needle.toLowerCase()
  const matches = []
  let truncated = false
  for (const page of Object.keys(texts)
    .map((value) => Number.parseInt(value, 10))
    .filter((value) => Number.isFinite(value))
    .sort((a, b) => a - b)) {
    if (matches.length >= limit) {
      truncated = true
      break
    }
    let text = String(texts[String(page)] || '')
    if (text.length > SEARCH_PAGE_CHARS) {
      text = text.slice(0, SEARCH_PAGE_CHARS)
      truncated = true
    }
    const lowered = text.toLowerCase()
    let from = 0
    while (matches.length < limit) {
      const index = lowered.indexOf(loweredNeedle, from)
      if (index < 0) break
      const start = Math.max(0, index - 60)
      const end = Math.min(text.length, index + needle.length + 80)
      const snippet =
        (start > 0 ? '…' : '') + text.slice(start, end).replace(/\s+/g, ' ').trim() + (end < text.length ? '…' : '')
      matches.push({ page, snippet })
      from = index + Math.max(1, loweredNeedle.length)
    }
    if (matches.length >= limit) {
      truncated = true
      break
    }
  }

  return {
    doc: { id: meta.id, name: meta.name, pages: meta.pages },
    query: needle,
    source: mode,
    lang: mode === 'translated' ? language : '',
    matches,
    searchedPages,
    truncated,
  }
}
