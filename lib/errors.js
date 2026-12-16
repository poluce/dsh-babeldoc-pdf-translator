/**
 * Host 侧唯一的错误模型。
 *
 * 其它模块（docs / jobs / llm / vision / translate）只管抛出携带状态与业务码的
 * AppError；api 层只在最外层统一把它映射成 HTTP 响应，不再靠错误文案做控制流。
 */

export const ERROR_CODES = Object.freeze({
  ENV_NOT_READY: 'ENV_NOT_READY',
  MODEL_UNAVAILABLE: 'MODEL_UNAVAILABLE',
  FALLBACK: 'FALLBACK',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  DOC_NOT_FOUND: 'DOC_NOT_FOUND',
  PAGE_NOT_TRANSLATED: 'PAGE_NOT_TRANSLATED',
  PAGE_OUT_OF_RANGE: 'PAGE_OUT_OF_RANGE',
  INVALID_PAGE: 'INVALID_PAGE',
  INVALID_RECT: 'INVALID_RECT',
  INVALID_MODE: 'INVALID_MODE',
  EMPTY_REPLACEMENT: 'EMPTY_REPLACEMENT',
  NO_PATCH_BACKUP: 'NO_PATCH_BACKUP',
  INVALID_JSON: 'INVALID_JSON',
  INVALID_PDF: 'INVALID_PDF',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  NO_PAGES: 'NO_PAGES',
  BAD_REQUEST: 'BAD_REQUEST',
  INTERNAL: 'INTERNAL',
})

export class AppError extends Error {
  /**
   * @param {string} message
   * @param {{ status?: number, code?: string, probe?: unknown }} [options]
   */
  constructor(message, { status = 500, code = '', probe } = {}) {
    super(message)
    this.name = 'AppError'
    this.status = status
    this.code = code
    if (probe !== undefined) this.probe = probe
  }
}

/**
 * @param {number} status
 * @param {string} message
 * @param {string} [code]
 * @returns {AppError}
 */
export function httpError(status, message, code) {
  return new AppError(message, { status, code })
}

/** @param {any} error */
export function errorStatus(error) {
  return Number.isInteger(error?.status) ? error.status : 500
}

/** @param {any} error */
export function errorPayload(error) {
  /** @type {Record<string, unknown>} */
  const payload = { ok: false, error: String(error?.message || error) }
  if (error?.code) payload.code = error.code
  if (error?.probe !== undefined) payload.probe = error.probe
  return payload
}
