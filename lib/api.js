/**
 * Same-origin JSON API served under `/babeldoc`.
 *
 * The Client half is a plain Web module, so it talks to the Host over HTTP
 * instead of a generated Remote namespace. Routes are intentionally small and
 * resource-shaped: documents, pages, jobs, environment.
 */

import { createReadStream } from 'node:fs'
import { appendFile, mkdir, readFile, stat } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const require = createRequire(import.meta.url)
const JSON_LIMIT = 2 * 1024 * 1024
const PDFJS_ROOT = resolvePdfjsRoot()
const PDFJS_ALLOWED_DIRS = new Set(['build', 'cmaps', 'standard_fonts', 'wasm'])
const STATIC_MIME = {
  '.mjs': 'application/javascript; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm',
  '.bcmap': 'application/octet-stream',
  '.pfb': 'application/octet-stream',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.json': 'application/json; charset=utf-8',
}

function resolvePdfjsRoot() {
  try {
    return path.dirname(require.resolve('pdfjs-dist/package.json'))
  } catch {
    return ''
  }
}

export function createApi(deps) {
  return async function handle(req, res) {
    try {
      const url = new URL(req.url || '/', 'http://127.0.0.1')
      const pathname = url.pathname.replace(/^\/babeldoc/, '') || '/'
      if (req.method !== 'GET' && req.method !== 'HEAD' && !sameOrigin(req)) {
        return json(res, 403, { ok: false, error: 'forbidden' })
      }
      const segments = pathname.split('/').filter(Boolean)
      if (segments[0] !== 'api') return json(res, 404, { ok: false, error: 'not found' })
      const route = segments.slice(1)
      return await routeRequest(deps, req, res, url, route)
    } catch (error) {
      const status = error?.status || (error?.code === 'ENV_NOT_READY' ? 409 : 500)
      return json(res, status, {
        ok: false,
        error: String(error?.message || error),
        code: error?.code || '',
        probe: error?.probe || undefined,
      })
    }
  }
}

