/**
 * DSH 模型适配层。
 *
 * 只负责和 `ctx.llm` 打交道：收集流式输出、跑一次生成、探测可用性、列模型、
 * 把底层错误翻成用户能看懂的话。它不认识 OpenAI 协议，也不碰 PDF。
 */

import { appendFile, mkdir } from 'node:fs/promises'
import path from 'node:path'

import { ERROR_CODES, httpError } from './errors.js'

/** 取 finish 的 kind（兼容字符串与对象两种形态）。 */
function finishKind(reason) {
  return reason && typeof reason === 'object' ? reason.kind : reason
}

export function finishReason(reason) {
  const kind = finishKind(reason)
  if (kind === 'length') return 'length'
  if (kind === 'tool-calls' || kind === 'tool_calls') return 'tool_calls'
  return 'stop'
}

export function isTokenLimit(finish) {
  return /max[-_]?tokens|length/i.test(String(finishKind(finish) || ''))
}

/**
 * 跑一次 DSH 模型调用，收集可见文本与工具调用。
 *
 * @param {any} llm
 * @param {any} options
 * @returns {Promise<{ text: string, finish: any, toolCalls: Array<{ id: string, name: string, arguments: string }> }>}
 */
export async function collectStream(llm, options) {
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
      const kind = finishKind(finish)
      if (kind === 'error' || kind === 'aborted') {
        const failure = finish && typeof finish === 'object' ? finish.failure : undefined
        throw new Error('DSH model call failed: ' + JSON.stringify(failure || kind))
      }
    }
  }
  return { text, finish, toolCalls: [...toolCalls.values()] }
}

/**
 * 一次模型调用：默认关闭思考；渠道不接受 reasoning 参数时自动去掉；
 * 输出被截断且为空时，用更大预算再试一次。
 *
 * @param {any} llm
 * @param {any} options
 */
export async function runGeneration(llm, options) {
  let result
  try {
    result = await collectStream(llm, { ...options, reasoningEffort: 'off' })
  } catch (error) {
    // 不支持显式 reasoning 的渠道仍然可以直接回答。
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

/** 只把流跑完，不收集内容；用于探测模型是否可用。 */
export async function drainStream(llm, options) {
  for await (const chunk of llm.stream(options)) {
    if (chunk?.type !== 'finish') continue
    const kind = finishKind(chunk.reason)
    if (kind === 'error' || kind === 'aborted') {
      const failure = chunk.reason && typeof chunk.reason === 'object' ? chunk.reason.failure : undefined
      throw new Error('DSH model call failed: ' + JSON.stringify(failure || kind))
    }
  }
}

/** @type {Array<[RegExp, string]>} 顺序敏感：先匹配到的提示优先 */
const MODEL_ERROR_HINTS = [
  [/insufficient|balance|quota|402|欠费|余额/i, '模型额度不足（账户欠费或余额耗尽）'],
  [/unauthor|401|invalid api key|invalid.{0,8}key|鉴权/i, '模型鉴权失败（Key 无效或无权限）'],
  [/timeout|timed out|ETIMEDOUT|ECONNREFUSED|ENOTFOUND|fetch failed|network/i, '模型连接失败（网络超时或不可达）'],
]

export function friendlyModelError(message) {
  const text = String(message || '')
  for (const [pattern, hint] of MODEL_ERROR_HINTS) {
    if (pattern.test(text)) return hint + '：' + text
  }
  return '模型调用失败：' + text
}

/** 在整批任务烧完重试之前，先用最小请求探一下模型是否可用。 */
export async function probeModel(llm, cfg) {
  if (!llm) throw httpError(503, 'DSH 模型服务不可用（当前 profile 没有 LLM 服务）', ERROR_CODES.MODEL_UNAVAILABLE)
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
      throw httpError(502, friendlyModelError(message), ERROR_CODES.MODEL_UNAVAILABLE)
    }
    try {
      await drainStream(llm, options)
    } catch (retryError) {
      throw httpError(502, friendlyModelError(String(retryError?.message || retryError)), ERROR_CODES.MODEL_UNAVAILABLE)
    }
  }
}

/** 列出 DSH 已配置的模型渠道与模型；单个渠道发现失败不影响其它渠道。 */
export async function listModels(llm) {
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
          // 发现失败也保留渠道，至少能手动填模型 id。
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

/**
 * 调试日志：桥接/视觉回退的诊断记录写到 `<dataDir>/logs/bridge-debug.log`。
 * 只做 best-effort，写失败不影响主流程。
 *
 * @param {{ dataDir: string }} deps
 * @param {Record<string, unknown>} record
 */
export async function logModelEvent(deps, record) {
  try {
    const dir = path.join(deps.dataDir, 'logs')
    await mkdir(dir, { recursive: true })
    await appendFile(
      path.join(dir, 'bridge-debug.log'),
      JSON.stringify({ at: new Date().toISOString(), ...record }) + '\n',
      'utf8',
    )
  } catch {
    /* debug only */
  }
}
