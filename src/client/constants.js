export const NS = 'babeldoc'

export const PANEL_ID = 'babeldoc'

export const TAB_ID = 'dsh-babeldoc-pdf-translator'

export const TAB_KIND = 'babeldoc-pdf'

export const HEADER_ID = 'babeldoc-open'

export const API = '/babeldoc/api'

export const PDFJS_BASE = API + '/pdfjs'

export const MAX_CANVAS_DIM = 4096

export const CLIENT_TAG = '[babeldoc]'

export const CLIENT_VERSION = '2026-11-25.3'

/** 所有 localStorage 键只在这里定义，避免散落的字符串拼错后静默失效。 */
export const KEYS = {
  prefs: 'babeldoc.prefs.v2',
  workspace: 'babeldoc.workspace',
  lastDoc: (surface) => 'babeldoc.lastDoc.' + surface,
  activeJob: (surface) => 'babeldoc.activeJob.' + surface,
  recent: (surface) => 'babeldoc.recent.' + surface,
  openTabs: (surface) => 'babeldoc.openTabs.' + surface,
  layout: (surface) => 'babeldoc.layout.' + surface,
  zoom: (surface) => 'babeldoc.zoom.' + surface,
  nav: (surface) => 'babeldoc.nav.' + surface,
}

/** Host 路由路径；`request()` 会自动拼上 API 前缀，需要绝对 URL 的地方再套 API +。 */
export const API_PATHS = {
  docs: (lang) => '/docs' + (lang ? '?lang=' + encodeURIComponent(lang) : ''),
  doc: (id, lang) => '/docs/' + id + (lang ? '?lang=' + encodeURIComponent(lang) : ''),
  outline: (id) => '/docs/' + id + '/outline',
  revisions: (id, lang) => '/docs/' + id + '/revisions?lang=' + encodeURIComponent(lang),
  translate: (id) => '/docs/' + id + '/translate',
  exportPdf: (id, lang) => '/docs/' + id + '/export?lang=' + encodeURIComponent(lang),
  originalPdf: (id) => '/docs/' + id + '/pdf',
  pagePdf: (id, page, lang, version) =>
    '/docs/' + id + '/page/' + page + '/pdf?lang=' + encodeURIComponent(lang) + '&v=' + version,
  pageAction: (id, page, action) => '/docs/' + id + '/page/' + page + '/' + action,
  job: (jobId) => '/jobs/' + jobId,
  jobCancel: (jobId) => '/jobs/' + jobId + '/cancel',
  envStatus: (force) => '/env/status' + (force ? '?force=1' : ''),
  envInstall: '/env/install',
  models: '/models',
  cacheClear: '/cache/clear',
}

export const RECENT_LIMIT = 8

export const OPEN_TAB_LIMIT = 12

export const DEFAULTS = {
  provider: 'commandcode',
  dshModel: 'deepseek/deepseek-v4.1-flash',
  langOut: 'zh',
  customPrompt: '',
  syncScroll: true,
  autoTranslate: true,
  qps: 16,
  batchSize: 8,
  parallel: 3,
}

export const PREFS_VERSION = 3

export const TARGET_LANGS = [
  ['zh', '中文'],
  ['en', 'English'],
  ['ja', '日本語'],
  ['ko', '한국어'],
  ['de', 'Deutsch'],
  ['fr', 'Français'],
  ['es', 'Español'],
  ['ru', 'Русский'],
  ['pt', 'Português'],
  ['it', 'Italiano'],
]