async function routeRequest(deps, req, res, url, route) {
  const method = req.method

  if (route[0] === 'pdfjs' && (method === 'GET' || method === 'HEAD')) {
    return await servePdfjsAsset(req, res, route.slice(1))
  }
  if (route[0] === 'diag' && method === 'GET') return json(res, 200, await diagnose(deps))
  if (route[0] === 'models' && method === 'GET') return json(res, 200, await listModels(deps))
  if (
    route[0] === 'llm' &&
    method === 'POST' &&
    route.length === 6 &&
    route[3] === 'v1' &&
    route[4] === 'chat' &&
    route[5] === 'completions'
  ) {
    return await chatCompletion(deps, req, res, route[1], route[2])
  }

  if (route[0] === 'docs') {
    if (route.length === 1 && method === 'GET') {
      return json(res, 200, { ok: true, docs: await deps.store.listDocuments() })
    }
    if (route.length === 1 && method === 'POST') {
      const buffer = await readBody(req, deps.config.maxUploadMB * 1024 * 1024)
      if (buffer.length < 5 || buffer.subarray(0, 4).toString('latin1') !== '%PDF') {
        return json(res, 400, { ok: false, error: '不是有效的 PDF 文件' })
      }
      const name = decodeName(req.headers['x-file-name']) || 'document.pdf'
      const meta = await deps.store.addDocument({ name, buffer })
      return json(res, 200, {
        ok: true,
        doc: await deps.store.documentView(meta.id, url.searchParams.get('lang') || 'zh'),
      })
    }
  }

  if (route[0] === 'docs' && route.length >= 2) {
    const id = route[1]
    const lang = url.searchParams.get('lang') || 'zh'
    if (route.length === 2 && method === 'GET') {
      const doc = await deps.store.documentView(id, lang)
      if (!doc) return json(res, 404, { ok: false, error: '文档不存在' })
      return json(res, 200, { ok: true, doc })
    }
    if (route.length === 2 && method === 'DELETE') {
      deps.jobs.cancelDoc(id)
      await deps.store.removeDocument(id)
      return json(res, 200, { ok: true })
    }
    if (route[2] === 'outline' && method === 'GET') {
      const outline = await deps.store.outline(id)
      if (!outline) return json(res, 404, { ok: false, error: '文档不存在' })
      return json(res, 200, { ok: true, outline })
    }
    if (route[2] === 'revisions' && route.length === 3 && method === 'GET') {
      const rev = await deps.store.revisions(id, lang)
      if (!rev) return json(res, 404, { ok: false, error: '文档不存在' })
      return json(res, 200, { ok: true, ...rev })
    }
    if (route[2] === 'pdf' && route.length === 3 && (method === 'GET' || method === 'HEAD')) {
      const target = await deps.store.originalPdfFile(id)
      if (!target) return json(res, 404, { ok: false, error: '文档不存在' })
      return streamFileWithRange(req, res, target.file, target.size, 'application/pdf')
    }
    if (route[2] === 'page' && route.length === 5 && route[4] === 'pdf' && (method === 'GET' || method === 'HEAD')) {
      const page = Number.parseInt(route[3], 10)
      let target
      try {
        target = await deps.store.translatedPagePdfFile(id, page, lang)
      } catch (error) {
        if (String(error?.message || '').includes('尚未翻译')) {
          return json(res, 404, { ok: false, error: '该页尚未翻译' })
        }
        throw error
      }
      return streamFileWithRange(req, res, target.file, target.size, 'application/pdf')
    }
    if (route[2] === 'page' && route.length === 5 && route[4] === 'patch' && method === 'POST') {
      const page = Number.parseInt(route[3], 10)
      const body = await readJson(req)
      const targetLang = String(body.langOut || lang || 'zh')
      const result = await deps.store.patchTranslatedPage({
        id,
        page,
        lang: targetLang,
        mode: String(body.mode || ''),
        rect: body.rect,
        text: body.text,
      })
      return json(res, 200, { ok: true, ...result })
    }
    if (route[2] === 'page' && route.length === 5 && route[4] === 'undo' && method === 'POST') {
      const page = Number.parseInt(route[3], 10)
      const body = await readJson(req).catch(() => ({}))
      const targetLang = String(body.langOut || lang || 'zh')
      const result = await deps.store.undoTranslatedPage(id, page, targetLang)
      return json(res, 200, { ok: true, ...result })
    }
    if (route[2] === 'page' && route.length === 5 && route[4] === 'retranslate-region' && method === 'POST') {
      const page = Number.parseInt(route[3], 10)
      const body = await readJson(req)
      const result = await retranslateRegion(deps, id, page, body)
      return json(res, 200, result)
    }
    if (route[2] === 'page' && route.length === 5 && route[4] === 'compare-images' && method === 'POST') {
      const page = Number.parseInt(route[3], 10)
      const body = await readJson(req).catch(() => ({}))
      const targetLang = String(body.langOut || lang || 'zh')
      const rendered = await deps.store.renderCompareImages({
        id,
        page,
        lang: targetLang,
        width: body.width,
        grid: body.grid !== false,
      })
      if (body.includeBase64) {
        if (rendered.orig?.path) {
          const buf = await readFile(rendered.orig.path)
          rendered.orig.dataUrl = 'data:image/png;base64,' + buf.toString('base64')
        }
        if (rendered.trans?.path) {
          const buf = await readFile(rendered.trans.path)
          rendered.trans.dataUrl = 'data:image/png;base64,' + buf.toString('base64')
        }
      }
      return json(res, 200, rendered)
    }
    if (route[2] === 'export' && method === 'GET') {
      const exported = await deps.store.exportStream(id, lang)
      const doc = await deps.store.getDocument(id)
      const base = (doc?.name || 'document.pdf').replace(/\.pdf$/i, '')
      res.writeHead(200, {
        'content-type': 'application/pdf',
        'content-length': String(exported.size),
        'content-disposition': 'attachment; filename="' + encodeURIComponent(base + '.' + lang + '.pdf') + '"',
      })
      createReadStream(exported.file).pipe(res)
      return
    }
    if (route[2] === 'translate' && method === 'POST') {
      const body = await readJson(req)
      const doc = await deps.store.getDocument(id)
      if (!doc) return json(res, 404, { ok: false, error: '文档不存在' })
      await deps.runtime.ensureReady()
      const cfg = translationConfig(deps, body)
      if (cfg.source === 'dsh') await probeModel(deps, cfg)
      if (!doc.sourceLang) {
        doc.sourceLang = await detectSourceLanguage(deps, cfg, doc)
        await deps.store.saveMeta(doc)
      }
      cfg.langIn = doc.sourceLang
      const force = body.force === true
      const pages = await resolvePages(deps, id, body.pages, cfg.langOut, force)
      if (pages.length === 0) {
        return json(res, 409, { ok: false, error: '没有需要翻译的页面（可能已全部缓存）' })
      }
      const job = deps.jobs.create({ docId: id, pages, cfg, lang: cfg.langOut, force })
      return json(res, 200, { ok: true, job: deps.jobs.view(job.id) })
    }
  }

  if (route[0] === 'jobs' && route.length === 2 && method === 'GET') {
    const job = deps.jobs.view(route[1])
    if (!job) return json(res, 404, { ok: false, error: '任务不存在' })
    return json(res, 200, { ok: true, job })
  }
  if (route[0] === 'jobs' && route.length === 3 && route[2] === 'cancel' && method === 'POST') {
    const job = deps.jobs.cancel(route[1])
    if (!job) return json(res, 404, { ok: false, error: '任务不存在' })
    return json(res, 200, { ok: true, job })
  }

  if (route[0] === 'env' && route[1] === 'status' && method === 'GET') {
    const force = url.searchParams.get('force') === '1'
    return json(res, 200, { ok: true, env: await deps.runtime.status(force) })
  }
  if (route[0] === 'env' && route[1] === 'install' && method === 'POST') {
    if (!deps.runtime.installing) {
      deps.runtime
        .install()
        .catch((error) => deps.logger?.warn?.('babeldoc: install failed ' + String(error?.message || error)))
    }
    return json(res, 200, { ok: true, env: await deps.runtime.status() })
  }
  if (route[0] === 'cache' && route[1] === 'clear' && method === 'POST') {
    const body = await readJson(req).catch(() => ({}))
    await deps.store.clearCache(body.id || '')
    return json(res, 200, { ok: true })
  }

  return json(res, 404, { ok: false, error: 'not found: ' + route.join('/') })
}

