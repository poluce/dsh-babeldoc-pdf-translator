/**
 * 同源 HTTP API：`/babeldoc/api/*`。
 *
 * 这一层只做「方法 + 路径 → 参数 → 调用对应服务 → JSON 响应」：
 * 文档存储、任务队列、模型桥接、翻译编排分别在 docs / jobs / bridge / translate 里，
 * HTTP 传输细节在 http.js，静态资源在 static.js，错误映射只在最外层做一次。
 */

import { readFile } from 'node:fs/promises'

import { chatCompletion } from './bridge.js'
import { ERROR_CODES, errorPayload, errorStatus, httpError } from './errors.js'
import { decodeName, json, readBody, readJson, sameOrigin, streamFileWithRange } from './http.js'
import { listModels } from './llm.js'
import { defineRoute, matchRoute } from './router.js'
import { servePdfjsAsset } from './static.js'
import { startTranslation } from './translate.js'
import { retranslateRegion } from './vision.js'

const ROUTES = [
  defineRoute(['GET', 'HEAD'], '/pdfjs/*', ({ req, res, params }) => servePdfjsAsset(req, res, params.wildcard)),
  defineRoute(['GET'], '/diag', ({ deps, res }) => diagnoseRoute(deps, res)),
  defineRoute(['GET'], '/models', async ({ deps, res }) => json(res, 200, await listModels(deps.getLlm()))),
  defineRoute(['POST'], '/llm/:provider/:model/v1/chat/completions', ({ deps, req, res, params }) =>
    chatCompletion(deps, req, res, params.provider, params.model),
  ),

  defineRoute(['GET'], '/docs', async ({ deps, res }) =>
    json(res, 200, { ok: true, docs: await deps.store.listDocuments() }),
  ),
  defineRoute(['POST'], '/docs', uploadDocument),
  defineRoute(['GET'], '/docs/:id', getDocument),
  defineRoute(['DELETE'], '/docs/:id', deleteDocument),
  defineRoute(['GET'], '/docs/:id/outline', getOutline),
  defineRoute(['GET'], '/docs/:id/revisions', getRevisions),
  defineRoute(['GET', 'HEAD'], '/docs/:id/pdf', getOriginalPdf),
  defineRoute(['GET', 'HEAD'], '/docs/:id/page/:page/pdf', getTranslatedPagePdf),
  defineRoute(['POST'], '/docs/:id/page/:page/patch', patchPage),
  defineRoute(['POST'], '/docs/:id/page/:page/undo', undoPage),
  defineRoute(['POST'], '/docs/:id/page/:page/retranslate-region', retranslateRegionRoute),
  defineRoute(['POST'], '/docs/:id/page/:page/compare-images', compareImages),
  defineRoute(['GET'], '/docs/:id/export', exportPdf),
  defineRoute(['POST'], '/docs/:id/translate', translateDocument),

  defineRoute(['GET'], '/jobs/:id', getJob),
  defineRoute(['POST'], '/jobs/:id/cancel', cancelJob),
  defineRoute(['GET'], '/env/status', envStatus),
  defineRoute(['POST'], '/env/install', envInstall),
  defineRoute(['POST'], '/cache/clear', clearCache),
]

export function createApi(deps) {
  return async function handle(req, res) {
    try {
      const url = new URL(req.url || '/', 'http://127.0.0.1')
      const pathname = url.pathname.replace(/^\/babeldoc/, '') || '/'
      if (req.method !== 'GET' && req.method !== 'HEAD' && !sameOrigin(req)) {
        return json(res, 403, { ok: false, error: 'forbidden', code: ERROR_CODES.FORBIDDEN })
      }
      const segments = pathname.split('/').filter(Boolean)
      if (segments[0] !== 'api') {
        return json(res, 404, { ok: false, error: 'not found', code: ERROR_CODES.NOT_FOUND })
      }
      const matched = matchRoute(ROUTES, req.method, segments.slice(1))
      if (!matched) {
        return json(res, 404, { ok: false, error: 'not found', code: ERROR_CODES.NOT_FOUND })
      }
      return await matched.route.handler({ deps, req, res, url, params: matched.params })
    } catch (error) {
      return json(res, errorStatus(error), errorPayload(error))
    }
  }
}

/** 能从 URL 里取到的语言参数；缺省 zh（与历史行为一致）。 */
function langOf(url) {
  return url.searchParams.get('lang') || 'zh'
}

/** 路径里的页码必须是正整数；非法时直接 400，不让它流到子进程。 */
function parsePage(raw) {
  const page = Number.parseInt(String(raw), 10)
  if (!Number.isFinite(page) || page < 1) throw httpError(400, '无效页码', ERROR_CODES.INVALID_PAGE)
  return page
}

async function uploadDocument({ deps, req, res, url }) {
  const buffer = await readBody(req, deps.config.maxUploadMB * 1024 * 1024)
  if (buffer.length < 5 || buffer.subarray(0, 4).toString('latin1') !== '%PDF') {
    throw httpError(400, '不是有效的 PDF 文件', ERROR_CODES.INVALID_PDF)
  }
  const name = decodeName(req.headers['x-file-name']) || 'document.pdf'
  const meta = await deps.store.addDocument({ name, buffer })
  const doc = await deps.store.documentView(meta.id, langOf(url))
  return json(res, 200, { ok: true, doc })
}

async function getDocument({ deps, res, url, params }) {
  const doc = await deps.store.documentView(params.id, langOf(url))
  if (!doc) throw httpError(404, '文档不存在', ERROR_CODES.DOC_NOT_FOUND)
  return json(res, 200, { ok: true, doc })
}

async function deleteDocument({ deps, res, params }) {
  deps.jobs.cancelDoc(params.id)
  await deps.store.removeDocument(params.id)
  return json(res, 200, { ok: true })
}

