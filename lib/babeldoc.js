/**
 * BabelDOC CLI 适配层。
 *
 * 这里只关心「怎么调用 BabelDOC、怎么读它的输出」：拼命令行参数、找产出的
 * mono PDF、判定是否整批回退、把进度流压成一行。任务排队、并发、重试由 jobs.js 负责。
 */

import { readdir, stat } from 'node:fs/promises'
import path from 'node:path'

import { AppError, ERROR_CODES } from './errors.js'

/**
 * 组装 BabelDOC 的命令行参数。
 *
 * @param {string} input 原文 PDF
 * @param {string} output 每批的临时输出目录
 * @param {number[]} pages 本批页码（1-based）
 * @param {any} cfg 翻译配置（provider / model / baseUrl / qps / customPrompt ...）
 * @returns {string[]}
 */
export function buildBabeldocArgs(input, output, pages, cfg) {
  const args = [
    '--files',
    input,
    '--output',
    output,
    '--openai',
    '--openai-model',
    cfg.model,
    '--openai-base-url',
    cfg.baseUrl,
    '--openai-api-key',
    cfg.apiKey,
    '--lang-in',
    cfg.langIn || 'en',
    '--lang-out',
    cfg.langOut || 'zh',
    '--skip-scanned-detection',
    '--no-auto-extract-glossary',
    '--watermark-output-mode',
    'no_watermark',
    '--no-dual',
    '--qps',
    String(cfg.qps || 8),
    '--openai-thinking',
    'disabled',
    '--split-short-lines',
    '--pages',
    pages.join(','),
    '--only-include-translated-page',
  ]
  if (cfg.customPrompt) args.push('--custom-system-prompt', cfg.customPrompt)
  return args
}

/**
 * 在一批输出目录里找 BabelDOC 生成的 PDF。
 * 优先带 `.no_watermark.` 的版本，其次按修改时间取最新。
 *
 * @param {string} dir
 * @returns {Promise<string | null>}
 */
export async function findMonoOutput(dir) {
  const entries = await readdir(dir).catch(() => [])
  const files = []
  for (const name of entries) {
    if (!name.toLowerCase().endsWith('.pdf')) continue
    const target = path.join(dir, name)
    try {
      const info = await stat(target)
      if (info.size > 0) files.push({ name, target, mtime: info.mtimeMs })
    } catch {
      /* ignore */
    }
  }
  files.sort((a, b) => {
    const am = a.name.includes('.no_watermark.') ? 1 : 0
    const bm = b.name.includes('.no_watermark.') ? 1 : 0
    if (am !== bm) return bm - am
    return b.mtime - a.mtime
  })
  return files.length ? files[0].target : null
}

/**
 * ANSI 转义序列。BabelDOC 和 tqdm 会往 stderr/stdout 打颜色与进度控制字符，
 * 这些序列必须包含 ESC(\x1b)/BEL(\x07) 这类控制字符，才能被正则匹配到，
 * 所以这里显式关闭 no-control-regex。
 */
// eslint-disable-next-line no-control-regex -- CSI: ESC [ ... 终止字母
const ANSI_CSI = /\x1b\[[0-9;?]*[A-Za-z]/g
// eslint-disable-next-line no-control-regex -- OSC: ESC ] ... BEL
const ANSI_OSC = /\x1b\][^\x07]*\x07/g

/** 去掉子进程输出里的 ANSI 控制序列。 */
function stripAnsi(text) {
  return String(text || '')
    .replace(ANSI_CSI, '')
    .replace(ANSI_OSC, '')
}

/**
 * BabelDOC 在模型失败时会回退原文，于是一个坏端点也会「成功」产出没变的 PDF。
 * 整批都回退时当成失败抛出，让 UI 显示真实原因；部分回退带 FALLBACK 码，交给上层重试。
 *
 * @param {{ stdout?: string, stderr?: string }} run
 */
export function assertBabeldocTranslated(run) {
  const text = String(run.stderr || '') + '\n' + String(run.stdout || '')
  const clean = stripAnsi(text).replace(/\s+/g, ' ')
  const matches = [...clean.matchAll(/Total:\s*(\d+),\s*Successful:\s*(\d+),\s*Fallback:\s*(\d+)/g)]
  if (matches.length === 0) return
  const last = matches[matches.length - 1]
  const total = Number(last[1])
  const successful = Number(last[2])
  const fallback = Number(last[3])
  if (total <= 0) return
  // 页码、与原文一致的段落也会被算作 fallback；只有 API/翻译失败的部分值得重试。
  const compact = clean.replace(/\s+/g, '')
  const contentFallbacks = (
    compact.match(/Translationresultisthesameasinput|TranslationresultistoolongortooShort/gi) || []
  ).length
  const apiFallbacks = Math.max(0, fallback - contentFallbacks)
  if (successful === 0 && apiFallbacks > 0) {
    throw new Error('BabelDOC 没有成功翻译任何段落，请检查模型 API（额度 / 地址 / Key / 模型名）')
  }
  if (apiFallbacks > 0) {
    throw new AppError('有 ' + apiFallbacks + '/' + total + ' 个段落翻译失败', { code: ERROR_CODES.FALLBACK })
  }
}

/** 把 BabelDOC 的进度流压成一行，供面板的 detail 显示。 */
export function summarizeProgress(text) {
  const clean = stripAnsi(text).replace(/\r/g, '\n')
  const lines = clean
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
  const dedup = []
  for (const line of lines) {
    if (dedup[dedup.length - 1] !== line) dedup.push(line)
  }
  return dedup.slice(-6).join(' · ').slice(-300) || '处理中…'
}