/**
 * OpenAI-compatible chat completions bridge.
 *
 * BabelDOC talks to any OpenAI endpoint, so a job configured with
 * `source: 'dsh'` points it at this route. The Host forwards the prompt to
 * `ctx.llm.stream`, which uses the model configured in DSH itself — no second
 * API key, and the same quota/account as the chat UI.
 */
async function chatCompletion(deps, req, res, rawProvider, rawModel) {
  const provider = safeDecode(rawProvider)
  const model = safeDecode(rawModel)
  let body
  try {
    body = await readJson(req)
  } catch {
    return openaiError(res, 400, 'invalid JSON body')
  }
  const llm = deps.getLlm()
  if (!llm) return openaiError(res, 503, 'DSH LLM service is unavailable')
  const mapped = toDshMessages(body.messages)
  if (mapped.messages.length === 0) return openaiError(res, 400, 'no chat messages')
  const base = {
    provider,
    model,
    temperature: typeof body.temperature === 'number' ? body.temperature : 0,
    maxTokens: Math.max(16384, Number.isFinite(Number(body.max_tokens)) ? Number(body.max_tokens) : 2048),
  }
  const batch = extractJsonItems(extractPromptText(body.messages))
  try {
    if (!batch) {
      const plain = await runGeneration(llm, { ...base, messages: mapped.messages, system: mapped.system || undefined })
      return completionPayload(res, model, plain.text, finishReason(plain.finish))
    }
    return await translateWithTool(deps, res, { llm, provider, model, base, mapped, batch })
  } catch (error) {
    return openaiError(res, 502, String(error?.message || error))
  }
}

/** One model call with thinking disabled, plus one larger-budget retry on an empty answer. */
async function runGeneration(llm, options) {
  let result
  try {
    result = await collectStream(llm, { ...options, reasoningEffort: 'off' })
  } catch (error) {
    // Channels that do not accept an explicit reasoning effort still answer.
    const msg = String(error?.message || error)
    if (
      !/reasoning|effort|unsupported|not support|invalid/i.test(msg) ||
      (!/reasoning|effort|thinking/i.test(msg) && /image|media|mime|schema|tool|content/i.test(msg))
    ) {
      throw error
    }
    result = await collectStream(llm, options)
  }
  if (!result.toolCalls.length && !String(result.text || '').trim() && isTokenLimit(result.finish)) {
    const bigger = { ...options, maxTokens: Math.min(65536, Math.max((options.maxTokens || 16384) * 2, 32768)) }
    result = await collectStream(llm, { ...bigger, reasoningEffort: 'off' }).catch(() => result)
  }
  return result
}

const TRANSLATION_TOOL = {
  name: 'submit_translations',
  description: '提交本批次全部段落的译文。items 的数量必须与输入一致，id 必须与输入的 id 一一对应。',
  parameters: {
    type: 'object',
    additionalProperties: false,
    required: ['items'],
    properties: {
      items: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['id', 'output'],
          properties: {
            id: { type: ['integer', 'string'] },
            output: { type: 'string' },
          },
        },
      },
    },
  },
}

const TOOL_SYSTEM_NOTE =
  '你是翻译引擎。必须调用 submit_translations 工具提交本批全部段落的译文，不要直接输出正文。items 的数量与顺序必须与输入一致，id 必须与输入一一对应，output 只放译文。'

/**
 * Drive one batch of BabelDOC paragraphs through the tool-calling protocol.
 * A wrong tool submission comes back as an isError tool result so the model
 * can re-plan; three failed rounds reject the request instead of guessing.
 */
async function translateWithTool(deps, res, { llm, provider, model, base, mapped, batch }) {
  const expectedIds = batch.map((item) => item.id)
  const messages = mapped.messages.map((message) => ({ ...message }))
  const system = mapped.system ? mapped.system + '\n\n' + TOOL_SYSTEM_NOTE : TOOL_SYSTEM_NOTE
  let lastError = '模型没有调用 submit_translations'
  for (let round = 1; round <= 3; round += 1) {
    const result = await runGeneration(llm, {
      provider,
      model,
      messages,
      system,
      tools: [TRANSLATION_TOOL],
      temperature: 0,
      maxTokens: base.maxTokens,
    })
    const call = result.toolCalls.find((item) => item.name === TRANSLATION_TOOL.name) || result.toolCalls[0]
    if (!call) {
      const text = String(result.text || '').trim()
      lastError = '模型没有调用 submit_translations' + (text ? '（而是输出了文本）' : '')
      if (text) messages.push(await assistantTextMessage(provider, model, text))
      messages.push({
        id: 'babeldoc-user-' + round + '-' + randomUUID(),
        role: 'user',
        content: [
          { type: 'text', text: '请调用 submit_translations 工具，按输入数量与 id 提交全部译文，不要直接回复文本。' },
        ],
      })
      await debugBridge(deps, { kind: 'tool-missing', round, textChars: text.length, finish: result.finish || null })
      continue
    }
    let parsed
    try {
      parsed = JSON.parse(call.arguments)
    } catch (error) {
      lastError = '工具参数不是合法 JSON：' + String(error?.message || error)
      messages.push(await assistantToolCallMessage(provider, model, call))
      messages.push(await toolErrorMessage(call.id, lastError))
      await debugBridge(deps, { kind: 'tool-bad-json', round, error: lastError })
      continue
    }
    const verdict = validateSubmission(parsed, expectedIds)
    if (verdict.ok) {
      return completionPayload(res, model, JSON.stringify(verdict.items), 'stop')
    }
    lastError = verdict.error
    messages.push(await assistantToolCallMessage(provider, model, call))
    messages.push(await toolErrorMessage(call.id, verdict.error))
    await debugBridge(deps, { kind: 'tool-invalid', round, error: verdict.error })
  }
  throw new Error('submit_translations 连续 3 轮未成功：' + lastError)
}

