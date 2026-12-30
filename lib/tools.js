/**
 * 注册给 DSH 对话使用的 PDF 阅读工具。
 *
 * 工具只做参数校验与结果渲染；真正的文档定位、按页取文、搜索都在 reading.js，
 * 与 HTTP API 共用同一个 DocStore / 逐页缓存。工具名统一用 `pdf_` 前缀，避免与
 * 宿主内置工具或其他插件冲突。
 */

import { ERROR_CODES, httpError } from './errors.js'
import { listReadingDocuments, readOutline, readPdfPages, searchPdf } from './reading.js'

export const PDF_TOOL_NAMES = ['pdf_list', 'pdf_outline', 'pdf_read', 'pdf_search']

const DOC_PROPERTY = {
  type: 'string',
  description: '文档 id（推荐，来自 pdf_list）或完整文件名；文件名匹配不区分大小写，可省略 .pdf。',
}

const SOURCE_PROPERTY = {
  type: 'string',
  enum: ['original', 'translated'],
  description: '读取原文还是译文，默认 original；translated 只读取已经缓存了译文的页。',
}

const LANG_PROPERTY = {
  type: 'string',
  description: '译文语言代码（如 zh、en），仅在 source=translated 时生效；默认 zh。',
}

const DOC_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['id', 'name', 'pages'],
  properties: {
    id: { type: 'string' },
    name: { type: 'string' },
    pages: { type: 'integer' },
  },
}

/** @param {any} args */
function asObject(args) {
  if (args === undefined || args === null) return {}
  if (typeof args !== 'object' || Array.isArray(args)) {
    throw httpError(400, '工具参数必须是对象', ERROR_CODES.BAD_REQUEST)
  }
  return args
}

/** @param {any} args @param {string} key */
function requireText(args, key) {
  const value = args[key]
  if (typeof value !== 'string' || !value.trim()) {
    throw httpError(400, key + ' 必须是非空字符串', ERROR_CODES.BAD_REQUEST)
  }
  return value.trim()
}

/** @param {any} args @param {string} key */
function optionalText(args, key) {
  const value = args[key]
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') throw httpError(400, key + ' 必须是字符串', ERROR_CODES.BAD_REQUEST)
  return value
}

/** @param {any} args @param {string} key */
function optionalPageSpec(args, key) {
  const value = args[key]
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string' && typeof value !== 'number') {
    throw httpError(400, key + ' 必须是字符串或数字', ERROR_CODES.BAD_REQUEST)
  }
  return String(value)
}

/** @param {any} args @param {string} key */
function optionalPositiveInt(args, key) {
  const value = args[key]
  if (value === undefined || value === null) return undefined
  if (!Number.isInteger(value) || value < 1) {
    throw httpError(400, key + ' 必须是正整数', ERROR_CODES.BAD_REQUEST)
  }
  return value
}

function renderList(value) {
  const docs = Array.isArray(value?.docs) ? value.docs : []
  if (docs.length === 0) return '还没有导入 PDF。请先在 PDF 阅读器里打开一个 PDF，再让我来读。'
  const lines = ['已导入 ' + docs.length + ' 个 PDF：']
  for (const doc of docs) {
    const translated =
      Array.isArray(doc.translated) && doc.translated.length > 0 ? doc.translated.join(', ') : '尚无译文'
    lines.push('- ' + doc.name + ' · id=' + doc.id + ' · ' + doc.pages + ' 页 · 已译：' + translated)
  }
  return lines.join('\n')
}

function renderOutline(value) {
  const doc = value.doc
  const outline = Array.isArray(value.outline) ? value.outline : []
  const lines = ['《' + doc.name + '》（id=' + doc.id + '，' + doc.pages + ' 页）的目录：']
  if (outline.length === 0) {
    lines.push('（这份 PDF 没有书签）')
  } else {
    for (const item of outline) {
      const indent = '  '.repeat(Math.max(0, Number(item.level || 1) - 1))
      lines.push(indent + item.title + ' — 第 ' + item.page + ' 页')
    }
  }
  if (value.truncated) lines.push('目录条目过多，已截断。')
  return lines.join('\n')
}

