import { API, API_PATHS, CLIENT_TAG, KEYS, OPEN_TAB_LIMIT, RECENT_LIMIT } from './constants.js'
import {
  loadPrefs,
  pickRecent,
  readIdList,
  readLayout,
  readNav,
  readStored,
  readZoom,
  removeStored,
  request,
  savePrefs,
  writeIdList,
  writeLayout,
  writeNav,
  writeStored,
  writeZoom,
} from './data.js'
import { t } from './i18n.js'
import { DownloadIcon, LayoutGlyph, NavIcon, SparkIcon, ViewIcon } from './icons.js'
import { NavDrawer } from './nav-drawer.js'
import { OrigPageList, TransPageList } from './pages.js'
import { PatchPopover, cropCanvasRegion, renderOrigRegionImage, unrotateNormalizedRect } from './patch.js'
import { getSurfaceCache, isCancelError, loadPdfjs, openPdfTask } from './pdfjs.js'
import { Fragment, h, useCallback, useEffect, useMemo, useRef, useState } from './react.js'
import { SettingsDrawer } from './settings.js'
import { chooseWorkspace, readWorkspaceBinding, setChipTitle } from './shell.js'
import { DocList } from './welcome.js'

export function LayoutPicker(props) {
  const items = [
    ['lr', t('layoutLr')],
    ['rl', t('layoutRl')],
    ['tb', t('layoutTb')],
    ['bt', t('layoutBt')],
    ['orig', t('layoutOrig')],
    ['trans', t('layoutTrans')],
  ]
  return h(
    'div',
    { className: 'bdoc-layout' },
    h(
      'button',
      {
        type: 'button',
        className: 'bdoc-iconbtn' + (props.open ? ' is-on' : ''),
        title: t('layout'),
        'aria-label': t('layout'),
        'aria-expanded': props.open ? 'true' : 'false',
        onClick: props.onToggle,
      },
      h(LayoutGlyph, { mode: props.value }),
    ),
    props.open
      ? h(
          Fragment,
          null,
          h('div', { className: 'bdoc-layout-backdrop', onClick: props.onToggle }),
          h(
            'div',
            { className: 'bdoc-layout-pop', role: 'menu' },
            items.map(([mode, label]) =>
              h(
                'button',
                {
                  key: mode,
                  type: 'button',
                  className: 'bdoc-layout-item' + (mode === props.value ? ' is-on' : ''),
                  title: label,
                  'aria-label': label,
                  onClick: () => props.onPick(mode),
                },
                h(LayoutGlyph, { mode: mode }),
              ),
            ),
          ),
        )
      : null,
  )
}

export function ViewBar(props) {
  const button = (kind, title, onClick, extra) =>
    h(
      'button',
      {
        type: 'button',
        className: 'bdoc-viewbtn' + (extra && extra.on ? ' is-on' : ''),
        title: title,
        'aria-label': title,
        disabled: extra && extra.disabled,
        onClick: onClick,
      },
      h(ViewIcon, { kind: kind }),
    )
  return h(
    'div',
    { className: 'bdoc-viewbar' },
    button('out', t('zoomOut'), () => props.onStep(-0.1), { disabled: props.zoom <= 0.5 }),
    button('in', t('zoomIn'), () => props.onStep(0.1), { disabled: props.zoom >= 8 }),
    button('hand', t('pan'), props.onPan, { on: props.hand }),
    button('marquee', t('marqueeZoom'), props.onMarquee, { on: props.marquee }),
    props.onPatch ? button('patch', t('patchRegion'), props.onPatch, { on: props.patchMode }) : null,
    props.canUndo ? button('undo', t('patchUndo'), props.onUndo) : null,
    button('refresh', t('refreshView'), props.onRefresh),
  )
}

export function rememberJob(job, key) {
  try {
    if (job && (job.status === 'running' || job.status === 'queued')) window.sessionStorage.setItem(key, job.id)
    else window.sessionStorage.removeItem(key)
  } catch (error) {
    /* ignore */
  }
}