function validateSubmission(parsed, expectedIds) {
  const items = Array.isArray(parsed?.items) ? parsed.items : Array.isArray(parsed) ? parsed : null
  if (!items) return { ok: false, error: '工具参数缺少 items 数组' }
  if (items.length !== expectedIds.length) {
    return { ok: false, error: 'items 数量不匹配：期望 ' + expectedIds.length + ' 项，实际 ' + items.length + ' 项' }
  }
  const wanted = new Set(expectedIds.map((id) => String(id)))
  const outputs = new Map()
  for (const item of items) {
    if (!item || typeof item !== 'object') return { ok: false, error: 'items 中包含非对象元素' }
    const id = String(item.id)
    if (!wanted.has(id)) return { ok: false, error: '出现未知 id：' + id }
    if (outputs.has(id)) return { ok: false, error: 'id 重复：' + id }
    if (typeof item.output !== 'string') return { ok: false, error: 'id ' + id + ' 的 output 不是字符串' }
    outputs.set(id, item.output)
  }
  const ordered = expectedIds.map((id) => ({ id, output: outputs.get(String(id)) }))
  return { ok: true, items: ordered }
}

let messageFactories = null

/** Reuse DSH's own message constructors when the installed package is reachable. */
async function loadMessageFactories() {
  if (messageFactories) return messageFactories
  messageFactories = {}
  try {
    const installDir = process.env.DSH_INSTALL_DIR
    if (!installDir) throw new Error('DSH_INSTALL_DIR is not set')
    const file = path.join(installDir, '..', 'dsh-llm', 'lib', 'message.js')
    const mod = await import(pathToFileURL(file).href)
    if (typeof mod.createAssistantMessage === 'function' && typeof mod.createToolResultMessage === 'function') {
      messageFactories = {
        createAssistantMessage: mod.createAssistantMessage,
        createToolResultMessage: mod.createToolResultMessage,
      }
    }
  } catch (error) {
    /* plain message objects below remain valid for adapters */
  }
  return messageFactories
}

async function assistantTextMessage(provider, model, text) {
  const content = [{ type: 'text', text }]
  const factories = await loadMessageFactories()
  if (factories.createAssistantMessage)
    return factories.createAssistantMessage({ content, source: { provider, model } })
  return { id: 'babeldoc-' + randomUUID(), role: 'assistant', source: { kind: 'model', provider, model }, content }
}

async function assistantToolCallMessage(provider, model, call) {
  const content = [{ type: 'tool-call', id: call.id, name: call.name, arguments: call.arguments }]
  const factories = await loadMessageFactories()
  if (factories.createAssistantMessage)
    return factories.createAssistantMessage({ content, source: { provider, model } })
  return { id: 'babeldoc-' + randomUUID(), role: 'assistant', source: { kind: 'model', provider, model }, content }
}

async function toolErrorMessage(callId, text) {
  const content = [{ type: 'text', text }]
  const factories = await loadMessageFactories()
  if (factories.createToolResultMessage) return factories.createToolResultMessage({ callId, content, isError: true })
  return {
    id: 'babeldoc-' + randomUUID(),
    role: 'tool',
    source: { kind: 'tool', callId },
    toolCallId: callId,
    isError: true,
    content,
  }
}

function isTokenLimit(finish) {
  const kind = finish && typeof finish === 'object' ? finish.kind : finish
  return /max[-_]?tokens|length/i.test(String(kind || ''))
}

async function debugBridge(deps, record) {
  try {
    const dir = path.join(deps.dataDir, 'logs')
    await mkdir(dir, { recursive: true })
    await appendFile(
      path.join(dir, 'bridge-debug.log'),
      JSON.stringify({ at: new Date().toISOString(), ...record }) + '\n',
      'utf8',
    )
  } catch (error) {
    /* debug only */
  }
}

/** @type {Array<[RegExp, string]>} 顺序敏感：先匹配到的提示优先 */
const MODEL_ERROR_HINTS = [
  [/insufficient|balance|quota|402|欠费|余额/i, '模型额度不足（账户欠费或余额耗尽）'],
  [/unauthor|401|invalid api key|invalid.{0,8}key|鉴权/i, '模型鉴权失败（Key 无效或无权限）'],
  [/timeout|timed out|ETIMEDOUT|ECONNREFUSED|ENOTFOUND|fetch failed|network/i, '模型连接失败（网络超时或不可达）'],
]

function friendlyModelError(message) {
  const text = String(message || '')
  for (const [pattern, hint] of MODEL_ERROR_HINTS) {
    if (pattern.test(text)) return hint + '：' + text
  }
  return '模型调用失败：' + text
}

