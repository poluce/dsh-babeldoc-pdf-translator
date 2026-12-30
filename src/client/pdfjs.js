import { PDFJS_BASE } from './constants.js'
import { useCallback, useEffect, useRef } from './react.js'

export let pdfjsPromise = null

export let pdfWorkerUrl = ''

export const surfaceCache = new Map()

export function getSurfaceCache(surface) {
  let entry = surfaceCache.get(surface)
  if (!entry) {
    entry = { doc: null, docs: [], pdfDoc: null, pdfDocId: '', scrollDocId: '', leftTop: 0, rightTop: 0, page: 1 }
    surfaceCache.set(surface, entry)
  }
  return entry
}

export async function fetchModuleBlobUrl(url) {
  const response = await fetch(url)
  if (!response.ok) {
    const hint = response.status === 404 ? '（若刚更新插件，请彻底退出并重启 DSH）' : ''
    throw new Error('加载 PDF 引擎失败：HTTP ' + response.status + ' ' + url + hint)
  }
  const code = await response.text()
  return URL.createObjectURL(new Blob([code], { type: 'application/javascript' }))
}

export function loadPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = (async () => {
      const libUrl = PDFJS_BASE + '/build/pdf.min.mjs'
      const workerAssetUrl = PDFJS_BASE + '/build/pdf.worker.min.mjs'
      let blobUrl = ''
      let lib
      try {
        blobUrl = await fetchModuleBlobUrl(libUrl)
        try {
          lib = await import(blobUrl)
        } catch (blobImportError) {
          // Fallback for strict CSP environments where blob: module import is blocked.
          lib = await import(libUrl)
        }
      } finally {
        if (blobUrl) URL.revokeObjectURL(blobUrl)
      }
      if (lib && lib.GlobalWorkerOptions) {
        if (!pdfWorkerUrl) {
          try {
            pdfWorkerUrl = await fetchModuleBlobUrl(workerAssetUrl)
          } catch (workerErr) {
            pdfWorkerUrl = workerAssetUrl
          }
        }
        lib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
      }
      return lib
    })().catch((error) => {
      pdfjsPromise = null
      throw error
    })
  }
  return pdfjsPromise
}

export const sharedWorkers = { orig: null, trans: null }

export const TRANS_DOC_CACHE_LIMIT = 24

export const transDocCache = new Map()

export const MAX_KEEP_CANVASES = 28

export const renderedCanvasLru = new Map()

export function evictRenderedCanvases() {
  if (renderedCanvasLru.size <= MAX_KEEP_CANVASES) return
  for (const [token, entry] of renderedCanvasLru) {
    if (renderedCanvasLru.size <= MAX_KEEP_CANVASES) break
    if (entry.visible) continue
    renderedCanvasLru.delete(token)
    try {
      entry.clear()
    } catch (e) {
      /* ignore */
    }
  }
}

export function markCanvasRendered(token, visible, clear) {
  renderedCanvasLru.delete(token)
  renderedCanvasLru.set(token, { visible: !!visible, clear })
  evictRenderedCanvases()
}

export function updateCanvasVisibility(token, visible) {
  const entry = renderedCanvasLru.get(token)
  if (!entry) return
  entry.visible = !!visible
  if (visible) {
    renderedCanvasLru.delete(token)
    renderedCanvasLru.set(token, entry)
  } else {
    evictRenderedCanvases()
  }
}

export function dropCanvasRecord(token) {
  renderedCanvasLru.delete(token)
}

export function getSharedWorker(lib, slot) {
  if (!lib || typeof lib.PDFWorker !== 'function') return undefined
  const key = slot === 'trans' ? 'trans' : 'orig'
  let worker = sharedWorkers[key]
  if (!worker || worker.destroyed) {
    worker = new lib.PDFWorker({ name: 'babeldoc-' + key })
    sharedWorkers[key] = worker
  }
  return worker
}

export function openPdfTask(lib, url, extra) {
  const opts = { ...(extra || {}) }
  const slot = opts.workerSlot || 'orig'
  delete opts.workerSlot
  const worker = getSharedWorker(lib, slot)
  return lib.getDocument({
    url,
    cMapUrl: PDFJS_BASE + '/cmaps/',
    cMapPacked: true,
    standardFontDataUrl: PDFJS_BASE + '/standard_fonts/',
    useSystemFonts: true,
    ...(worker ? { worker } : {}),
    ...opts,
  })
}