export function useElementNarrow(ref, maxWidth) {
  const [narrow, setNarrow] = useState(true)
  useEffect(() => {
    const node = ref.current
    if (!node || typeof ResizeObserver !== 'function') return undefined
    const measure = () => {
      const width = node.getBoundingClientRect().width
      setNarrow(!(width > 0) || width < maxWidth)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [ref, maxWidth])
  return narrow
}

export function BabeldocPage(props) {
  const surface = props && props.surface === 'tab' ? 'tab' : 'page'
  const docKey = KEYS.lastDoc(surface)
  const jobKey = KEYS.activeJob(surface)
  const recentKey = KEYS.recent(surface)
  const openTabsKey = KEYS.openTabs(surface)
  const cachedSurface = getSurfaceCache(surface)
  const [recentIds, setRecentIds] = useState(() => readIdList(recentKey, RECENT_LIMIT))
  const [openTabIds, setOpenTabIds] = useState(() => readIdList(openTabsKey, OPEN_TAB_LIMIT))
  const [activeTabId, setActiveTabId] = useState(() => (cachedSurface.doc && cachedSurface.doc.id) || null)
  const [workspace, setWorkspace] = useState(readWorkspaceBinding)
  const [workspaceBusy, setWorkspaceBusy] = useState(false)
  const [prefs, setPrefsState] = useState(loadPrefs)
  const [env, setEnv] = useState(null)
  const [docs, setDocs] = useState(() => cachedSurface.docs || [])
  const [doc, setDoc] = useState(() => cachedSurface.doc || null)
  const [origPdfDoc, setOrigPdfDoc] = useState(() =>
    cachedSurface.doc && cachedSurface.pdfDocId === cachedSurface.doc.id ? cachedSurface.pdfDoc : null,
  )
  const [job, setJob] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const [page, setPage] = useState(() => cachedSurface.page || 1)
  const [models, setModels] = useState([])
  const [menuOpen, setMenuOpen] = useState(false)
  const [layoutOpen, setLayoutOpen] = useState(false)
  const [layout, setLayout] = useState(() => readLayout(surface))
  const savedNav = readNav(surface)
  const [navOpen, setNavOpen] = useState(savedNav.open)
  const [navMode, setNavMode] = useState(savedNav.mode)
  const [outline, setOutline] = useState([])
  const [zoom, setZoom] = useState(() => readZoom(surface))
  const [hand, setHand] = useState(false)
  const [marquee, setMarquee] = useState(false)
  const [patchMode, setPatchMode] = useState(false)
  const [patchSel, setPatchSel] = useState(null)
  const [undoPages, setUndoPages] = useState([])
  const [ctxMenu, setCtxMenu] = useState(null)
  const marqueeScroll = useRef(null)
  const [rotate, setRotate] = useState(0)
  const rootRef = useRef(null)
  const containerNarrow = useElementNarrow(rootRef, 760)
  const narrow = surface === 'tab' && containerNarrow
  const fileRef = useRef(null)
  const sessionId = props && props.sessionId
  const leftRef = useRef(null)
  const rightRef = useRef(null)
  const syncScrollRef = useRef(null)
  const syncGuard = useRef({ left: null, right: null })
  const pageRaf = useRef(0)
  const doneRef = useRef(0)
  const autoRef = useRef('')
  const unifiedSync = !!(prefs.syncScroll && (layout === 'lr' || layout === 'rl'))

  useEffect(() => {
    const entry = getSurfaceCache(surface)
    entry.doc = doc
  }, [surface, doc])

  useEffect(() => {
    const entry = getSurfaceCache(surface)
    entry.docs = docs
  }, [surface, docs])

  useEffect(() => {
    const entry = getSurfaceCache(surface)
    entry.page = page
  }, [surface, page])

  useEffect(() => {
    const entry = getSurfaceCache(surface)
    const docId = doc && doc.id ? doc.id : ''
    if (docId && entry.scrollDocId === docId) {
      if (unifiedSync && syncScrollRef.current) {
        if (entry.leftTop > 0) syncScrollRef.current.scrollTop = entry.leftTop
      } else {
        if (entry.leftTop > 0 && leftRef.current) leftRef.current.scrollTop = entry.leftTop
        if (entry.rightTop > 0 && rightRef.current) rightRef.current.scrollTop = entry.rightTop
      }
    } else if (docId) {
      if (syncScrollRef.current) syncScrollRef.current.scrollTop = 0
      if (leftRef.current) leftRef.current.scrollTop = 0
      if (rightRef.current) rightRef.current.scrollTop = 0
    }
    return () => {
      if (!docId) return
      entry.scrollDocId = docId
      if (unifiedSync && syncScrollRef.current) {
        const top = syncScrollRef.current.scrollTop
        entry.leftTop = top
        entry.rightTop = top
      } else {
        entry.leftTop = leftRef.current ? leftRef.current.scrollTop : 0
        entry.rightTop = rightRef.current ? rightRef.current.scrollTop : 0
      }
    }
  }, [surface, doc && doc.id, unifiedSync])

  useEffect(() => {
    const entry = getSurfaceCache(surface)
    if (!doc || !doc.id) {
      setOrigPdfDoc(null)
      if (entry.pdfDoc) {
        entry.pdfDoc.destroy().catch(() => {})
        entry.pdfDoc = null
        entry.pdfDocId = ''
      }
      return undefined
    }
    if (entry.pdfDoc && entry.pdfDocId === doc.id) {
      setOrigPdfDoc(entry.pdfDoc)
      return undefined
    }
    if (entry.pdfDoc) {
      entry.pdfDoc.destroy().catch(() => {})
      entry.pdfDoc = null
      entry.pdfDocId = ''
    }
    let alive = true
    let task = null
    setOrigPdfDoc(null)
    loadPdfjs()
      .then((lib) => {
        if (!alive) return null
        task = openPdfTask(lib, API + API_PATHS.originalPdf(doc.id), {
          disableAutoFetch: true,
          disableStream: false,
        })
        return task.promise
      })
      .then((pdfDoc) => {
        if (!alive || !pdfDoc) {
          if (pdfDoc) pdfDoc.destroy().catch(() => {})
          return
        }
        entry.pdfDoc = pdfDoc
        entry.pdfDocId = doc.id
        setOrigPdfDoc(pdfDoc)
      })
      .catch((failure) => {
        if (alive && !isCancelError(failure)) {
          console.warn(CLIENT_TAG, 'pdf load failed', failure)
          setError(t('openFailed') + (failure && failure.message ? '：' + failure.message : ''))
        }
      })
    return () => {
      alive = false
      if (task && entry.pdfDocId !== doc.id) task.destroy().catch(() => {})
    }
  }, [surface, doc && doc.id])

  useEffect(
    () => () => {
      if (pageRaf.current) window.cancelAnimationFrame(pageRaf.current)
    },
    [],
  )

  useEffect(() => {
    const onWorkspace = (event) => setWorkspace(event.detail || readWorkspaceBinding())
    window.addEventListener('babeldoc:workspace', onWorkspace)
    return () => window.removeEventListener('babeldoc:workspace', onWorkspace)
  }, [])

  const pickWorkspace = useCallback(async () => {
    setWorkspaceBusy(true)
    setError('')
    try {
      const next = await chooseWorkspace()
      if (next) setWorkspace(next)
    } catch (failure) {
      console.warn(CLIENT_TAG, 'workspace bind failed', failure)
      setError(failure && failure.message ? failure.message : t('workspaceFailed'))
    } finally {
      setWorkspaceBusy(false)
    }
  }, [])

  useEffect(() => {
    setActiveTabId(doc && doc.id ? doc.id : null)
  }, [doc && doc.id])

  const setPrefs = useCallback((patch) => {
    setPrefsState((current) => {
      const next = { ...current, ...patch }
      savePrefs(next)
      return next
    })
  }, [])

  const translatedMap = useMemo(() => {
    const map = new Map()
    if (doc && Array.isArray(doc.translated)) {
      for (const entry of doc.translated) map.set(entry.page, entry.v)
    }
    return map
  }, [doc])

  useEffect(() => {
    if (!doc) {
      setOutline([])
      return undefined
    }
    let alive = true
    request(API_PATHS.outline(doc.id))
      .then((data) => {
        if (!alive) return
        const items = Array.isArray(data.outline) ? data.outline : []
        setOutline(items)
        if (items.length === 0) setNavMode('thumbs')
      })
      .catch(() => {
        if (alive) setOutline([])
      })
    return () => {
      alive = false
    }
  }, [doc && doc.id])

  const refreshEnv = useCallback(async (force) => {
    try {
      const data = await request(API_PATHS.envStatus(force))
      setEnv(data.env)
    } catch (failure) {
      /* host route may not be ready yet */
    }
  }, [])

  const refreshDocs = useCallback(async () => {
    try {
      const data = await request(API_PATHS.docs())
      setDocs(data.docs || [])
    } catch (failure) {
      /* ignore */
    }
  }, [])

  const refreshDoc = useCallback(async (id, lang) => {
    if (!id) return
    try {
      const data = await request(API_PATHS.doc(id, lang))
      setDoc(data.doc)
    } catch (failure) {
      /* document may have been removed */
    }
  }, [])

  const loadModels = useCallback(async () => {
    try {
      const data = await request(API_PATHS.models)
      const providers = (data.providers || []).filter((entry) => entry && entry.provider)
      setModels(providers)
      setPrefsState((current) => {
        const target =
          providers.find((entry) => entry.provider === current.provider) ||
          providers.find((entry) => entry.models && entry.models.length > 0) ||
          providers[0]
        if (!target) return current
        const ids = (target.models || []).map((model) => model.id)
        if (current.provider === target.provider && current.dshModel) return current
        const next = { ...current, provider: target.provider, dshModel: ids[0] || '' }
        savePrefs(next)
        return next
      })
    } catch (error) {
      /* keep the current list */
    }
  }, [])

  useEffect(() => {
    if (surface !== 'tab') return undefined
    setChipTitle(sessionId, doc && doc.name ? doc.name : t('panel'))
    return undefined
  }, [surface, sessionId, doc && doc.name])

  useEffect(() => {
    rememberJob(job, jobKey)
  }, [job && job.id, job && job.status, jobKey])

  useEffect(() => {
    if (job && doc && job.docId && job.docId !== doc.id) setJob(null)
  }, [job, doc])

  useEffect(() => {
    refreshEnv()
    refreshDocs()
    loadModels()
    let jobId
    try {
      jobId = window.sessionStorage.getItem(jobKey) || ''
    } catch (error) {
      jobId = ''
    }
    if (jobId) {
      request(API_PATHS.job(jobId))
        .then((data) => {
          if (data.job && (data.job.status === 'running' || data.job.status === 'queued')) setJob(data.job)
        })
        .catch(() => {
          rememberJob(null, jobKey)
        })
    }
    let last = readStored(docKey, '')
    if (last) {
      request(API_PATHS.doc(last, prefs.langOut))
        .then((data) => {
          if (data.doc) {
            setDoc(data.doc)
            setOpenTabIds((current) => {
              const next = [data.doc.id, ...current.filter((item) => item !== data.doc.id)].slice(0, OPEN_TAB_LIMIT)
              writeIdList(openTabsKey, next, OPEN_TAB_LIMIT)
              return next
            })
          }
        })
        .catch(() => {
          removeStored(docKey)
        })
    }
  }, [refreshEnv, refreshDocs, loadModels, docKey, jobKey, openTabsKey])

  useEffect(() => {
    if (!doc) return
    refreshDoc(doc.id, prefs.langOut)
  }, [prefs.langOut])

  useEffect(() => {
    if (job && job.status === 'error' && job.error) setError(job.error)
  }, [job && job.status])

  useEffect(() => {
    if (!env || !env.installing) return
    const timer = window.setInterval(refreshEnv, 1500)
    return () => window.clearInterval(timer)
  }, [env, refreshEnv])

  useEffect(() => {
    if (!job || (job.status !== 'running' && job.status !== 'queued')) return
    let alive = true
    const timer = window.setInterval(async () => {
      try {
        const data = await request(API_PATHS.job(job.id))
        if (!alive) return
        const next = data.job
        setJob((prev) => {
          if (
            prev &&
            next &&
            prev.id === next.id &&
            prev.status === next.status &&
            prev.done === next.done &&
            prev.failed === next.failed &&
            prev.total === next.total &&
            prev.detail === next.detail &&
            prev.current === next.current &&
            prev.error === next.error
          ) {
            return prev
          }
          return next
        })
        if (next.done !== doneRef.current) {
          doneRef.current = next.done
          if (doc) refreshDoc(doc.id, prefs.langOut)
        }
        if (next.status !== 'running' && next.status !== 'queued') {
          if (doc) refreshDoc(doc.id, prefs.langOut)
        }
      } catch (failure) {
        /* keep polling */
      }
    }, 1200)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [job && job.id, job && job.status, doc && doc.id, prefs.langOut, refreshDoc])

  /** 打开/上传文档后统一维护「上次打开、最近列表、已开页签」三处存储。 */
  const rememberOpenedDoc = useCallback(
    (id) => {
      writeStored(docKey, id)
      setActiveTabId(id)
      setRecentIds((current) => {
        const next = [id, ...current.filter((item) => item !== id)].slice(0, RECENT_LIMIT)
        writeIdList(recentKey, next, RECENT_LIMIT)
        return next
      })
      setOpenTabIds((current) => {
        if (current.includes(id)) return current
        const next = [...current, id].slice(-OPEN_TAB_LIMIT)
        writeIdList(openTabsKey, next, OPEN_TAB_LIMIT)
        return next
      })
    },
    [docKey, recentKey, openTabsKey],
  )

  const uploadFile = useCallback(
    async (file) => {
      if (!file) {
        console.info(CLIENT_TAG, 'upload cancelled (no file selected)')
        return
      }
      console.info(CLIENT_TAG, 'upload start', file.name, file.size)
      setBusy(true)
      setError('')
      try {
        const data = await request(API_PATHS.docs(prefs.langOut), {
          method: 'POST',
          headers: { 'content-type': 'application/pdf', 'x-file-name': encodeURIComponent(file.name) },
          body: file,
        })
        setDoc(data.doc)
        setPage(1)
        setJob(null)
        console.info(CLIENT_TAG, 'upload ok', data.doc.id, data.doc.pages + ' pages')
        rememberOpenedDoc(data.doc.id)
        refreshDocs()
      } catch (failure) {
        console.warn(CLIENT_TAG, 'upload failed', failure.message)
        setError(failure.message || t('openFailed'))
        if (failure.code === 'ENV_NOT_READY') setEnv(failure.probe || env)
      } finally {
        setBusy(false)
      }
    },
    [prefs.langOut, refreshDocs, env, rememberOpenedDoc],
  )

  const openFile = useCallback(async () => {
    const input = fileRef.current
    if (!input) {
      console.warn(CLIENT_TAG, 'file input is not mounted')
      return
    }
    const file = input.files && input.files[0]
    input.value = ''
    console.info(CLIENT_TAG, 'file picker result', file ? file.name : '(cancelled)')
    await uploadFile(file)
  }, [uploadFile])

  const pickFile = useCallback(() => {
    const input = fileRef.current
    console.info(CLIENT_TAG, 'open clicked, input mounted:', Boolean(input))
    if (input) input.click()
  }, [])

  const openDoc = useCallback(
    async (id) => {
      setBusy(true)
      setError('')
      try {
        const data = await request(API_PATHS.doc(id, prefs.langOut))
        setDoc(data.doc)
        setPage(1)
        setJob(null)
        rememberOpenedDoc(data.doc.id)
      } catch (failure) {
        setError(failure.message)
      } finally {
        setBusy(false)
      }
    },
    [prefs.langOut, rememberOpenedDoc],
  )

  const translate = useCallback(
    async (pages, force) => {
      if (!doc) return
      console.info(
        CLIENT_TAG,
        'translate requested',
        Array.isArray(pages) && pages.length ? pages.join(',') : 'all',
        force ? 'force' : '',
      )
      if (!prefs.provider || !prefs.dshModel) {
        setError(t('needKey'))
        setDrawer(true)
        return
      }
      setError('')
      try {
        const body = {
          source: 'dsh',
          provider: prefs.provider,
          model: prefs.dshModel,
          langOut: prefs.langOut,
          customPrompt: prefs.customPrompt,
          qps: prefs.qps,
          batchSize: prefs.batchSize,
          parallel: prefs.parallel,
        }
        if (Array.isArray(pages) && pages.length) body.pages = pages
        if (force) body.force = true
        const data = await request(API_PATHS.translate(doc.id), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        })
        doneRef.current = 0
        setJob(data.job)
        refreshDoc(doc.id, prefs.langOut)
      } catch (failure) {
        console.warn(CLIENT_TAG, 'translate failed', failure.message)
        setError(failure.message)
        if (failure.code === 'ENV_NOT_READY') {
          setEnv(failure.probe || env)
          setDrawer(true)
        }
        if (failure.code === 'MODEL_UNAVAILABLE') setDrawer(true)
      }
    },
    [doc, prefs, refreshDoc, env],
  )

  const stopJob = useCallback(async () => {
    if (!job) return
    try {
      const data = await request(API_PATHS.jobCancel(job.id), { method: 'POST' })
      setJob(data.job)
    } catch (failure) {
      setError(failure.message)
    }
  }, [job])

  const installEnv = useCallback(async () => {
    setError('')
    try {
      await request(API_PATHS.envInstall, { method: 'POST' })
      await refreshEnv()
    } catch (failure) {
      setError(failure.message)
    }
  }, [refreshEnv])

  /** 滚动容器的 scrollTop → 当前页；同步/分栏两种布局共用。 */
  const syncPageFromScroll = useCallback(
    (container) => {
      if (!container || !doc) return
      const max = Math.max(1, container.scrollHeight - container.clientHeight)
      const ratio = Math.min(1, Math.max(0, container.scrollTop / max))
      const nextPage = Math.min(doc.pages, Math.max(1, Math.round(ratio * (doc.pages - 1)) + 1))
      setPage((prev) => (prev === nextPage ? prev : nextPage))
    },
    [doc],
  )

  const goPage = useCallback(
    (target) => {
      if (!doc) return
      const clamped = Math.min(doc.pages, Math.max(1, target))
      const now = performance.now()
      // 用「元素在滚动容器里的相对位置」定位；offsetTop 在分栏布局下参照的是
      // .bdoc-main 而不是滚动容器，会把页眉高度算进去。
      const scrollTo = (container, side) => {
        if (!container) return
        const node = container.querySelector('[data-page="' + clamped + '"]')
        if (!node) return
        const top = node.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop
        const targetTop = Math.max(0, top)
        syncGuard.current[side] = { top: targetTop, left: container.scrollLeft, at: now }
        container.scrollTop = targetTop
      }
      if (unifiedSync && syncScrollRef.current) {
        scrollTo(syncScrollRef.current, 'left')
      } else {
        scrollTo(leftRef.current, 'left')
        scrollTo(rightRef.current, 'right')
      }
      setPage(clamped)
    },
    [doc, unifiedSync],
  )

  const onUnifiedScroll = useCallback(
    (event) => {
      const scroller = (event && event.currentTarget) || syncScrollRef.current
      if (!scroller || !doc) return
      setCtxMenu(null)
      setPatchSel((prev) => (prev && prev.mode === 'bar' ? null : prev))
      if (pageRaf.current) return
      pageRaf.current = window.requestAnimationFrame(() => {
        pageRaf.current = 0
        syncPageFromScroll(scroller)
      })
    },
    [doc, syncPageFromScroll],
  )

  const onScroll = useCallback(
    (event) => {
      const container = (event && event.currentTarget) || leftRef.current
      if (!container || !doc) return
      const side = container === rightRef.current ? 'right' : 'left'
      const now = performance.now()
      const guard = syncGuard.current[side]
      if (
        guard &&
        now - guard.at < 150 &&
        Math.abs(container.scrollTop - guard.top) <= 2 &&
        Math.abs(container.scrollLeft - guard.left) <= 2
      ) {
        syncGuard.current[side] = null
        return
      }
      syncGuard.current[side] = null

      if (prefs.syncScroll) {
        const otherSide = side === 'left' ? 'right' : 'left'
        const other = otherSide === 'right' ? rightRef.current : leftRef.current
        if (other) {
          const max = Math.max(1, container.scrollHeight - container.clientHeight)
          const otherMax = Math.max(0, other.scrollHeight - other.clientHeight)
          const targetTop = unifiedSync
            ? other.scrollTop
            : Math.abs(otherMax - max) < 4
              ? container.scrollTop
              : container.scrollTop * (otherMax / max)
          const maxLeft = Math.max(0, container.scrollWidth - container.clientWidth)
          const otherMaxLeft = Math.max(0, other.scrollWidth - other.clientWidth)
          const targetLeft =
            maxLeft > 0 && otherMaxLeft > 0
              ? Math.abs(otherMaxLeft - maxLeft) < 4
                ? container.scrollLeft
                : container.scrollLeft * (otherMaxLeft / maxLeft)
              : other.scrollLeft
          const movedTop = !unifiedSync && Math.abs(other.scrollTop - targetTop) >= 0.5
          const movedLeft = Math.abs(other.scrollLeft - targetLeft) >= 0.5
          if (movedTop || movedLeft) {
            syncGuard.current[otherSide] = { top: targetTop, left: targetLeft, at: now }
            if (movedTop) other.scrollTop = targetTop
            if (movedLeft) other.scrollLeft = targetLeft
          }
        }
      }

      if (!unifiedSync && !pageRaf.current) {
        pageRaf.current = window.requestAnimationFrame(() => {
          pageRaf.current = 0
          syncPageFromScroll(container)
        })
      }
    },
    [doc, prefs.syncScroll, unifiedSync, syncPageFromScroll],
  )

  const exportPdf = useCallback(() => {
    if (!doc) return
    if (translatedMap.size === 0) {
      setError(t('noTranslated'))
      return
    }
    const url = API + API_PATHS.exportPdf(doc.id, prefs.langOut)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.rel = 'noopener'
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
  }, [doc, prefs.langOut, translatedMap])

  const clearCache = useCallback(async () => {
    if (!doc) return
    try {
      await request(API_PATHS.cacheClear, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: doc.id }),
      })
      await refreshDoc(doc.id, prefs.langOut)
      setError(t('clearCacheDone'))
    } catch (failure) {
      setError(failure.message)
    }
  }, [doc, prefs.langOut, refreshDoc])

  const removeDoc = useCallback(async () => {
    if (!doc) return
    try {
      await request(API_PATHS.doc(doc.id), { method: 'DELETE' })
      setDoc(null)
      setJob(null)
      removeStored(docKey)
      setRecentIds((current) => {
        const next = current.filter((item) => item !== doc.id)
        writeIdList(recentKey, next, RECENT_LIMIT)
        return next
      })
      setOpenTabIds((current) => {
        const next = current.filter((item) => item !== doc.id)
        writeIdList(openTabsKey, next, OPEN_TAB_LIMIT)
        return next
      })
      refreshDocs()
    } catch (failure) {
      setError(failure.message)
    }
  }, [doc, refreshDocs, docKey, recentKey, openTabsKey])

  const translatedCount = translatedMap.size
  const canTranslate = !!doc && (!job || job.status === 'done' || job.status === 'error' || job.status === 'cancelled')

  const jobActive = !!job && (job.status === 'running' || job.status === 'queued')

  const closeOpenTab = (id, event) => {
    if (event) event.stopPropagation()
    const current = openTabIds.filter((item) => item !== id)
    writeIdList(openTabsKey, current, OPEN_TAB_LIMIT)
    setOpenTabIds(current)
    if (activeTabId !== id && (!doc || doc.id !== id)) return
    const index = openTabIds.indexOf(id)
    const nextId = current[Math.min(index, current.length - 1)]
    if (nextId) {
      setActiveTabId(nextId)
      openDoc(nextId)
    } else {
      setActiveTabId(null)
      setDoc(null)
      setJob(null)
      removeStored(docKey)
    }
  }

  useEffect(() => {
    if (!doc || !doc.id || jobActive) return undefined
    let alive = true
    const timer = window.setInterval(async () => {
      if (!alive || (typeof document !== 'undefined' && document.hidden)) return
      try {
        const data = await request(API_PATHS.revisions(doc.id, prefs.langOut))
        if (!alive || !Array.isArray(data.translated)) return
        setDoc((current) => {
          if (!current || current.id !== doc.id) return current
          const curSig = (Array.isArray(current.translated) ? current.translated : [])
            .map((entry) => entry.page + ':' + entry.v)
            .join(',')
          if (curSig === String(data.signature || '')) return current
          return { ...current, translated: data.translated }
        })
      } catch (failure) {
        /* best-effort hot refresh */
      }
    }, 2500)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [doc && doc.id, prefs.langOut, jobActive])

  useEffect(() => {
    if (!doc) autoRef.current = ''
    setPatchSel(null)
    setCtxMenu(null)
    setUndoPages([])
  }, [doc && doc.id, prefs.langOut])

  useEffect(() => {
    if (!patchMode && !patchSel && !ctxMenu) return undefined
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      if (ctxMenu) setCtxMenu(null)
      else if (patchSel) setPatchSel(null)
      else if (patchMode) setPatchMode(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [patchMode, patchSel, ctxMenu])

  const updatePageVersion = useCallback((pageNum, nextVersion) => {
    setDoc((current) => {
      if (!current) return current
      const list = Array.isArray(current.translated) ? current.translated.slice() : []
      const idx = list.findIndex((item) => item.page === pageNum)
      if (idx >= 0) list[idx] = { page: pageNum, v: nextVersion }
      else list.push({ page: pageNum, v: nextVersion })
      return { ...current, translated: list }
    })
  }, [])

  const runRegionPatch = useCallback(
    async (mode, text) => {
      if (!doc || !patchSel) return
      setPatchSel((prev) => (prev ? { ...prev, applying: true, err: '' } : prev))
      try {
        const data = await request(API_PATHS.pageAction(doc.id, patchSel.page, 'patch'), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            langOut: prefs.langOut,
            mode,
            rect: patchSel.pdfRect,
            text: mode === 'text' ? text : undefined,
          }),
        })
        updatePageVersion(patchSel.page, data.v)
        setUndoPages((prev) => [...prev.filter((p) => p !== patchSel.page), patchSel.page])
        setPatchSel(null)
      } catch (failure) {
        setPatchSel((prev) => (prev ? { ...prev, applying: false, err: failure.message || '修补失败' } : prev))
      }
    },
    [doc, patchSel, prefs.langOut, updatePageVersion],
  )

  const runRegionRetranslate = useCallback(
    async (targetSel, overrideHint) => {
      if (!doc || !targetSel) return
      const hintValue = overrideHint !== undefined ? overrideHint : targetSel.hint || ''
      setPatchSel((prev) => (prev ? { ...prev, mode: 'edit', loading: true, err: '' } : prev))
      try {
        const transPageEl =
          rightRef.current && rightRef.current.querySelector('[data-page="' + targetSel.page + '"] canvas')
        const origPageEl =
          leftRef.current && leftRef.current.querySelector('[data-page="' + targetSel.page + '"] canvas')
        const transImage = cropCanvasRegion(transPageEl, targetSel.screenRect, 0.12)
        let origImage = cropCanvasRegion(origPageEl, targetSel.screenRect, 0.12)
        if (!origImage && origPdfDoc) {
          origImage = await renderOrigRegionImage(origPdfDoc, targetSel.page, targetSel.pdfRect)
        }
        const data = await request(API_PATHS.pageAction(doc.id, targetSel.page, 'retranslate-region'), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            langOut: prefs.langOut,
            provider: prefs.provider,
            model: prefs.dshModel,
            rect: targetSel.pdfRect,
            origImage,
            transImage,
            hint: hintValue,
          }),
        })
        setPatchSel((prev) =>
          prev && prev.id === targetSel.id
            ? {
                ...prev,
                loading: false,
                text: data.text || prev.text,
                usedVision: !!data.usedVision,
                imageFormat: data.imageFormat || '',
                visionError: data.visionError || '',
                err: '',
              }
            : prev,
        )
      } catch (failure) {
        setPatchSel((prev) =>
          prev && prev.id === targetSel.id
            ? { ...prev, loading: false, err: failure.message || '重译失败，可直接手动输入' }
            : prev,
        )
      }
    },
    [doc, origPdfDoc, prefs.langOut, prefs.provider, prefs.dshModel],
  )

  const undoPatch = useCallback(
    async (specificPage) => {
      if (!doc) return
      const pageNum = specificPage || undoPages[undoPages.length - 1]
      if (!pageNum) return
      setError('')
      try {
        const data = await request(API_PATHS.pageAction(doc.id, pageNum, 'undo'), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ langOut: prefs.langOut }),
        })
        updatePageVersion(pageNum, data.v)
        setUndoPages((prev) => prev.filter((p) => p !== pageNum))
      } catch (failure) {
        setError(failure.message)
      }
    },
    [doc, undoPages, prefs.langOut, updatePageVersion],
  )

  const onTransContextMenu = useCallback(
    (event) => {
      if (!doc) return
      const pageEl = event.target && event.target.closest ? event.target.closest('.bdoc-page') : null
      if (!pageEl) return
      const pageNum = Number.parseInt(pageEl.getAttribute('data-page') || '', 10)
      if (!Number.isFinite(pageNum) || !translatedMap.has(pageNum)) return
      event.preventDefault()
      setPatchSel(null)
      setCtxMenu({ page: pageNum, x: event.clientX, y: event.clientY })
    },
    [doc, translatedMap],
  )

  useEffect(() => {
    if (!patchMode) return undefined
    const node = rightRef.current
    if (!node) return undefined
    let box = null
    let pageEl = null
    let pageNum = 0
    let pageRect = null
    let startX = 0
    let startY = 0
    const clampX = (v) => Math.max(pageRect.left, Math.min(pageRect.right, v))
    const clampY = (v) => Math.max(pageRect.top, Math.min(pageRect.bottom, v))
    const down = (event) => {
      if (event.button !== 0) return
      const targetPage = event.target && event.target.closest ? event.target.closest('.bdoc-page') : null
      if (!targetPage) return
      const num = Number.parseInt(targetPage.getAttribute('data-page') || '', 10)
      if (!Number.isFinite(num) || !translatedMap.has(num)) return
      pageEl = targetPage
      pageNum = num
      pageRect = pageEl.getBoundingClientRect()
      if (!(pageRect.width > 0) || !(pageRect.height > 0)) return
      setPatchSel(null)
      setCtxMenu(null)
      startX = clampX(event.clientX)
      startY = clampY(event.clientY)
      box = document.createElement('div')
      box.className = 'bdoc-patchbox'
      document.body.appendChild(box)
      event.preventDefault()
    }
    const move = (event) => {
      if (!box || !pageRect) return
      const curX = clampX(event.clientX)
      const curY = clampY(event.clientY)
      box.style.left = Math.min(startX, curX) + 'px'
      box.style.top = Math.min(startY, curY) + 'px'
      box.style.width = Math.abs(curX - startX) + 'px'
      box.style.height = Math.abs(curY - startY) + 'px'
    }
    const up = (event) => {
      if (!box || !pageRect) return
      box.remove()
      box = null
      const curX = clampX(event.clientX)
      const curY = clampY(event.clientY)
      const left = Math.min(startX, curX)
      const top = Math.min(startY, curY)
      const width = Math.abs(curX - startX)
      const height = Math.abs(curY - startY)
      const curRect = pageRect
      const num = pageNum
      pageEl = null
      pageRect = null
      if (width < 10 || height < 10) return
      const screenRect = [
        (left - curRect.left) / curRect.width,
        (top - curRect.top) / curRect.height,
        (left + width - curRect.left) / curRect.width,
        (top + height - curRect.top) / curRect.height,
      ]
      const pdfRect = unrotateNormalizedRect(screenRect, rotate)
      setPatchSel({
        id: Date.now(),
        page: num,
        screenRect,
        pdfRect,
        viewBox: { left, top, right: left + width, bottom: top + height, width, height },
        mode: 'bar',
        text: '',
        hint: '',
        loading: false,
        applying: false,
        usedVision: null,
        err: '',
      })
    }
    node.addEventListener('mousedown', down)
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
    return () => {
      node.removeEventListener('mousedown', down)
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', up)
      if (box) box.remove()
    }
  }, [patchMode, doc && doc.id, unifiedSync, layout, rotate, translatedMap])

  useEffect(() => {
    if (!hand) return undefined
    const nodes = [leftRef.current, rightRef.current].filter(Boolean)
    const cleanups = nodes.map((node) => {
      const yNode = unifiedSync && syncScrollRef.current ? syncScrollRef.current : node
      let active = false
      let x = 0
      let y = 0
      let left = 0
      let top = 0
      const down = (event) => {
        if (event.button !== 0) return
        active = true
        x = event.clientX
        y = event.clientY
        left = node.scrollLeft
        top = yNode.scrollTop
        node.classList.add('is-panning')
        event.preventDefault()
      }
      const move = (event) => {
        if (!active) return
        node.scrollLeft = left - (event.clientX - x)
        yNode.scrollTop = top - (event.clientY - y)
      }
      const up = () => {
        active = false
        node.classList.remove('is-panning')
      }
      node.addEventListener('mousedown', down)
      window.addEventListener('mousemove', move)
      window.addEventListener('mouseup', up)
      return () => {
        node.removeEventListener('mousedown', down)
        window.removeEventListener('mousemove', move)
        window.removeEventListener('mouseup', up)
        node.classList.remove('is-panning')
      }
    })
    return () => cleanups.forEach((cleanup) => cleanup())
  }, [hand, doc && doc.id, unifiedSync, layout])

  useEffect(() => {
    if (!marquee) return undefined
    const nodes = [leftRef.current, rightRef.current].filter(Boolean)
    const cleanups = nodes.map((node) => {
      const yNode = unifiedSync && syncScrollRef.current ? syncScrollRef.current : node
      let box = null
      let startX = 0
      let startY = 0
      const down = (event) => {
        if (event.button !== 0) return
        startX = event.clientX
        startY = event.clientY
        box = document.createElement('div')
        box.className = 'bdoc-marquee'
        document.body.appendChild(box)
        event.preventDefault()
      }
      const move = (event) => {
        if (!box) return
        const left = Math.min(startX, event.clientX)
        const top = Math.min(startY, event.clientY)
        box.style.left = left + 'px'
        box.style.top = top + 'px'
        box.style.width = Math.abs(event.clientX - startX) + 'px'
        box.style.height = Math.abs(event.clientY - startY) + 'px'
      }
      const up = (event) => {
        if (!box) return
        box.remove()
        box = null
        const rect = node.getBoundingClientRect()
        const yRect = yNode.getBoundingClientRect()
        const x = Math.min(startX, event.clientX) - rect.left
        const y = Math.min(startY, event.clientY) - yRect.top
        const width = Math.abs(event.clientX - startX)
        const height = Math.abs(event.clientY - startY)
        if (width < 12 || height < 12) return
        setZoom((value) => {
          const fit = Math.min(node.clientWidth / width, yNode.clientHeight / height)
          const next = Math.round(Math.min(8, Math.max(0.5, value * fit)) * 10) / 10
          const scale = value > 0 ? next / value : 1
          const left = (node.scrollLeft + x) * scale
          const top = (yNode.scrollTop + y) * scale
          if (next === value) {
            node.scrollLeft = left
            yNode.scrollTop = top
            marqueeScroll.current = null
          } else {
            marqueeScroll.current = { node, yNode, left, top }
          }
          writeZoom(surface, next)
          return next
        })
      }
      node.addEventListener('mousedown', down)
      window.addEventListener('mousemove', move)
      window.addEventListener('mouseup', up)
      return () => {
        node.removeEventListener('mousedown', down)
        window.removeEventListener('mousemove', move)
        window.removeEventListener('mouseup', up)
        if (box) box.remove()
      }
    })
    return () => cleanups.forEach((cleanup) => cleanup())
  }, [marquee, doc && doc.id, surface, unifiedSync, layout])

  useEffect(() => {
    const pending = marqueeScroll.current
    if (!pending || !pending.node) return
    pending.node.scrollLeft = pending.left
    ;(pending.yNode || pending.node).scrollTop = pending.top
    marqueeScroll.current = null
  }, [zoom])

  useEffect(() => {
    if (!doc || !prefs.autoTranslate) return
    if (autoRef.current === doc.id) return
    if (jobActive) return
    if (translatedCount >= doc.pages) {
      autoRef.current = doc.id
      return
    }
    autoRef.current = doc.id
    console.info(CLIENT_TAG, 'auto translate on open', doc.id, 'pages=' + doc.pages)
    translate(null).catch(() => {})
  }, [doc && doc.id, prefs.autoTranslate, jobActive, translatedCount, translate])

  const banner =
    env && !env.ready
      ? h(
          'div',
          { className: 'bdoc-banner' },
          h(
            'span',
            { className: 'bdoc-banner-text' },
            '⚠ ' + t('notReady') + (env.missing && env.missing.length ? '：' + env.missing.join(', ') : ''),
          ),
          h(
            'button',
            {
              className: 'bdoc-tbtn bdoc-tbtn-primary',
              type: 'button',
              onClick: installEnv,
              disabled: env.installing,
            },
            env.installing ? t('installing') : t('install'),
          ),
        )
      : null

  const origPages = h(OrigPageList, {
    doc,
    pdfDoc: origPdfDoc,
    rotate,
    hand,
    marquee,
    containerRef: leftRef,
    observeRootRef: unifiedSync ? syncScrollRef : null,
    unified: unifiedSync,
    onScroll,
  })

  const transPages = h(TransPageList, {
    doc,
    langOut: prefs.langOut,
    translatedMap,
    jobActive,
    jobPages: job && job.pages,
    jobBusy: !!job,
    rotate,
    hand,
    marquee,
    patchMode,
    containerRef: rightRef,
    observeRootRef: unifiedSync ? syncScrollRef : null,
    unified: unifiedSync,
    onScroll,
    onTranslatePage: translate,
    onPageContextMenu: onTransContextMenu,
  })

  const stepZoom = (delta) => {
    setZoom((value) => {
      const next = Math.round(Math.min(8, Math.max(0.5, value + delta)) * 10) / 10
      writeZoom(surface, next)
      return next
    })
  }
  const zoomControl = (withPatch) =>
    h(ViewBar, {
      zoom: zoom,
      hand: hand,
      marquee: marquee,
      patchMode: withPatch ? patchMode : false,
      canUndo: withPatch ? undoPages.length > 0 : false,
      onStep: stepZoom,
      onPan: () => {
        setHand((value) => !value)
        setMarquee(false)
        setPatchMode(false)
        setPatchSel(null)
      },
      onMarquee: () => {
        setMarquee((value) => !value)
        setHand(false)
        setPatchMode(false)
        setPatchSel(null)
      },
      onPatch: withPatch
        ? () => {
            setPatchMode((value) => !value)
            setHand(false)
            setMarquee(false)
            setPatchSel(null)
            setCtxMenu(null)
          }
        : null,
      onUndo: withPatch ? () => undoPatch() : null,
      onRefresh: () => {
        setZoom(1)
        writeZoom(surface, 1)
        setRotate(0)
        setPatchSel(null)
        ;[syncScrollRef.current, leftRef.current, rightRef.current].forEach((node) => {
          if (!node) return
          node.scrollLeft = 0
          node.scrollTop = 0
        })
      },
    })
  const origHead = h(
    'div',
    { className: 'bdoc-pane-head' },
    h('span', null, t('original')),
    h('span', { className: 'bdoc-spacer' }),
    zoomControl(false),
  )
  const transHead = h(
    'div',
    { className: 'bdoc-pane-head' },
    h('span', null, t('translated')),
    h('span', { className: 'bdoc-spacer' }),
    jobActive
      ? h(
          'span',
          { className: 'bdoc-headprog', title: job.current || job.detail || '' },
          t('translatingProgress', { done: translatedCount, total: doc ? doc.pages : 0 }),
        )
      : null,
    zoomControl(true),
  )
  const origPane = h('div', { className: 'bdoc-pane' }, origHead, origPages)
  const transPane = h('div', { className: 'bdoc-pane' }, transHead, transPages)

  const stacked = layout === 'tb' || layout === 'bt'
  const single = layout === 'orig' || layout === 'trans'
  const showOrig = layout !== 'trans'
  const showTrans = layout !== 'orig'
  const origFirst = layout === 'lr' || layout === 'tb' || layout === 'orig'
  const panes = []
  if (unifiedSync) {
    panes.push(
      h(
        'div',
        { key: 'sync', className: 'bdoc-sync-wrap' },
        h(
          'div',
          { className: 'bdoc-sync-heads' },
          h('div', { className: 'bdoc-sync-head' }, origFirst ? origHead : transHead),
          h('div', { className: 'bdoc-sync-head' }, origFirst ? transHead : origHead),
        ),
        h(
          'div',
          {
            className: 'bdoc-sync-scroll' + (zoom > 1 ? ' is-zoomed' : ''),
            ref: syncScrollRef,
            onScroll: onUnifiedScroll,
          },
          h(
            'div',
            { className: 'bdoc-sync-cols' },
            origFirst ? origPages : transPages,
            origFirst ? transPages : origPages,
          ),
        ),
      ),
    )
  } else if (origFirst) {
    if (showOrig) panes.push(origPane)
    if (showTrans) panes.push(transPane)
  } else {
    if (showTrans) panes.push(transPane)
    if (showOrig) panes.push(origPane)
  }
  const closeNav = () => {
    setNavOpen(false)
    writeNav(surface, { open: false, mode: navMode })
  }
  const body = doc
    ? h(
        'div',
        {
          className: 'bdoc-main' + (stacked ? ' is-stack' : '') + (single ? ' is-single' : ''),
          style: { '--bdoc-zoom': String(zoom) },
        },
        h('div', { className: 'bdoc-reader' }, panes),
        navOpen
          ? h(
              Fragment,
              null,
              h('div', { className: 'bdoc-navmask', onClick: closeNav }),
              h(NavDrawer, {
                docId: doc.id,
                pdfDoc: origPdfDoc,
                pages: doc.pages,
                page,
                outline,
                mode: navMode,
                translated: translatedMap,
                onGo: goPage,
                onClose: closeNav,
                onMode: (mode) => {
                  setNavMode(mode)
                  writeNav(surface, { open: true, mode })
                },
              }),
            )
          : null,
      )
    : h(DocList, {
        docs: pickRecent(docs, recentIds),
        onOpen: openDoc,
        onPick: pickFile,
        onFile: uploadFile,
        busy,
        hint: surface === 'tab' ? t('emptyHintTab') : t('emptyHint'),
      })

  const menuItem = (label, action, disabled) =>
    h(
      'button',
      {
        className: 'bdoc-menuitem',
        type: 'button',
        disabled: !!disabled,
        onClick: () => {
          setMenuOpen(false)
          action()
        },
      },
      label,
    )

  const menu = menuOpen
    ? h(
        Fragment,
        null,
        h('div', { className: 'bdoc-menu-backdrop', onClick: () => setMenuOpen(false) }),
        h(
          'div',
          { className: 'bdoc-menu' },
          doc ? menuItem('＋ ' + t('open'), pickFile) : null,
          doc ? menuItem('⇩ ' + t('exportPdf'), exportPdf, translatedCount === 0) : null,
          menuItem('⚙ ' + t('settings'), () => setDrawer(true)),
          doc
            ? menuItem(t('backToList'), () => {
                setDoc(null)
                setJob(null)
              })
            : null,
        ),
      )
    : null

  if (surface === 'page' && !workspace) {
    return h(
      'div',
      { ref: rootRef, className: 'bdoc-root' },
      h(
        'div',
        { className: 'bdoc-welcome' },
        h(
          'div',
          { className: 'bdoc-home' },
          h('h1', { className: 'bdoc-hero-title' }, t('bindWorkspace')),
          h('p', { className: 'bdoc-hero-hint' }, t('workspaceHint')),
          h(
            'button',
            {
              className: 'bdoc-btn bdoc-btn-primary',
              type: 'button',
              disabled: workspaceBusy,
              onClick: pickWorkspace,
            },
            workspaceBusy ? t('opening') : t('chooseWorkspace'),
          ),
          error ? h('div', { className: 'bdoc-err', onClick: () => setError('') }, '⚠ ' + error) : null,
        ),
      ),
    )
  }

  return h(
    'div',
    { ref: rootRef, className: 'bdoc-root' + (surface === 'tab' ? ' is-tab' : '') + (narrow ? ' is-narrow' : '') },
    h('input', {
      ref: fileRef,
      type: 'file',
      accept: 'application/pdf,.pdf',
      style: { display: 'none' },
      onChange: openFile,
    }),
    h(
      'div',
      { className: 'bdoc-top' },
      doc ? null : h('span', { className: 'bdoc-topname' }, t('panel')),
      doc
        ? h(
            'button',
            {
              type: 'button',
              className: 'bdoc-iconbtn' + (navOpen ? ' is-on' : ''),
              title: t('navOutline'),
              'aria-label': t('navOutline'),
              onClick: () => {
                setLayoutOpen(false)
                setMenuOpen(false)
                setNavOpen((value) => {
                  const next = !value
                  writeNav(surface, { open: next, mode: navMode })
                  return next
                })
              },
            },
            h(NavIcon, { kind: 'outline' }),
          )
        : null,
      doc
        ? h(LayoutPicker, {
            value: layout,
            open: layoutOpen,
            onToggle: () => {
              setMenuOpen(false)
              setNavOpen(false)
              setLayoutOpen((value) => !value)
            },
            onPick: (mode) => {
              setLayout(mode)
              setLayoutOpen(false)
              writeLayout(surface, mode)
            },
          })
        : null,
      h('span', { className: 'bdoc-spacer' }),
      doc && canTranslate
        ? h(
            'button',
            { className: 'bdoc-btn bdoc-translate', type: 'button', onClick: () => translate(null) },
            h(SparkIcon),
            h('span', null, t('translateAll')),
          )
        : null,
      jobActive
        ? h(
            'span',
            { className: 'bdoc-jobpill', title: (job.current ? job.current + ' · ' : '') + (job.detail || '') },
            '● ' + job.done + '/' + (job.total || 0),
          )
        : null,
      doc && jobActive
        ? h(
            'button',
            { className: 'bdoc-btn bdoc-btn-danger', type: 'button', title: t('stop'), onClick: stopJob },
            '■',
          )
        : null,
      doc
        ? h(
            'button',
            {
              type: 'button',
              className: 'bdoc-iconbtn',
              title: t('exportPdf'),
              'aria-label': t('exportPdf'),
              disabled: translatedCount === 0,
              onClick: exportPdf,
            },
            h(DownloadIcon),
          )
        : null,
      h(
        'button',
        {
          className: 'bdoc-iconbtn',
          type: 'button',
          title: t('menu'),
          onClick: () => {
            setLayoutOpen(false)
            setNavOpen(false)
            setMenuOpen((value) => !value)
          },
        },
        '⋯',
      ),
    ),
    h(
      'div',
      { className: 'bdoc-doctabs' },
      h(
        'div',
        { className: 'bdoc-doctabs-scroll', role: 'tablist' },
        openTabIds.map((id) => {
          const known = docs.find((item) => item.id === id) || (doc && doc.id === id ? doc : null)
          const name = known && known.name ? known.name : id.slice(0, 8)
          const active = activeTabId === id
          return h(
            'button',
            {
              key: id,
              type: 'button',
              role: 'tab',
              className: 'bdoc-doctab' + (active ? ' is-on' : ''),
              title: name,
              'aria-selected': active ? 'true' : 'false',
              onClick: () => {
                if (active) return
                setActiveTabId(id)
                openDoc(id)
              },
            },
            h('span', null, name),
            h(
              'span',
              {
                className: 'bdoc-doctab-x',
                title: t('closeDocTab'),
                onClick: (event) => closeOpenTab(id, event),
              },
              '×',
            ),
          )
        }),
        h(
          'button',
          {
            type: 'button',
            className: 'bdoc-doctab-add',
            title: t('open'),
            'aria-label': t('open'),
            onClick: pickFile,
          },
          '+',
        ),
      ),
    ),
    banner,
    error ? h('div', { className: 'bdoc-err', onClick: () => setError('') }, '⚠ ' + error) : null,
    body,
    menu,
    patchSel
      ? h(PatchPopover, {
          sel: patchSel,
          onRestore: () => runRegionPatch('restore'),
          onStartRewrite: () => runRegionRetranslate(patchSel),
          onRegenerate: () => runRegionRetranslate(patchSel, patchSel.hint),
          onApplyText: () => runRegionPatch('text', patchSel.text),
          onChangeText: (text) => setPatchSel((prev) => (prev ? { ...prev, text } : prev)),
          onChangeHint: (hint) => setPatchSel((prev) => (prev ? { ...prev, hint } : prev)),
          onClose: () => setPatchSel(null),
        })
      : null,
    ctxMenu
      ? h(
          Fragment,
          null,
          h('div', {
            className: 'bdoc-ctxmask',
            onClick: () => setCtxMenu(null),
            onContextMenu: (e) => {
              e.preventDefault()
              setCtxMenu(null)
            },
          }),
          h(
            'div',
            {
              className: 'bdoc-ctxmenu',
              style: {
                left: Math.min((typeof window !== 'undefined' ? window.innerWidth : 1200) - 180, ctxMenu.x) + 'px',
                top: Math.min((typeof window !== 'undefined' ? window.innerHeight : 800) - 130, ctxMenu.y) + 'px',
              },
            },
            h(
              'button',
              {
                type: 'button',
                className: 'bdoc-ctxitem',
                onClick: () => {
                  setCtxMenu(null)
                  setPatchMode(true)
                  setHand(false)
                  setMarquee(false)
                },
              },
              t('patchRegion'),
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'bdoc-ctxitem',
                disabled: jobActive,
                onClick: () => {
                  const p = ctxMenu.page
                  setCtxMenu(null)
                  translate([p], true)
                },
              },
              t('retranslatePage'),
            ),
            undoPages.includes(ctxMenu.page)
              ? h(
                  'button',
                  {
                    type: 'button',
                    className: 'bdoc-ctxitem',
                    onClick: () => {
                      const p = ctxMenu.page
                      setCtxMenu(null)
                      undoPatch(p)
                    },
                  },
                  t('patchUndo'),
                )
              : null,
          ),
        )
      : null,
    drawer
      ? h(SettingsDrawer, {
          prefs,
          setPrefs,
          env,
          models,
          jobActive,
          onInstall: installEnv,
          onCheck: () => refreshEnv(true),
          onClearCache: clearCache,
          onDelete: removeDoc,
          onClose: () => setDrawer(false),
          workspace,
          onPickWorkspace: pickWorkspace,
          workspaceBusy,
        })
      : null,
  )
}

export function BabeldocMainPage() {
  return h(BabeldocPage, { surface: 'page' })
}

export function BabeldocTabPage(props) {
  return h(BabeldocPage, { surface: 'tab', sessionId: props && props.sessionId })
}
