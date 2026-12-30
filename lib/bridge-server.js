/**
 * BabelDOC 子进程专用的内部模型桥。
 *
 * 它只监听 127.0.0.1 的随机端口，不经过 DSH 给浏览器用的 webServer：
 * Python 子进程没有浏览器登录态，也不需要拿到它。每个进程一个随机 key，
 * 由 BabelDOC 通过 `--openai-api-key` 带上；请求路径里带着 Host 生成的会话 id。
 *
 *   POST /llm/<sessionId>/<provider>/<model>/v1/chat/completions
 */

import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'

import { chatCompletion } from './bridge.js'
import { json, safeDecode } from './http.js'

const ROUTE = /^\/llm\/([^/]+)\/([^/]+)\/([^/]+)\/v1\/chat\/completions$/

export class ModelBridgeServer {
  /**
   * @param {{ getLlm: () => any, logger?: any, dataDir: string }} options
   */
  constructor({ getLlm, logger, dataDir }) {
    this.deps = { getLlm, logger, dataDir }
    this.key = 'babeldoc-bridge-' + randomUUID()
    this.server = null
    this.origin = ''
    this.starting = null
  }

  /** 启动并返回内部桥的 origin；重复调用复用同一个监听。 */
  async start() {
    if (this.origin) return this.origin
    if (this.starting) return this.starting
    this.starting = new Promise((resolve, reject) => {
      const server = createServer((req, res) => {
        this.handle(req, res).catch((error) => {
          this.deps.logger?.warn?.('babeldoc: model bridge request failed: ' + String(error?.message || error))
          if (!res.headersSent) {
            json(res, 500, { error: { message: 'internal bridge error', type: 'server_error' } })
          } else {
            res.end()
          }
        })
      })
      server.on('error', (error) => {
        this.starting = null
        reject(error)
      })
      server.listen(0, '127.0.0.1', () => {
        const address = server.address()
        if (!address || typeof address === 'string') {
          this.starting = null
          server.close()
          reject(new Error('model bridge did not get a TCP address'))
          return
        }
        this.server = server
        this.origin = 'http://127.0.0.1:' + address.port
        resolve(this.origin)
      })
    })
    return this.starting
  }

  async stop() {
    const starting = this.starting
    this.starting = null
    if (starting) {
      try {
        await starting
      } catch {
        /* start failed; nothing to close */
      }
    }
    const server = this.server
    this.server = null
    this.origin = ''
    if (!server) return
    server.closeAllConnections?.()
    await new Promise((resolve) => server.close(() => resolve(undefined)))
  }

  /** @param {any} req @param {any} res */
  async handle(req, res) {
    const url = new URL(req.url || '/', 'http://127.0.0.1')
    const match = ROUTE.exec(url.pathname)
    if (!match || req.method !== 'POST') {
      return json(res, 404, { error: { message: 'not found', type: 'invalid_request_error' } })
    }
    if (String(req.headers.authorization || '') !== 'Bearer ' + this.key) {
      return json(res, 401, { error: { message: 'unauthorized', type: 'authentication_error' } })
    }
    const sessionId = safeDecode(match[1])
    const provider = safeDecode(match[2])
    const model = safeDecode(match[3])
    return chatCompletion(this.deps, req, res, provider, model, sessionId)
  }
}