/** Fail fast with a readable reason before a whole job burns through retries. */
async function probeModel(deps, cfg) {
  const llm = deps.getLlm()
  if (!llm) throw httpError(503, 'DSH 模型服务不可用（当前 profile 没有 LLM 服务）', 'MODEL_UNAVAILABLE')
  const options = {
    provider: cfg.provider,
    model: cfg.model,
    messages: [{ id: 'babeldoc-probe', role: 'user', content: [{ type: 'text', text: 'ping' }] }],
    maxTokens: 8,
    temperature: 0,
  }
  try {
    await drainStream(llm, { ...options, reasoningEffort: 'off' })
  } catch (error) {
    const message = String(error?.message || error)
    if (!/reasoning|effort|unsupported|not support|invalid/i.test(message)) {
      throw httpError(502, friendlyModelError(message), 'MODEL_UNAVAILABLE')
    }
    try {
      await drainStream(llm, options)
    } catch (retryError) {
      throw httpError(502, friendlyModelError(String(retryError?.message || retryError)), 'MODEL_UNAVAILABLE')
    }
  }
}

async function drainStream(llm, options) {
  for await (const chunk of llm.stream(options)) {
    if (chunk?.type === 'finish') {
      const reason = chunk.reason
      const kind = reason && typeof reason === 'object' ? reason.kind : reason
      if (kind === 'error' || kind === 'aborted') {
        const failure = reason && typeof reason === 'object' ? reason.failure : undefined
        throw new Error('DSH model call failed: ' + JSON.stringify(failure || kind))
      }
    }
  }
}

/**
 * BabelDOC's batch prompt ends with a JSON array of `{id, input, ...}` and
 * expects `[{id, output}]` back. A free machine translator cannot follow that
 * instruction, so the bridge extracts the array and rebuilds the answer.
 */
function extractJsonItems(text) {
  const marker = text.indexOf('## Here is the input:')
  const payload = marker >= 0 ? text.slice(marker + '## Here is the input:'.length) : text
  const start = payload.indexOf('[')
  const end = payload.lastIndexOf(']')
  if (start < 0 || end <= start) return null
  try {
    const parsed = JSON.parse(payload.slice(start, end + 1))
    if (Array.isArray(parsed) && parsed.length > 0 && parsed.every((item) => item && typeof item.input === 'string')) {
      return parsed
    }
  } catch {
    /* not the batch shape */
  }
  return null
}

function extractPromptText(messages) {
  const list = Array.isArray(messages) ? messages : []
  for (let index = list.length - 1; index >= 0; index -= 1) {
    const message = list[index]
    if (message?.role !== 'user') continue
    const content = message.content
    const text =
      typeof content === 'string'
        ? content
        : Array.isArray(content)
          ? content.map((part) => (typeof part === 'string' ? part : part?.text || '')).join('')
          : ''
    const marker = text.indexOf('Input:\n\n')
    return marker >= 0 ? text.slice(marker + 8) : text
  }
  return ''
}

function completionPayload(res, model, text, finish) {
  return json(res, 200, {
    id: 'chatcmpl-' + Date.now().toString(36),
    object: 'chat.completion',
    created: Math.floor(Date.now() / 1000),
    model,
    choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: finish }],
    usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
  })
}

/** Run one DSH model call and collect visible text plus any tool calls. */
async function collectStream(llm, options) {
  let text = ''
  let finish = null
  const toolCalls = new Map()
  for await (const chunk of llm.stream(options)) {
    if (chunk?.type === 'text-delta') {
      text += chunk.text || ''
      continue
    }
    if (chunk?.type === 'tool-call-delta') {
      const key = chunk.id || 'call-' + (chunk.index ?? toolCalls.size)
      let entry = toolCalls.get(key)
      if (!entry) {
        entry = { id: chunk.id || key, name: '', arguments: '' }
        toolCalls.set(key, entry)
      }
      if (chunk.name) entry.name = chunk.name
      entry.arguments += chunk.argumentsDelta || ''
      continue
    }
    if (chunk?.type === 'finish') {
      finish = chunk.reason
      const kind = finish && typeof finish === 'object' ? finish.kind : finish
      if (kind === 'error' || kind === 'aborted') {
        const failure = finish && typeof finish === 'object' ? finish.failure : undefined
        throw new Error('DSH model call failed: ' + JSON.stringify(failure || kind))
      }
    }
  }
  return { text, finish, toolCalls: [...toolCalls.values()] }
}

function toDshMessages(messages) {
  const system = []
  const mapped = []
  let index = 0
  for (const message of Array.isArray(messages) ? messages : []) {
    const content = message?.content
    const text =
      typeof content === 'string'
        ? content
        : Array.isArray(content)
          ? content.map((part) => (typeof part === 'string' ? part : part?.text || '')).join('')
          : ''
    if (!text.trim()) continue
    if (message.role === 'system') {
      system.push(text)
      continue
    }
    mapped.push({
      id: 'babeldoc-llm-' + (index += 1),
      role: message.role === 'assistant' ? 'assistant' : 'user',
      content: [{ type: 'text', text }],
      source: { kind: 'user' },
    })
  }
  return { messages: mapped, system: system.join('\n\n') }
}