function renderRead(value) {
  const doc = value.doc
  const source = value.source === 'translated' ? '译文 ' + value.lang : '原文'
  const blocks = ['《' + doc.name + '》（id=' + doc.id + '，' + doc.pages + ' 页）· ' + source]
  const pages = Array.isArray(value.pages) ? value.pages : []
  if (pages.length === 0) {
    blocks.push(value.source === 'translated' ? '没有找到可读的 ' + value.lang + ' 译文页。' : '没有提取到文本。')
  }
  for (const page of pages) {
    const mark = page.truncated ? '（本页已截断）' : ''
    blocks.push('--- 第 ' + page.page + ' 页' + mark + ' ---\n' + (page.text || '（本页没有可提取文本）'))
  }
  if (Array.isArray(value.missingPages) && value.missingPages.length > 0) {
    blocks.push('缺少 ' + value.lang + ' 译文的页：' + value.missingPages.join(', '))
  }
  if (value.truncated) blocks.push('输出已截断；可缩小页码范围继续读取。')
  return blocks.join('\n\n')
}

function renderSearch(value) {
  const doc = value.doc
  const source = value.source === 'translated' ? '译文 ' + value.lang : '原文'
  if (value.noTranslation)
    return '《' + doc.name + '》（id=' + doc.id + '）还没有 ' + value.lang + ' 译文，无法搜索译文。'
  const matches = Array.isArray(value.matches) ? value.matches : []
  const lines = [
    '在《' +
      doc.name +
      '》（id=' +
      doc.id +
      '）的' +
      source +
      '中搜索「' +
      value.query +
      '」：找到 ' +
      matches.length +
      ' 处',
  ]
  if (matches.length === 0) lines.push('没有找到匹配内容。')
  for (const match of matches) lines.push('- 第 ' + match.page + ' 页：' + match.snippet)
  if (value.truncated) lines.push('结果已截断；可缩小关键词或调整 maxResults 后再查。')
  return lines.join('\n')
}

/**
 * 在当前 tools 服务上注册全部 PDF 工具，返回统一的清理函数。
 *
 * @param {any} tools
 * @param {{ store: any }} deps
 */