async function getOutline({ deps, res, params }) {
  const outline = await deps.store.outline(params.id)
  if (!outline) throw httpError(404, '文档不存在', ERROR_CODES.DOC_NOT_FOUND)
  return json(res, 200, { ok: true, outline })
}

async function getRevisions({ deps, res, url, params }) {
  const rev = await deps.store.revisions(params.id, langOf(url))
  if (!rev) throw httpError(404, '文档不存在', ERROR_CODES.DOC_NOT_FOUND)
  return json(res, 200, { ok: true, ...rev })
}

async function getOriginalPdf({ deps, req, res, params }) {
  const target = await deps.store.originalPdfFile(params.id)
  if (!target) throw httpError(404, '文档不存在', ERROR_CODES.DOC_NOT_FOUND)
  return streamFileWithRange(req, res, target.file, target.size, 'application/pdf')
}

async function getTranslatedPagePdf({ deps, req, res, url, params }) {
  const page = parsePage(params.page)
  const target = await deps.store.translatedPagePdfFile(params.id, page, langOf(url))
  return streamFileWithRange(req, res, target.file, target.size, 'application/pdf')
}

async function patchPage({ deps, req, res, url, params }) {
  const page = parsePage(params.page)
  const body = await readJson(req)
  const lang = String(body.langOut || langOf(url))
  const result = await deps.store.patchTranslatedPage({
    id: params.id,
    page,
    lang,
    mode: String(body.mode || ''),
    rect: body.rect,
    text: body.text,
  })
  return json(res, 200, { ok: true, ...result })
}

async function undoPage({ deps, req, res, url, params }) {
  const page = parsePage(params.page)
  const body = await readJson(req).catch(() => ({}))
  const lang = String(body.langOut || langOf(url))
  const result = await deps.store.undoTranslatedPage(params.id, page, lang)
  return json(res, 200, { ok: true, ...result })
}

async function retranslateRegionRoute({ deps, req, res, params }) {
  const page = parsePage(params.page)
  const body = await readJson(req)
  const result = await retranslateRegion(deps, params.id, page, body)
  return json(res, 200, result)
}

async function compareImages({ deps, req, res, url, params }) {
  const page = parsePage(params.page)
  const body = await readJson(req).catch(() => ({}))
  const rendered = await deps.store.renderCompareImages({
    id: params.id,
    page,
    lang: String(body.langOut || langOf(url)),
    width: body.width,
    grid: body.grid !== false,
  })
  if (body.includeBase64) {
    rendered.orig = await withDataUrl(rendered.orig)
    rendered.trans = await withDataUrl(rendered.trans)
  }
  return json(res, 200, rendered)
}

/** 把渲染出来的 PNG 读成 data URL，供前端直接发回视觉模型。 */
async function withDataUrl(image) {
  if (!image || !image.path) return image
  const buffer = await readFile(image.path)
  return { ...image, dataUrl: 'data:image/png;base64,' + buffer.toString('base64') }
}

async function exportPdf({ deps, req, res, url, params }) {
  const lang = langOf(url)
  const exported = await deps.store.exportStream(params.id, lang)
  const doc = await deps.store.getDocument(params.id)
  const base = (doc?.name || 'document.pdf').replace(/\.pdf$/i, '')
  const disposition = 'attachment; filename="' + encodeURIComponent(base + '.' + lang + '.pdf') + '"'
  return streamFileWithRange(
    req,
    res,
    exported.file,
    exported.size,
    'application/pdf',
    { 'content-disposition': disposition },
    { cacheControl: 'no-store' },
  )
}

async function translateDocument({ deps, req, res, params }) {
  const body = await readJson(req)
  const job = await startTranslation(deps, params.id, body)
  return json(res, 200, { ok: true, job })
}

function getJob({ deps, res, params }) {
  const job = deps.jobs.view(params.id)
  if (!job) throw httpError(404, '任务不存在', ERROR_CODES.NOT_FOUND)
  return json(res, 200, { ok: true, job })
}

function cancelJob({ deps, res, params }) {
  const job = deps.jobs.cancel(params.id)
  if (!job) throw httpError(404, '任务不存在', ERROR_CODES.NOT_FOUND)
  return json(res, 200, { ok: true, job })
}

async function envStatus({ deps, res, url }) {
  const force = url.searchParams.get('force') === '1'
  return json(res, 200, { ok: true, env: await deps.runtime.status(force) })
}

async function envInstall({ deps, res }) {
  if (!deps.runtime.installing) {
    deps.runtime
      .install()
      .catch((error) => deps.logger?.warn?.('babeldoc: install failed ' + String(error?.message || error)))
  }
  return json(res, 200, { ok: true, env: await deps.runtime.status() })
}

async function clearCache({ deps, req, res }) {
  const body = await readJson(req).catch(() => ({}))
  await deps.store.clearCache(body.id || '')
  return json(res, 200, { ok: true })
}

async function diagnoseRoute(deps, res) {
  const env = await deps.runtime.status()
  const docs = await deps.store.listDocuments()
  let clientEntries = null
  try {
    const graph = deps.getClientModules?.()?.graph?.()
    if (graph && Array.isArray(graph.entries)) {
      clientEntries = graph.entries
        .map((entry) => String(entry.id || entry.name || ''))
        .filter((id) => id.includes('babeldoc'))
    }
  } catch {
    clientEntries = null
  }
  return json(res, 200, {
    ok: true,
    version: deps.version,
    node: process.version,
    platform: process.platform,
    dataDir: deps.dataDir,
    uptimeMs: Date.now() - deps.startedAt,
    docs: docs.length,
    llm: Boolean(deps.getLlm()),
    attachments: Boolean(deps.getAttachments?.()),
    clientEntries,
    env,
  })
}