function finishReason(reason) {
  const kind = reason && typeof reason === 'object' ? reason.kind : reason
  if (kind === 'length') return 'length'
  if (kind === 'tool-calls' || kind === 'tool_calls') return 'tool_calls'
  return 'stop'
}

function safeDecode(value) {
  try {
    return decodeURIComponent(String(value || ''))
  } catch {
    return String(value || '')
  }
}

function openaiError(res, status, message) {
  return json(res, status, { error: { message, type: 'invalid_request_error', code: status } })
}

async function diagnose(deps) {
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
  return {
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
  }
}

async function listModels(deps) {
  const llm = deps.getLlm()
  if (!llm) return { ok: true, providers: [] }
  try {
    const rawList = llm.listProviders() || []
    const providers = await Promise.all(
      rawList.map(async (raw) => {
        const id = String(raw?.id || raw?.name || raw)
        const label = String(raw?.name || raw?.id || raw)
        try {
          const models = await llm.listModels(id)
          return {
            provider: id,
            label,
            models: (models || []).map((model) => ({
              id: String(model?.id || model),
              label: String(model?.label || model?.displayName || model?.name || model?.id || model),
            })),
          }
        } catch (error) {
          // Keep the route visible even when discovery fails, so the model id
          // can still be typed by hand.
          return { provider: id, label, models: [], error: String(error?.message || error) }
        }
      }),
    )
    return { ok: true, providers }
  } catch {
    /* no llm service */
    return { ok: true, providers: [] }
  }
}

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

