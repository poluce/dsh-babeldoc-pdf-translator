import { API, DEFAULTS, KEYS, PREFS_VERSION, RECENT_LIMIT } from './constants.js'

/** localStorage 读写统一兜底：隐私模式/配额满时不让渲染直接抛错。 */
export function readStored(key, fallback) {
  try {
    const value = window.localStorage.getItem(key)
    return value === null ? fallback : value
  } catch (error) {
    return fallback
  }
}

export function writeStored(key, value) {
  try {
    window.localStorage.setItem(key, value)
  } catch (error) {
    /* ignore storage failures */
  }
}

export function removeStored(key) {
  try {
    window.localStorage.removeItem(key)
  } catch (error) {
    /* ignore */
  }
}

/** 读取字符串 id 列表；坏数据或越界都回退成空数组。 */
export function readIdList(key, limit) {
  try {
    const raw = JSON.parse(readStored(key, '[]'))
    return Array.isArray(raw) ? raw.filter((id) => typeof id === 'string').slice(0, limit) : []
  } catch (error) {
    return []
  }
}

export function writeIdList(key, ids, limit) {
  writeStored(key, JSON.stringify(ids.slice(0, limit)))
}

export function pickRecent(docs, ids) {
  const list = Array.isArray(docs) ? docs : []
  const byId = new Map(list.map((doc) => [doc.id, doc]))
  const picked = []
  for (const id of ids) {
    const doc = byId.get(id)
    if (doc) picked.push(doc)
    if (picked.length >= RECENT_LIMIT) return picked
  }
  for (const doc of list) {
    if (picked.some((item) => item.id === doc.id)) continue
    picked.push(doc)
    if (picked.length >= RECENT_LIMIT) break
  }
  return picked
}

export const LAYOUTS = ['lr', 'rl', 'tb', 'bt', 'orig', 'trans']

export function readLayout(surface) {
  const value = readStored(KEYS.layout(surface), '')
  return LAYOUTS.indexOf(value) !== -1 ? value : 'lr'
}

export function writeLayout(surface, mode) {
  writeStored(KEYS.layout(surface), mode)
}

export function readZoom(surface) {
  const value = Number(readStored(KEYS.zoom(surface), ''))
  return value >= 0.5 && value <= 8 ? value : 1
}

export function writeZoom(surface, value) {
  writeStored(KEYS.zoom(surface), String(value))
}

export function readNav(surface) {
  try {
    const raw = JSON.parse(readStored(KEYS.nav(surface), '{}'))
    return { open: !!raw.open, mode: raw.mode === 'outline' ? 'outline' : 'thumbs' }
  } catch (error) {
    return { open: false, mode: 'thumbs' }
  }
}

export function writeNav(surface, value) {
  writeStored(KEYS.nav(surface), JSON.stringify(value))
}

export function loadPrefs() {
  try {
    const raw = readStored(KEYS.prefs, '')
    const stored = raw ? JSON.parse(raw) : {}
    const prefs = { ...DEFAULTS, ...stored }
    if (stored.version !== PREFS_VERSION) {
      prefs.provider = 'commandcode'
      prefs.dshModel = 'deepseek/deepseek-v4.1-flash'
      prefs.qps = 16
      prefs.batchSize = 8
      prefs.parallel = 3
      if (prefs.autoTranslate === undefined) prefs.autoTranslate = true
      prefs.version = PREFS_VERSION
    }
    // Only the DSH model channel remains; drop settings from removed ones.
    for (const key of ['source', 'freeProvider', 'baseUrl', 'apiKey', 'model', 'langIn']) delete prefs[key]
    if (stored.version !== PREFS_VERSION) savePrefs(prefs)
    return prefs
  } catch (error) {
    return { ...DEFAULTS }
  }
}

/** 偏好写回的唯一出口。 */
export function savePrefs(prefs) {
  writeStored(KEYS.prefs, JSON.stringify(prefs))
}

export async function request(path, options) {
  const response = await fetch(API + path, options)
  const text = await response.text()
  let data
  try {
    data = text ? JSON.parse(text) : {}
  } catch (error) {
    data = { error: text }
  }
  if (!response.ok) {
    /** @type {any} */
    const failure = new Error((data && data.error) || 'HTTP ' + response.status)
    failure.code = data && data.code
    failure.probe = data && data.probe
    throw failure
  }
  return data
}