export function evictTransDocs(maxKeep) {
  if (transDocCache.size <= maxKeep) return
  for (const [key, entry] of transDocCache) {
    if (transDocCache.size <= maxKeep) break
    if (entry.refs > 0) continue
    transDocCache.delete(key)
    if (entry.doc) entry.doc.destroy().catch(() => {})
    else if (entry.task) entry.task.destroy().catch(() => {})
  }
}

export function acquireTransPage(lib, url) {
  let entry = transDocCache.get(url)
  if (entry) {
    transDocCache.delete(url)
    transDocCache.set(url, entry)
    entry.refs += 1
    return entry.pagePromise
  }
  const task = openPdfTask(lib, url, { workerSlot: 'trans', disableAutoFetch: false })
  entry = { refs: 1, task, doc: null, pagePromise: null }
  entry.pagePromise = task.promise
    .then((docInstance) => {
      entry.doc = docInstance
      return docInstance.getPage(1)
    })
    .catch((error) => {
      if (transDocCache.get(url) === entry) transDocCache.delete(url)
      if (entry.doc) entry.doc.destroy().catch(() => {})
      else task.destroy().catch(() => {})
      throw error
    })
  transDocCache.set(url, entry)
  evictTransDocs(TRANS_DOC_CACHE_LIMIT)
  return entry.pagePromise
}

export function releaseTransPage(url) {
  const entry = transDocCache.get(url)
  if (!entry) return
  entry.refs = Math.max(0, entry.refs - 1)
  evictTransDocs(TRANS_DOC_CACHE_LIMIT)
}

export function isCancelError(error) {
  const name = error && error.name
  return name === 'RenderingCancelledException' || name === 'AbortException'
}

export const MAX_CONCURRENT_RENDERS = 4

export let activeCanvasRenders = 0

export const renderQueue = []

export function dequeueNextRender() {
  while (renderQueue.length > 0) {
    let bestIdx = -1
    let bestPri = -1
    // Scan from newest to oldest (LIFO) and prefer pages inside the actual viewport.
    for (let i = renderQueue.length - 1; i >= 0; i -= 1) {
      const item = renderQueue[i]
      if (item.isCancelled()) {
        renderQueue.splice(i, 1)
        item.resolve(undefined)
        continue
      }
      const pri = item.getPriority ? item.getPriority() : 1
      if (pri > bestPri) {
        bestPri = pri
        bestIdx = i
        if (pri >= 2) break
      }
    }
    if (bestIdx < 0) return null
    return renderQueue.splice(bestIdx, 1)[0]
  }
  return null
}

export function scheduleCanvasRender(isCancelled, getPriority, work) {
  return new Promise((resolve, reject) => {
    const execute = async (item) => {
      if (item.isCancelled()) {
        item.resolve(undefined)
        return
      }
      activeCanvasRenders += 1
      try {
        item.resolve(await item.work())
      } catch (error) {
        item.reject(error)
      } finally {
        activeCanvasRenders -= 1
        while (activeCanvasRenders < MAX_CONCURRENT_RENDERS && renderQueue.length > 0) {
          const next = dequeueNextRender()
          if (!next) break
          execute(next)
        }
      }
    }
    const item = { isCancelled, getPriority, work, resolve, reject }
    if (activeCanvasRenders < MAX_CONCURRENT_RENDERS) execute(item)
    else renderQueue.push(item)
  })
}

export function useVisibilityRegistry(rootRef, rootMargin, rebindKey) {
  const handlersRef = useRef(new Map())
  const observerRef = useRef(null)
  useEffect(() => {
    const root = rootRef.current
    if (!root || typeof IntersectionObserver !== 'function') return undefined
    const observer = new IntersectionObserver(
      (entries) => {
        // Keep rendered canvases intact while the whole panel is hidden (e.g. display: none on tab switch).
        if (root.clientWidth === 0 || root.clientHeight === 0) return
        for (const entry of entries) {
          const handler = handlersRef.current.get(entry.target)
          if (handler) handler(entry.isIntersecting)
        }
      },
      { root, rootMargin: rootMargin || '900px 0px', threshold: 0 },
    )
    observerRef.current = observer
    handlersRef.current.forEach((_, node) => observer.observe(node))
    return () => {
      observer.disconnect()
      if (observerRef.current === observer) observerRef.current = null
    }
  }, [rootRef, rootMargin, rebindKey])

  return useCallback((node, handler) => {
    if (!node) return () => {}
    handlersRef.current.set(node, handler)
    if (observerRef.current) observerRef.current.observe(node)
    return () => {
      handlersRef.current.delete(node)
      if (observerRef.current) observerRef.current.unobserve(node)
    }
  }, [])
}
