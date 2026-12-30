/**
 * 翻译编排：把「一次翻译请求」需要的所有前置步骤收在一处 ——
 * 环境检查、模型探测、源语言识别、待翻译页规划、创建任务。
 *
 * 路由层只负责解析 HTTP；本模块不关心 req/res。
 */

import { ERROR_CODES, httpError } from './errors.js'
import { collectStream, documentSessionId, probeModel } from './llm.js'

const SUPPORTED_LANGS = new Set([
  'en',
  'zh',
  'ja',
  'ko',
  'de',
  'fr',
  'es',
  'ru',
  'pt',
  'it',
  'nl',
  'pl',
  'tr',
  'vi',
  'th',
  'id',
  'ar',
])

/**
 * 处理一次 POST /docs/:id/translate，返回任务视图。
 *
 * @param {any} deps
 * @param {string} id
 * @param {any} body
 */
export async function startTranslation(deps, id, body) {
  const doc = await deps.store.getDocument(id)
  if (!doc) throw httpError(404, '文档不存在', ERROR_CODES.DOC_NOT_FOUND)
  await deps.runtime.ensureReady()
  const cfg = await translationConfig(deps, body, id)
  if (cfg.source === 'dsh') await probeModel(deps.getLlm(), cfg)
  if (!doc.sourceLang) {
    doc.sourceLang = await detectSourceLanguage(deps, cfg, doc)
    await deps.store.saveMeta(doc)
  }
  cfg.langIn = doc.sourceLang
  const force = body.force === true
  const pages = await resolvePages(deps, id, body.pages, cfg.langOut, force)
  if (pages.length === 0) {
    throw httpError(409, '没有需要翻译的页面（可能已全部缓存）', ERROR_CODES.NO_PAGES)
  }
  const job = deps.jobs.create({ docId: id, pages, cfg, lang: cfg.langOut, force })
  return deps.jobs.view(job.id)
}

/** @param {any} deps @param {any} body @param {string} docId */
async function translationConfig(deps, body, docId) {
  const provider = String(body.provider || '').trim()
  const model = String(body.model || '').trim()
  if (!provider || !model) throw httpError(400, '请先选择 DSH 模型', ERROR_CODES.BAD_REQUEST)
  const langOut = String(body.langOut || 'zh')
  const sessionId = documentSessionId(docId, langOut)
  let origin
  try {
    origin = await deps.bridge.start()
  } catch (error) {
    throw httpError(503, '无法启动内部模型桥：' + String(error?.message || error), ERROR_CODES.MODEL_UNAVAILABLE)
  }
  return {
    source: 'dsh',
    provider,
    sessionId,
    baseUrl:
      origin.replace(/\/$/, '') +
      '/llm/' +
      encodeURIComponent(sessionId) +
      '/' +
      encodeURIComponent(provider) +
      '/' +
      encodeURIComponent(model) +
      '/v1',
    apiKey: deps.bridge.key,
    model,
    langIn: String(body.langIn || 'en'),
    langOut,
    customPrompt: String(body.customPrompt || ''),
    qps: positiveInt(body.qps, deps.config.qps),
    batchSize: positiveInt(body.batchSize, deps.config.batchSize),
    parallel: positiveInt(body.parallel, deps.config.parallel),
  }
}

/**
 * 请求的页码 → 需要实际翻译的页码：去重、排序、剔除已缓存（除非 force）。
 *
 * @param {any} deps
 * @param {string} id
 * @param {any} requested
 * @param {string} lang
 * @param {boolean} force
 */
async function resolvePages(deps, id, requested, lang, force = false) {
  const doc = await deps.store.getDocument(id)
  if (!doc) throw httpError(404, '文档不存在', ERROR_CODES.DOC_NOT_FOUND)
  const existing = force ? new Set() : new Set(await deps.store.translatedPages(id, lang))
  let pages
  if (Array.isArray(requested) && requested.length > 0) {
    pages = requested.map((value) => Number.parseInt(value, 10)).filter((value) => Number.isFinite(value))
  } else if (typeof requested === 'number') {
    pages = [requested]
  } else {
    pages = Array.from({ length: doc.pages }, (_, index) => index + 1)
  }
  pages = pages.filter((page) => page >= 1 && page <= doc.pages)
  return [...new Set(pages)].filter((page) => !existing.has(page)).sort((a, b) => a - b)
}

/**
 * 让当前模型判断源语言；脚本比例只做兜底。识别失败时退回按字符集判断。
 *
 * @param {any} deps
 * @param {any} cfg
 * @param {any} doc
 */
async function detectSourceLanguage(deps, cfg, doc) {
  let sample = ''
  try {
    const texts = await deps.store.extractText(doc.id, [1, 2, 3])
    sample = Object.values(texts || {})
      .join('\n')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 2000)
  } catch {
    /* text extraction is best effort */
  }
  if (!sample) return 'en'
  const llm = cfg.source === 'dsh' ? deps.getLlm() : null
  if (llm) {
    try {
      const result = await collectStream(llm, {
        provider: cfg.provider,
        model: cfg.model,
        sessionId: cfg.sessionId,
        messages: [
          {
            id: 'babeldoc-lang',
            role: 'user',
            content: [
              {
                type: 'text',
                text:
                  'Detect the source language of the text below. Reply with exactly one ISO 639-1 code (en, zh, ja, de, fr, es, ru, ...), nothing else.\n\n' +
                  sample,
              },
            ],
          },
        ],
        maxTokens: 16,
        temperature: 0,
        reasoningEffort: 'off',
      })
      const match = String(result.text || '')
        .toLowerCase()
        .match(/\b([a-z]{2,3})\b/)
      if (match && SUPPORTED_LANGS.has(match[1])) return match[1]
    } catch {
      /* fall back to script detection */
    }
  }
  return detectLanguageByScript(sample)
}

/** 纯字符集统计兜底：假名→日，谚文→韩，汉字→中，西里尔→俄，其余英文。 */
export function detectLanguageByScript(text) {
  const sample = String(text || '')
  let cjk = 0
  let kana = 0
  let hangul = 0
  let cyrillic = 0
  let latin = 0
  for (const ch of sample) {
    const code = ch.codePointAt(0)
    if (code >= 0x3040 && code <= 0x30ff) kana += 1
    else if (code >= 0xac00 && code <= 0xd7af) hangul += 1
    else if (code >= 0x4e00 && code <= 0x9fff) cjk += 1
    else if (code >= 0x0400 && code <= 0x04ff) cyrillic += 1
    else if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122)) latin += 1
  }
  const total = cjk + kana + hangul + cyrillic + latin || 1
  if (kana / total > 0.02) return 'ja'
  if (hangul / total > 0.05) return 'ko'
  if (cjk / total > 0.2) return 'zh'
  if (cyrillic / total > 0.2) return 'ru'
  return 'en'
}

/** 并发/速率参数：非法或越界时回退，并统一封顶 16（与 UI 上限保持一致）。 */
function positiveInt(value, fallback) {
  const parsed = Number.parseInt(value, 10)
  return Number.isFinite(parsed) && parsed > 0 ? Math.min(parsed, 16) : fallback
}
