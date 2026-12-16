/**
 * pdf.js 静态资源服务：把 `pdfjs-dist` 的 build / cmaps / standard_fonts / wasm
 * 从插件自己的依赖目录同源托管（零 CDN）。
 */

import { createRequire } from 'node:module'
import { stat } from 'node:fs/promises'
import path from 'node:path'

import { json, safeDecode, streamFileWithRange } from './http.js'

const require = createRequire(import.meta.url)
const PDFJS_ROOT = resolvePdfjsRoot()
const ALLOWED_DIRS = new Set(['build', 'cmaps', 'standard_fonts', 'wasm'])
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

/**
 * @param {any} req
 * @param {any} res
 * @param {string[]} parts `/pdfjs/` 之后的路径段
 */
export async function servePdfjsAsset(req, res, parts) {
  if (!PDFJS_ROOT || parts.length < 2 || !ALLOWED_DIRS.has(parts[0])) {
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
