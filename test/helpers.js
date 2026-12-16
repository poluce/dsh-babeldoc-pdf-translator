/**
 * 测试用假 req/res：不起真实 HTTP 服务，直接把请求喂给 Host handler。
 */
import { Readable } from 'node:stream'

/**
 * 假请求：用 Readable 代替 IncomingMessage，这样 readBody/readJson 能拿到真实流。
 *
 * @param {{ url?: string, method?: string, headers?: Record<string,string>, body?: string | Buffer }} init
 */
export function fakeRequest({ url = '/babeldoc/api/x', method = 'GET', headers = {}, body } = {}) {
  const source = body === undefined ? [] : [Buffer.isBuffer(body) ? body : Buffer.from(String(body))]
  const req = Readable.from(source)
  // @ts-expect-error 假对象只补齐路由会用到的字段
  req.url = url
  // @ts-expect-error 同上
  req.method = method
  // @ts-expect-error 同上
  req.headers = headers
  return req
}

export function fakeResponse() {
  return {
    statusCode: 0,
    headers: /** @type {Record<string, string>} */ ({}),
    body: /** @type {string | null} */ (null),
    writeHead(status, headers) {
      this.statusCode = status
      this.headers = { ...(headers || {}) }
      return this
    },
    end(body) {
      this.body = body === undefined ? '' : String(body)
    },
    on() {},
    write() {},
    pipe() {},
  }
}

/**
 * @param {(req: any, res: any) => any} handler
 * @param {{ url?: string, method?: string, headers?: Record<string,string>, body?: string | Buffer }} init
 */
export async function call(handler, init) {
  const res = fakeResponse()
  await handler(fakeRequest(init), res)
  return res
}
