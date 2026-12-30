/**
 * OpenAI 兼容协议适配：BabelDOC 的 chat/completions 请求由内部模型桥
 * （`bridge-server.js`）接住，这里把请求转给 DSH 自己的 `ctx.llm.stream`。
 *
 * 批量翻译走 `submit_translations` 工具协议：模型必须按输入 id 提交全部译文，
 * 数量/ id / 字段不合法时以 isError 工具结果退回，最多 3 轮，不做文本格式兜底。
 */

import { randomUUID } from 'node:crypto'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { json, readJson, safeDecode } from './http.js'
import { finishReason, logModelEvent, resolveLlmSessionId, runGeneration } from './llm.js'

/**
 * @param {any} deps
 * @param {any} req
 * @param {any} res
 * @param {string} rawProvider
 * @param {string} rawModel
 * @param {string} rawSessionId
 */
export async function chatCompletion(deps, req, res, rawProvider, rawModel, rawSessionId) {
  const provider = safeDecode(rawProvider)
  const model = safeDecode(rawModel)
  const sessionId = resolveLlmSessionId(safeDecode(rawSessionId), '')
  if (!sessionId) return openaiError(res, 400, 'missing session id')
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
    sessionId,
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
 * 驱动一批 BabelDOC 段落走工具调用协议。
 * 提交不合法时用 isError 工具结果让模型重新规划；连续 3 轮失败则拒绝请求。
 *
 * @param {any} deps
 * @param {any} res
 * @param {{ llm: any, provider: string, model: string, base: any, mapped: any, batch: any[] }} context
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
      sessionId: base.sessionId,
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
      await logModelEvent(deps, { kind: 'tool-missing', round, textChars: text.length, finish: result.finish || null })
      continue
    }
    let parsed
    try {
      parsed = JSON.parse(call.arguments)
    } catch (error) {
      lastError = '工具参数不是合法 JSON：' + String(error?.message || error)
      messages.push(await assistantToolCallMessage(provider, model, call))
      messages.push(await toolErrorMessage(call.id, lastError))
      await logModelEvent(deps, { kind: 'tool-bad-json', round, error: lastError })
      continue
    }
    const verdict = validateSubmission(parsed, expectedIds)
    if (verdict.ok) {
      return completionPayload(res, model, JSON.stringify(verdict.items), 'stop')
    }
    lastError = verdict.error
    messages.push(await assistantToolCallMessage(provider, model, call))
    messages.push(await toolErrorMessage(call.id, verdict.error))
    await logModelEvent(deps, { kind: 'tool-invalid', round, error: verdict.error })
  }
  throw new Error('submit_translations 连续 3 轮未成功：' + lastError)
}

/**
 * 校验模型提交的 items：数量、id 齐全且不重复、output 是字符串，最后按输入顺序重排。
 *
 * @param {any} parsed
 * @param {any[]} expectedIds
 */
export function validateSubmission(parsed, expectedIds) {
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

/** 能拿到 DSH 安装包时复用它的消息构造器；拿不到就退回普通对象。 */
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
  } catch {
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

/**
 * BabelDOC 的批量 prompt 末尾是一个 `{id, input, ...}` 的 JSON 数组，
 * 它期望返回 `[{id, output}]`。自由文本模型未必照做，这里把数组抽出来并重建回答。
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

function openaiError(res, status, message) {
  return json(res, status, { error: { message, type: 'invalid_request_error', code: status } })
}
