/**
 * Host half of the bilingual PDF plugin.
 *
 * The plugin owns no Remote namespace: Host methods are not visible to a
 * third-party Client module because the Client `ctx.remote` facade only mounts
 * generated contributions. It therefore exposes a small same-origin HTTP API
 * under `/babeldoc`, registered on the Web server, and the browser half calls
 * it with `fetch`.
 */

import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

import { createApi } from './api.js'
import { ModelBridgeServer } from './bridge-server.js'
import { DocStore } from './docs.js'
import { JobManager } from './jobs.js'
import { registerCommandCodeSessionHeader } from './llm.js'
import { PythonRuntime } from './python.js'
import { registerPdfTools } from './tools.js'

const require = createRequire(import.meta.url)
const { version: VERSION } = require('../package.json')

const DEFAULTS = {
  dataDir: '',
  python: '',
  pipIndex: '',
  qps: 16,
  batchSize: 8,
  parallel: 3,
  retryLimit: 2,
  maxUploadMB: 200,
  timeoutMs: 1_200_000,
}

export const name = 'babeldoc-pdf'

export function apply(ctx, config) {
  const settings = { ...DEFAULTS, ...(config || {}) }
  const logger = ctx.logger ?? console
  const dataDir = resolveDataDir(settings)
  const startedAt = Date.now()

  const runtime = new PythonRuntime({
    dataDir,
    config: settings,
    getSubprocess: () => ctx.get('subprocess'),
    logger,
  })
  const store = new DocStore({ dataDir, runtime, logger })
  const jobs = new JobManager({ store, runtime, config: settings, logger })
  const getLlm = () => ctx.get('llm')
  const getAttachments = () => ctx.get('attachments')
  const getClientModules = () => ctx.get('clientModules')
  // BabelDOC 子进程走插件自己的内部模型桥（仅监听 127.0.0.1），不经过 DSH 的浏览器 webServer。
  const bridge = new ModelBridgeServer({ getLlm, logger, dataDir })
  bridge
    .start()
    .catch((error) => logger?.warn?.('babeldoc: cannot start model bridge: ' + String(error?.message || error)))
  ctx.effect(() => () => bridge.stop(), 'babeldoc-pdf: bridge')

  const handler = createApi({
    store,
    runtime,
    jobs,
    config: settings,
    logger,
    getLlm,
    getAttachments,
    getClientModules,
    bridge,
    dataDir,
    startedAt,
    version: VERSION,
  })

  store
    .init()
    .catch((error) => logger?.warn?.('babeldoc: cannot prepare data directory: ' + String(error?.message || error)))

  ctx.effect(() => () => jobs.shutdown(), 'babeldoc-pdf: jobs')

  ctx.inject(['webServer'], (scoped) => {
    scoped.effect(() => {
      return scoped.webServer.register({
        kind: 'prefix',
        path: '/babeldoc',
        handler,
      })
    }, 'babeldoc-pdf: routes')
  })

  // CommandCode 渠道要求每个对话带 CommandCode-Session-Id；插件发起的翻译/区域重译
  // 和 DSH 自己的会话请求都经过 llm-pi-ai 的 request-headers waterfall。
  registerCommandCodeSessionHeader(ctx, logger)

  // 对话工具是可选的：没有 tools 服务的 profile 仍可只跑阅读器。
  ctx.inject(['tools'], (scoped) => {
    scoped.effect(() => registerPdfTools(scoped.tools, { store }), 'babeldoc-pdf: tools')
  })
}

function resolveDataDir(settings) {
  if (settings.dataDir) return path.resolve(settings.dataDir)
  const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
  return path.join(home, 'babeldoc')
}