export function registerPdfTools(tools, { store }) {
  if (!tools || typeof tools.register !== 'function') return () => {}

  const definitions = [
    {
      name: 'pdf_list',
      description:
        '列出已导入 PDF 阅读器的 PDF 文档（id、文件名、页数、已缓存译文语言）。阅读或搜索 PDF 前先调用它找文档 id；读取工具也接受完整文件名。',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          required: ['docs'],
          properties: {
            docs: {
              type: 'array',
              items: {
                type: 'object',
                additionalProperties: false,
                required: ['id', 'name', 'pages', 'size', 'updatedAt', 'translated'],
                properties: {
                  id: { type: 'string' },
                  name: { type: 'string' },
                  pages: { type: 'integer' },
                  size: { type: 'integer' },
                  updatedAt: { type: 'string' },
                  translated: { type: 'array', items: { type: 'string' } },
                },
              },
            },
          },
        },
        render: (_args, value) => [{ type: 'text', text: renderList(value) }],
      },
      async execute() {
        return await listReadingDocuments(store)
      },
    },
    {
      name: 'pdf_outline',
      description: '读取 PDF 的书签目录（标题、层级、页码）。适合先了解全书结构，再决定读哪些页。',
      parameters: {
        type: 'object',
        properties: { doc: DOC_PROPERTY },
        required: ['doc'],
        additionalProperties: false,
      },
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          required: ['doc', 'outline', 'truncated'],
          properties: {
            doc: DOC_SCHEMA,
            outline: {
              type: 'array',
              items: {
                type: 'object',
                additionalProperties: false,
                required: ['level', 'title', 'page'],
                properties: {
                  level: { type: 'integer' },
                  title: { type: 'string' },
                  page: { type: 'integer' },
                },
              },
            },
            truncated: { type: 'boolean' },
          },
        },
        render: (_args, value) => [{ type: 'text', text: renderOutline(value) }],
      },
      async execute(rawArgs) {
        const args = asObject(rawArgs)
        return await readOutline(store, requireText(args, 'doc'), 200)
      },
    },
    {
      name: 'pdf_read',
      description:
        '按页读取 PDF 文本。默认读原文；source=translated 读对应语言已缓存的译文。pages 支持 "1-3,5" 或 "all"，默认前 3 页。单次最多 20 页且有字符上限；结果里 truncated=true 时缩小页码范围再读。',
      parameters: {
        type: 'object',
        properties: {
          doc: DOC_PROPERTY,
          pages: {
            type: 'string',
            description: "页码：'3'、'1-3'、'1,3,5-7' 或 'all'；默认前 3 页。",
          },
          source: SOURCE_PROPERTY,
          lang: LANG_PROPERTY,
        },
        required: ['doc'],
        additionalProperties: false,
      },
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          required: ['doc', 'source', 'lang', 'pages', 'missingPages', 'truncated'],
          properties: {
            doc: DOC_SCHEMA,
            source: { type: 'string' },
            lang: { type: 'string' },
            pages: {
              type: 'array',
              items: {
                type: 'object',
                additionalProperties: false,
                required: ['page', 'text', 'truncated'],
                properties: {
                  page: { type: 'integer' },
                  text: { type: 'string' },
                  truncated: { type: 'boolean' },
                },
              },
            },
            missingPages: { type: 'array', items: { type: 'integer' } },
            truncated: { type: 'boolean' },
          },
        },
        render: (_args, value) => [{ type: 'text', text: renderRead(value) }],
      },
      async execute(rawArgs) {
        const args = asObject(rawArgs)
        return await readPdfPages(store, {
          doc: requireText(args, 'doc'),
          pages: optionalPageSpec(args, 'pages'),
          source: optionalText(args, 'source'),
          lang: optionalText(args, 'lang'),
        })
      },
    },
    {
      name: 'pdf_search',
      description:
        '在 PDF 中跨页搜索文本（大小写不敏感），返回命中的页码和上下文片段。默认搜原文；source=translated 搜已缓存译文。结果有数量上限，truncated=true 说明还有更多。',
      parameters: {
        type: 'object',
        properties: {
          doc: DOC_PROPERTY,
          query: { type: 'string', description: '要在 PDF 文本中查找的关键词或短语。' },
          source: SOURCE_PROPERTY,
          lang: LANG_PROPERTY,
          maxResults: { type: 'integer', description: '最多返回多少处匹配，默认 8，最大 20。' },
        },
        required: ['doc', 'query'],
        additionalProperties: false,
      },
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          required: ['doc', 'query', 'source', 'lang', 'matches', 'searchedPages', 'truncated'],
          properties: {
            doc: DOC_SCHEMA,
            query: { type: 'string' },
            source: { type: 'string' },
            lang: { type: 'string' },
            matches: {
              type: 'array',
              items: {
                type: 'object',
                additionalProperties: false,
                required: ['page', 'snippet'],
                properties: {
                  page: { type: 'integer' },
                  snippet: { type: 'string' },
                },
              },
            },
            searchedPages: { type: 'integer' },
            truncated: { type: 'boolean' },
            noTranslation: { type: 'boolean' },
          },
        },
        render: (_args, value) => [{ type: 'text', text: renderSearch(value) }],
      },
      async execute(rawArgs) {
        const args = asObject(rawArgs)
        return await searchPdf(store, {
          doc: requireText(args, 'doc'),
          query: requireText(args, 'query'),
          source: optionalText(args, 'source'),
          lang: optionalText(args, 'lang'),
          maxResults: optionalPositiveInt(args, 'maxResults'),
        })
      },
    },
  ]

  const disposers = definitions.map((definition) => tools.register(definition))
  return () => {
    for (const dispose of disposers.reverse()) {
      try {
        dispose()
      } catch {
        /* 卸载时单个工具清理失败不影响其余工具 */
      }
    }
  }
}
