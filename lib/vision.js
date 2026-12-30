/**
 * 区域重译：把框选区域的原文/译文截图交给视觉模型，失败时退回纯文本。
 *
 * 只负责「一次区域修补该怎么问模型」；框选几何、页面渲染与写回在 client 和
 * docs/patch_page.py 里。模型调用本身走 llm.js。
 */

import { randomUUID } from 'node:crypto'

import { ERROR_CODES, httpError } from './errors.js'
import { documentSessionId, finishReason, logModelEvent, runGeneration } from './llm.js'

/**
 * 解析 data URL 图片。只接受 png / jpeg / webp / gif。
 *
 * @param {unknown} raw
 * @param {string} name
 */
export function parseDataUrlImage(raw, name) {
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
 *   sessionId?: string,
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
  { provider, model, sessionId, system, promptText, images, tools, temperature = 0.1, maxTokens = 2048 },
) {
  const started = Date.now()
  const validImages = (images || []).filter(Boolean)
  if (validImages.length === 0) return { ok: false, error: 'no images' }

  const attachments = deps.getAttachments?.()
  if (!attachments || typeof attachments.saveImage !== 'function') {
    const error = 'DSH attachments 服务未挂载，无法发送图片附件'
    await logModelEvent(deps, { kind: 'vision-fallback', provider, model, error, elapsedMs: Date.now() - started })
    return { ok: false, error }
  }

  const cap = await checkModelSupportsImage(llm, provider, model)
  if (cap.known && !cap.supported) {
    const error = `当前模型元数据声明仅支持 [${cap.modalities.join(', ')}]，不含 image 输入`
    await logModelEvent(deps, { kind: 'vision-fallback', provider, model, error, elapsedMs: Date.now() - started })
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

    // 官方 DSH ImageBlock 契约（@deepseek-ai/dsh-llm/types）：{ type: 'image', attachment }
    const content = [{ type: 'text', text: promptText }, ...refs.map((attachment) => ({ type: 'image', attachment }))]

    const tLlm = Date.now()
    const result = await runGeneration(llm, {
      provider,
      model,
      sessionId,
      system,
      tools,
      messages: [{ id: 'babeldoc-vis-' + randomUUID(), role: 'user', content, source: { kind: 'user' } }],
      temperature,
      maxTokens,
    })
    const llmMs = Date.now() - tLlm
    const text = String(result.text || '').trim()
    if (text || (result.toolCalls && result.toolCalls.length > 0)) {
      await logModelEvent(deps, {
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
    await logModelEvent(deps, {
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
    await logModelEvent(deps, {
      kind: 'vision-fallback',
      provider,
      model,
      elapsedMs: Date.now() - started,
      error: msg,
    })
    return { ok: false, error: msg }
  }
}

/**
 * 重译一个框选区域。有截图就走视觉模型，否则退回纯文本；两者都失败才报错。
 *
 * @param {any} deps
 * @param {string} id
 * @param {number} page
 * @param {any} body
 */
export async function retranslateRegion(deps, id, page, body) {
  const llm = deps.getLlm()
  if (!llm) throw httpError(503, 'DSH 模型服务不可用', ERROR_CODES.MODEL_UNAVAILABLE)
  const provider = String(body.provider || '').trim()
  const model = String(body.model || '').trim()
  if (!provider || !model) throw httpError(400, '请先在设置里选择翻译模型', ERROR_CODES.BAD_REQUEST)
  const langOut = String(body.langOut || 'zh').trim()
  const sessionId = documentSessionId(id, langOut)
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
      sessionId,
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

  // 退回纯文本翻译（原文已按视觉 x,y 排序）。
  if (!sourceText && !hint) {
    throw httpError(
      400,
      '当前模型识图未成功，且框内未提取到原文文字；请手动输入译文' + (visionError ? '（' + visionError + '）' : ''),
      ERROR_CODES.BAD_REQUEST,
    )
  }
  const plain = await runGeneration(llm, {
    provider,
    model,
    sessionId,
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
  if (!out) throw httpError(502, '模型未返回译文，请重试或手动输入', ERROR_CODES.MODEL_UNAVAILABLE)
  return { ok: true, text: out, sourceText, usedVision: false, visionError }
}
