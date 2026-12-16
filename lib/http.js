/**
 * HTTP 传输层：请求体读取、JSON 响应、同源校验、Range 流式文件。
 *
 * 这一层不认识 documents / jobs / 模型；只处理 Node 的 req/res。
 */

import { createReadStream } from 'node:fs'

import { ERROR_CODES, httpError } from './errors.js'

const JSON_LIMIT = 2 * 1024 * 1024

/**
 * @param {any} res
 * @param {number} status
 * @param {unknown} body
 */
export function json(res, status, body) {
  const text = JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': String(Buffer.byteLength(text)),
  })
  res.end(text)
}

/**
 * @param {any} req
 * @param {number} limit
 * @returns {Promise<Buffer>}
 */
export function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) {
        reject(httpError(413, '请求体过大', ERROR_CODES.PAYLOAD_TOO_LARGE))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

/**
 * @param {any} req
 * @param {number} [limit]
 * @returns {Promise<any>}
 */
export async function readJson(req, limit = JSON_LIMIT) {
  const buffer = await readBody(req, limit)
  if (!buffer.length) return {}
  try {
    return JSON.parse(buffer.toString('utf8'))
  } catch {
    throw httpError(400, '请求体不是合法 JSON', ERROR_CODES.INVALID_JSON)
  }
}

/** 写请求必须同源；GET/HEAD 不检查，和原实现保持一致。 */
export function sameOrigin(req) {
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

/** 解码 URI 段，解码失败时原样返回。 */
export function safeDecode(value) {
  try {
    return decodeURIComponent(String(value || ''))
  } catch {
    return String(value || '')
  }
}

/** 解码上传文件名（`x-file-name` 头）；空值返回空串。 */
export function decodeName(raw) {
  if (typeof raw !== 'string' || raw === '') return ''
  try {
    return decodeURIComponent(raw)
  } catch {
    return raw
  }
}

/**
 * 发送支持 HTTP Range 的文件流。
 *
 * @param {any} req
 * @param {any} res
 * @param {string} file
 * @param {number} size
 * @param {string} contentType
 * @param {Record<string, string>} [extraHeaders]
 * @param {{ cacheControl?: string }} [options]
 */
export function streamFileWithRange(req, res, file, size, contentType, extraHeaders, options = {}) {
  const range = typeof req.headers.range === 'string' ? req.headers.range.trim() : ''
  const baseHeaders = {
    'content-type': contentType,
    'accept-ranges': 'bytes',
    'cache-control': options.cacheControl ?? 'public, max-age=31536000, immutable',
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