/** Ask the selected model for the document language; script ratios are only a fallback. */
async function detectSourceLanguage(deps, cfg, doc) {
  let sample = ''
  try {
    const texts = await deps.store.extractText(doc.id, [1, 2, 3])
    sample = Object.values(texts || {})
      .join('\n')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 2000)
  } catch (error) {
    /* text extraction is best effort */
  }
  if (!sample) return 'en'
  const llm = cfg.source === 'dsh' ? deps.getLlm() : null
  if (llm) {
    try {
      const result = await collectStream(llm, {
        provider: cfg.provider,
        model: cfg.model,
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
    } catch (error) {
      /* fall back to script detection */
    }
  }
  return detectLanguageByScript(sample)
}

function detectLanguageByScript(text) {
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

function translationConfig(deps, body) {
  const provider = String(body.provider || '').trim()
  const model = String(body.model || '').trim()
  if (!provider || !model) throw httpError(400, '请先选择 DSH 模型')
  const origin = deps.getOrigin?.()
  if (!origin) throw httpError(503, 'Web 服务不可用，无法桥接 DSH 模型')
  return {
    source: 'dsh',
    provider,
    baseUrl:
      origin.replace(/\/$/, '') +
      '/babeldoc/api/llm/' +
      encodeURIComponent(provider) +
      '/' +
      encodeURIComponent(model) +
      '/v1',
    apiKey: 'dsh-babeldoc',
    model,
    langIn: String(body.langIn || 'en'),
    langOut: String(body.langOut || 'zh'),
    customPrompt: String(body.customPrompt || ''),
    qps: positiveInt(body.qps, deps.config.qps),
    batchSize: positiveInt(body.batchSize, deps.config.batchSize),
    parallel: positiveInt(body.parallel, deps.config.parallel),
  }
}

async function resolvePages(deps, id, requested, lang, force = false) {
  const doc = await deps.store.getDocument(id)
  if (!doc) throw httpError(404, '文档不存在')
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

function parseDataUrlImage(raw, name) {
  if (typeof raw !== 'string') return null
  const match = /^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/i.exec(raw.trim())
  if (!match) return null
  const mediaType = match[1].toLowerCase()
  const ext =
    mediaType === 'image/jpeg'
      ? '.jpg'
      : mediaType === 'image/webp'
        ? '.webp'
        : mediaType === 'image/gif'
          ? '.gif'
          : '.png'
  return {
    mediaType,
    data: match[2],
    name: (name || 'region') + ext,
  }
}

async function checkModelSupportsImage(llm, provider, model) {
  try {
    if (typeof llm.resolveModel === 'function') {
      const info = await llm.resolveModel(provider, model)
      const modalities = info?.inputModalities || info?.modelInfo?.inputModalities
      if (Array.isArray(modalities)) {
        return { known: true, supported: modalities.includes('image'), modalities }
      }
    }
  } catch {
    /* capability metadata is best effort */
  }
  return { known: false, supported: true, modalities: null }
}

/**
 * @param {any} deps
 * @param {any} llm
 * @param {{
 *   provider: string,
 *   model: string,
 *   system: string,
 *   promptText: string,
 *   images: any[],
 *   tools?: any[],
 *   temperature?: number,
 *   maxTokens?: number,
 * }} options
 */
async function runVisionGeneration(
  deps,
  llm,
  { provider, model, system, promptText, images, tools, temperature = 0.1, maxTokens = 2048 },
) {
  const started = Date.now()
  const validImages = (images || []).filter(Boolean)
  if (validImages.length === 0) return { ok: false, error: 'no images' }

  const attachments = deps.getAttachments?.()
  if (!attachments || typeof attachments.saveImage !== 'function') {
    const error = 'DSH attachments 服务未挂载，无法发送图片附件'
    await debugBridge(deps, { kind: 'vision-fallback', provider, model, error, elapsedMs: Date.now() - started })
    return { ok: false, error }
  }

  const cap = await checkModelSupportsImage(llm, provider, model)
  if (cap.known && !cap.supported) {
    const error = `当前模型元数据声明仅支持 [${cap.modalities.join(', ')}]，不含 image 输入`
    await debugBridge(deps, { kind: 'vision-fallback', provider, model, error, elapsedMs: Date.now() - started })
    return { ok: false, error }
  }

  try {
    const tSave = Date.now()
    const refs = await Promise.all(
      validImages.map((img, index) =>
        attachments.saveImage({
          data: Buffer.from(img.data, 'base64'),
          mediaType: img.mediaType,
          name: img.name || `babeldoc-region-${index + 1}.png`,
        }),
      ),
    )
    const saveMs = Date.now() - tSave

    // Official DSH ImageBlock contract (@deepseek-ai/dsh-llm/types): { type: 'image', attachment: ImageAttachmentRef }
    const content = [{ type: 'text', text: promptText }, ...refs.map((attachment) => ({ type: 'image', attachment }))]

    const tLlm = Date.now()
    const result = await runGeneration(llm, {
      provider,
      model,
      system,
      tools,
      messages: [{ id: 'babeldoc-vis-' + randomUUID(), role: 'user', content, source: { kind: 'user' } }],
      temperature,
      maxTokens,
    })
    const llmMs = Date.now() - tLlm
    const text = String(result.text || '').trim()
    if (text || (result.toolCalls && result.toolCalls.length > 0)) {
      await debugBridge(deps, {
        kind: 'vision-ok',
        provider,
        model,
        images: refs.length,
        saveMs,
        llmMs,
        elapsedMs: Date.now() - started,
        textLen: text.length,
        finish: finishReason(result.finish),
      })
      return { ok: true, result, format: 'dsh-attachment' }
    }
    const error = `模型未返回内容 (finish=${finishReason(result.finish)})`
    await debugBridge(deps, {
      kind: 'vision-fallback',
      provider,
      model,
      images: refs.length,
      saveMs,
      llmMs,
      elapsedMs: Date.now() - started,
      error,
    })
    return { ok: false, error }
  } catch (error) {
    const msg = String(error?.message || error).slice(0, 220)
    await debugBridge(deps, {
      kind: 'vision-fallback',
      provider,
      model,
      elapsedMs: Date.now() - started,
      error: msg,
    })
    return { ok: false, error: msg }
  }
}

async function retranslateRegion(deps, id, page, body) {
  const llm = deps.getLlm()
  if (!llm) throw httpError(503, 'DSH 模型服务不可用')
  const provider = String(body.provider || '').trim()
  const model = String(body.model || '').trim()
  if (!provider || !model) throw httpError(400, '请先在设置里选择翻译模型')
  const langOut = String(body.langOut || 'zh').trim()
  const hint = String(body.hint || '').trim()
  let sourceText = ''
  let spatial = []
  if (Array.isArray(body.rect) && body.rect.length === 4) {
    try {
      const extracted = await deps.store.extractRegionText(id, page, body.rect)
      sourceText = extracted.text || ''
      spatial = extracted.spatial || []
    } catch {
      /* extraction is best effort */
    }
  }
  const origImg = parseDataUrlImage(body.origImage, `p${page}-orig`)
  const transImg = parseDataUrlImage(body.transImage, `p${page}-trans`)
  const system =
    '你是专业 PDF 局部排版修补译者。只输出可直接填入该选框区域的最终译文纯文本，不要加引号、Markdown、解释或前后缀。严格保持原文从左到右、从上到下的等式与符号顺序（不要调换等号左右位置），译文简洁准确以便完整放入原框。'

  const basePrompt = [
    `目标语言：${langOut}`,
    sourceText ? `按视觉阅读序（从上到下、从左到右）提取的框内原文：\n${sourceText}` : '',
    spatial.length ? `各词在选框内的相对坐标 (x,y)（0.00 为左/上，1.00 为右/下）：\n${spatial.join('\n')}` : '',
    hint ? `用户补充要求：${hint}` : '',
  ]
    .filter(Boolean)
    .join('\n\n')

  let visionError = ''
  if (origImg) {
    const promptText =
      '下面第 1 张图是原文 PDF 框选区域的截图' +
      (transImg ? '，第 2 张图是当前译文对应区域（可能存在错译、语序倒置或排版溢出）' : '') +
      '。请以图片中的实际空间排布为准（严格保持等号左右和公式符号顺序），给出精准、简洁、适合放回该框的译文。\n\n' +
      basePrompt
    const vis = await runVisionGeneration(deps, llm, {
      provider,
      model,
      system,
      promptText,
      images: [origImg, transImg],
      temperature: 0.1,
      maxTokens: 2048,
    })
    if (vis.ok) {
      return {
        ok: true,
        text: String(vis.result.text || '').trim(),
        sourceText,
        usedVision: true,
        imageFormat: vis.format,
      }
    }
    visionError = vis.error || ''
  }

  // Fallback to text-only translation (now sorted by visual x,y coordinates).
  if (!sourceText && !hint) {
    throw httpError(
      400,
      '当前模型识图未成功，且框内未提取到原文文字；请手动输入译文' + (visionError ? '（' + visionError + '）' : ''),
    )
  }
  const plain = await runGeneration(llm, {
    provider,
    model,
    system,
    messages: [
      {
        id: 'babeldoc-region-t-' + randomUUID(),
        role: 'user',
        content: [
          {
            type: 'text',
            text: '请结合视觉阅读顺序与相对坐标，严格保留公式和等号左右位置，翻译下面区域内容：\n\n' + basePrompt,
          },
        ],
        source: { kind: 'user' },
      },
    ],
    temperature: 0.1,
    maxTokens: 2048,
  })
  const out = String(plain.text || '').trim()
  if (!out) throw httpError(502, '模型未返回译文，请重试或手动输入')
  return { ok: true, text: out, sourceText, usedVision: false, visionError }
}

async function servePdfjsAsset(req, res, parts) {
  if (!PDFJS_ROOT || parts.length < 2 || !PDFJS_ALLOWED_DIRS.has(parts[0])) {
    return json(res, 404, { ok: false, error: 'pdfjs asset not found' })
  }
  const clean = parts.map((segment) => safeDecode(segment))
  if (
    clean.some(
      (segment) => !segment || segment === '.' || segment === '..' || segment.includes('/') || segment.includes('\\'),
    )
  ) {
    return json(res, 400, { ok: false, error: 'invalid asset path' })
  }
  const file = path.resolve(PDFJS_ROOT, ...clean)
  if (!file.startsWith(PDFJS_ROOT + path.sep)) {
    return json(res, 403, { ok: false, error: 'forbidden' })
  }
  let info
  try {
    info = await stat(file)
    if (!info.isFile()) return json(res, 404, { ok: false, error: 'not found' })
  } catch {
    return json(res, 404, { ok: false, error: 'not found' })
  }
  const mime = STATIC_MIME[path.extname(file).toLowerCase()] || 'application/octet-stream'
  return streamFileWithRange(req, res, file, info.size, mime, { 'access-control-allow-origin': '*' })
}

function streamFileWithRange(req, res, file, size, contentType, extraHeaders) {
  const range = typeof req.headers.range === 'string' ? req.headers.range.trim() : ''
  const baseHeaders = {
    'content-type': contentType,
    'accept-ranges': 'bytes',
    'cache-control': 'public, max-age=31536000, immutable',
    ...(extraHeaders || {}),
  }
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/i.exec(range)
    if (!match) {
      res.writeHead(416, { 'content-range': `bytes */${size}` })
      res.end()
      return
    }
    let start = match[1] ? Number.parseInt(match[1], 10) : NaN
    let end = match[2] ? Number.parseInt(match[2], 10) : NaN
    if (Number.isNaN(start)) {
      const suffix = end
      start = Math.max(0, size - suffix)
      end = size - 1
    } else if (Number.isNaN(end) || end >= size) {
      end = size - 1
    }
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start > end || start >= size) {
      res.writeHead(416, { 'content-range': `bytes */${size}` })
      res.end()
      return
    }
    const length = end - start + 1
    res.writeHead(206, {
      ...baseHeaders,
      'content-range': `bytes ${start}-${end}/${size}`,
      'content-length': String(length),
    })
    if (req.method === 'HEAD') {
      res.end()
      return
    }
    const stream = createReadStream(file, { start, end })
    res.on('close', () => stream.destroy())
    stream.pipe(res)
    return
  }
  res.writeHead(200, {
    ...baseHeaders,
    'content-length': String(size),
  })
  if (req.method === 'HEAD') {
    res.end()
    return
  }
  const stream = createReadStream(file)
  res.on('close', () => stream.destroy())
  stream.pipe(res)
}

function sameOrigin(req) {
  const origin = req.headers.origin
  if (origin === undefined || origin === '') return true
  let host
  try {
    host = new URL(origin).host
  } catch {
    return false
  }
  return String(req.headers.host || '').toLowerCase() === host.toLowerCase()
}

function decodeName(raw) {
  if (typeof raw !== 'string' || raw === '') return ''
  try {
    return decodeURIComponent(raw)
  } catch {
    return raw
  }
}

function readJson(req) {
  return readBody(req, JSON_LIMIT).then((buffer) => {
    if (!buffer.length) return {}
    return JSON.parse(buffer.toString('utf8'))
  })
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) {
        reject(httpError(413, '请求体过大'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

function json(res, status, body) {
  const text = JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': String(Buffer.byteLength(text)),
  })
  res.end(text)
}

/**
 * 带上 HTTP 状态与业务码的错误。api 层唯一一处把 Error 映射成状态码，
 * 所以这里把附加字段的类型显式写出来，避免各处自行拼装。
 *
 * @param {number} status
 * @param {string} message
 * @param {string} [code]
 * @returns {Error & { status: number, code?: string }}
 */
function httpError(status, message, code) {
  const error = /** @type {Error & { status: number, code?: string }} */ (new Error(message))
  error.status = status
  if (code) error.code = code
  return error
}

function positiveInt(value, fallback) {
  const parsed = Number.parseInt(value, 10)
  return Number.isFinite(parsed) && parsed > 0 ? Math.min(parsed, 16) : fallback
}
