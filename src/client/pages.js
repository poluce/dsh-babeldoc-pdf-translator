import { API, API_PATHS, MAX_CANVAS_DIM } from './constants.js'
import { t } from './i18n.js'
import {
  acquireTransPage,
  dropCanvasRecord,
  isCancelError,
  loadPdfjs,
  markCanvasRendered,
  releaseTransPage,
  scheduleCanvasRender,
  updateCanvasVisibility,
  useVisibilityRegistry,
} from './pdfjs.js'
import { Fragment, h, memo, useCallback, useEffect, useMemo, useRef, useState } from './react.js'

export const PdfPageView = memo(function PdfPageView(props) {
  const { number, dim, rotate, observe, observeRootRef, pdfDoc, pdfUrl, pageIndex, missingNode } = props
  const boxRef = useRef(null)
  const canvasRef = useRef(null)
  const textRef = useRef(null)
  const cacheTokenRef = useRef(null)
  if (!cacheTokenRef.current) cacheTokenRef.current = {}
  const renderedSigRef = useRef('')
  const [visible, setVisible] = useState(false)
  const [boxWidth, setBoxWidth] = useState(0)
  const [pageObj, setPageObj] = useState(null)
  const [pdfLib, setPdfLib] = useState(null)

  const clearCanvasNow = useCallback(() => {
    renderedSigRef.current = ''
    const canvas = canvasRef.current
    if (canvas) {
      canvas.width = 0
      canvas.height = 0
    }
    const textDiv = textRef.current
    if (textDiv) textDiv.replaceChildren()
  }, [])

  useEffect(
    () => () => {
      dropCanvasRecord(cacheTokenRef.current)
      clearCanvasNow()
    },
    [clearCanvasNow],
  )

  useEffect(() => {
    const node = boxRef.current
    if (!node || !observe) return undefined
    return observe(node, setVisible)
  }, [observe])

  useEffect(() => {
    updateCanvasVisibility(cacheTokenRef.current, visible)
  }, [visible])

  useEffect(() => {
    const node = boxRef.current
    if (!node || !visible) return undefined
    let timer = null
    const measure = () => {
      const width = Math.round(node.clientWidth)
      if (width > 0) setBoxWidth((prev) => (prev === width ? prev : width))
    }
    measure()
    if (typeof ResizeObserver !== 'function') return undefined
    const ro = new ResizeObserver(() => {
      if (timer) window.clearTimeout(timer)
      timer = window.setTimeout(measure, 100)
    })
    ro.observe(node)
    return () => {
      if (timer) window.clearTimeout(timer)
      ro.disconnect()
    }
  }, [visible])

  useEffect(() => {
    if (!visible) {
      setPageObj(null)
      return undefined
    }
    if (pdfDoc) {
      let alive = true
      Promise.all([loadPdfjs(), pdfDoc.getPage(pageIndex || number)])
        .then(([lib, page]) => {
          if (!alive) return
          setPdfLib(lib)
          setPageObj(page)
        })
        .catch(() => {})
      return () => {
        alive = false
      }
    }
    if (pdfUrl) {
      let alive = true
      let acquired = false
      loadPdfjs()
        .then((lib) => {
          if (!alive) return null
          setPdfLib(lib)
          acquired = true
          return acquireTransPage(lib, pdfUrl)
        })
        .then((page) => {
          if (alive && page) setPageObj(page)
        })
        .catch(() => {})
      return () => {
        alive = false
        setPageObj(null)
        if (acquired) releaseTransPage(pdfUrl)
      }
    }
    setPageObj(null)
    return undefined
  }, [visible, pdfDoc, pdfUrl, pageIndex, number])

  useEffect(() => {
    if (!visible || !pageObj || !pdfLib) return undefined
    const measured = boxWidth > 0 ? boxWidth : boxRef.current ? Math.round(boxRef.current.clientWidth) : 0
    if (measured <= 0) return undefined
    const effectiveRotate = ((pageObj.rotate || 0) + (rotate || 0)) % 360
    const base = pageObj.getViewport({ scale: 1, rotation: effectiveRotate })
    if (!(base.width > 0) || !(base.height > 0)) return undefined
    const cssScale = measured / base.width
    const viewport = pageObj.getViewport({ scale: cssScale, rotation: effectiveRotate })
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const maxScaleByDim = Math.min(MAX_CANVAS_DIM / base.width, MAX_CANVAS_DIM / base.height)
    const outputScale = Math.max(0.5, Math.min(dpr, maxScaleByDim / Math.max(0.01, cssScale)))
    const pixelW = Math.max(1, Math.floor(viewport.width * outputScale))
    const pixelH = Math.max(1, Math.floor(viewport.height * outputScale))
    const docTag = pdfUrl || (pdfDoc && Array.isArray(pdfDoc.fingerprints) && pdfDoc.fingerprints[0]) || 'orig'
    const sig = docTag + ':' + number + ':' + pixelW + 'x' + pixelH + ':' + effectiveRotate
    const existingCanvas = canvasRef.current

    let cancelled = false
    let renderTask = null
    let textLayer = null
    let textTimer = 0

    const scheduleTextLayer = () => {
      textTimer = window.setTimeout(async () => {
        textTimer = 0
        if (cancelled) return
        const textDiv = textRef.current
        if (!textDiv || typeof pdfLib.TextLayer !== 'function') return
        try {
          textDiv.replaceChildren()
          textDiv.style.setProperty('--scale-factor', String(cssScale))
          textLayer = new pdfLib.TextLayer({
            textContentSource: pageObj.streamTextContent(),
            container: textDiv,
            viewport,
          })
          await textLayer.render()
        } catch (textErr) {
          if (!cancelled && !isCancelError(textErr)) {
            /* ignore transient text layer error */
          }
        }
      }, 160)
    }

    if (
      renderedSigRef.current === sig &&
      existingCanvas &&
      existingCanvas.width === pixelW &&
      existingCanvas.height === pixelH
    ) {
      markCanvasRendered(cacheTokenRef.current, true, clearCanvasNow)
      if (textRef.current && textRef.current.childElementCount === 0) scheduleTextLayer()
      return () => {
        cancelled = true
        if (textTimer) window.clearTimeout(textTimer)
        if (textLayer) {
          try {
            textLayer.cancel()
          } catch (e) {
            /* ignore */
          }
        }
      }
    }

    const getPriority = () => {
      const box = boxRef.current
      const root = observeRootRef && observeRootRef.current
      if (!box) return 1
      const r = box.getBoundingClientRect()
      if (root) {
        const rr = root.getBoundingClientRect()
        return r.bottom >= rr.top - 40 && r.top <= rr.bottom + 40 ? 2 : 1
      }
      return r.bottom >= -40 && r.top <= window.innerHeight + 40 ? 2 : 1
    }

    scheduleCanvasRender(
      () => cancelled,
      getPriority,
      async () => {
        try {
          const off = document.createElement('canvas')
          off.width = pixelW
          off.height = pixelH
          const offCtx = off.getContext('2d', { alpha: false })
          if (!offCtx) return
          offCtx.fillStyle = '#ffffff'
          offCtx.fillRect(0, 0, pixelW, pixelH)
          const transform = outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : null
          renderTask = pageObj.render({ canvasContext: offCtx, viewport, transform })
          await renderTask.promise
          if (cancelled) {
            off.width = 0
            off.height = 0
            return
          }
          const canvas = canvasRef.current
          if (canvas) {
            canvas.width = pixelW
            canvas.height = pixelH
            const ctx = canvas.getContext('2d')
            if (ctx) ctx.drawImage(off, 0, 0)
            renderedSigRef.current = sig
            markCanvasRendered(cacheTokenRef.current, true, clearCanvasNow)
          }
          off.width = 0
          off.height = 0
          // Defer TextLayer DOM construction slightly so fast scrolling stays smooth.
          scheduleTextLayer()
        } catch (error) {
          if (!cancelled && !isCancelError(error)) {
            /* ignore transient render error */
          }
        }
      },
    )

    return () => {
      cancelled = true
      if (textTimer) window.clearTimeout(textTimer)
      if (renderTask) {
        try {
          renderTask.cancel()
        } catch (e) {
          /* ignore */
        }
      }
      if (textLayer) {
        try {
          textLayer.cancel()
        } catch (e) {
          /* ignore */
        }
      }
    }
  }, [visible, pageObj, pdfLib, boxWidth, rotate, pdfDoc, pdfUrl, number, observeRootRef, clearCanvasNow])

  const turned = rotate === 90 || rotate === 270
  let style
  if (dim && dim.w > 0 && dim.h > 0) {
    const w = turned ? dim.h : dim.w
    const hVal = turned ? dim.w : dim.h
    style = { aspectRatio: w + ' / ' + hVal }
  } else {
    style = { minHeight: '240px' }
  }

  return h(
    'div',
    { ref: boxRef, className: 'bdoc-page', 'data-page': number, style },
    missingNode
      ? missingNode
      : h(
          Fragment,
          null,
          h('canvas', { ref: canvasRef, className: 'bdoc-pdf-canvas' }),
          h('div', { ref: textRef, className: 'bdoc-textlayer textLayer' }),
        ),
  )
})

export const OrigPageList = memo(function OrigPageList(props) {
  const { doc, pdfDoc, rotate, hand, marquee, containerRef, observeRootRef, unified, onScroll } = props
  const effectiveRootRef = observeRootRef || containerRef
  const observe = useVisibilityRegistry(effectiveRootRef, '1400px 0px', unified ? 'sync' : 'split')
  const dims = doc && Array.isArray(doc.dims) ? doc.dims : null
  return h(
    'div',
    {
      className:
        'bdoc-pages' + (unified ? ' is-sync-col' : '') + (hand ? ' is-hand' : '') + (marquee ? ' is-marquee' : ''),
      ref: containerRef,
      onScroll,
    },
    doc
      ? Array.from({ length: doc.pages }, (_, index) => {
          const number = index + 1
          return h(PdfPageView, {
            key: doc.id + ':o:' + number,
            number,
            pageIndex: number,
            dim: dims ? dims[index] : null,
            rotate,
            observe,
            observeRootRef: effectiveRootRef,
            pdfDoc,
          })
        })
      : null,
  )
})

export const TransPageList = memo(function TransPageList(props) {
  const {
    doc,
    langOut,
    translatedMap,
    jobActive,
    jobPages,
    jobBusy,
    rotate,
    hand,
    marquee,
    patchMode,
    containerRef,
    observeRootRef,
    unified,
    onScroll,
    onTranslatePage,
    onPageContextMenu,
  } = props
  const effectiveRootRef = observeRootRef || containerRef
  const observe = useVisibilityRegistry(effectiveRootRef, '1400px 0px', unified ? 'sync' : 'split')
  const dims = doc && Array.isArray(doc.dims) ? doc.dims : null
  const jobPageSet = useMemo(() => {
    if (!jobActive || !Array.isArray(jobPages)) return null
    return new Set(jobPages)
  }, [jobActive, jobPages])
  return h(
    'div',
    {
      className:
        'bdoc-pages' +
        (unified ? ' is-sync-col' : '') +
        (hand ? ' is-hand' : '') +
        (marquee ? ' is-marquee' : '') +
        (patchMode ? ' is-patch' : ''),
      ref: containerRef,
      onScroll,
      onContextMenu: onPageContextMenu,
    },
    doc
      ? Array.from({ length: doc.pages }, (_, index) => {
          const number = index + 1
          const version = translatedMap.get(number)
          const busyPage = !!(jobPageSet && jobPageSet.has(number))
          const pdfUrl = version ? API + API_PATHS.pagePdf(doc.id, number, langOut, version) : ''
          const missingNode = version
            ? null
            : h(
                'div',
                { className: 'bdoc-page-missing' + (busyPage ? ' is-busy' : '') },
                busyPage
                  ? h(Fragment, null, h('span', { className: 'bdoc-spinner' }), h('span', null, t('translating')))
                  : h(
                      Fragment,
                      null,
                      h('span', null, t('untranslated')),
                      h(
                        'button',
                        {
                          className: 'bdoc-tbtn',
                          type: 'button',
                          onClick: () => onTranslatePage([number]),
                          disabled: jobBusy,
                        },
                        t('translatePage'),
                      ),
                    ),
              )
          return h(PdfPageView, {
            key: doc.id + ':t:' + number,
            number,
            dim: dims ? dims[index] : null,
            rotate,
            observe,
            observeRootRef: effectiveRootRef,
            pdfUrl,
            missingNode,
          })
        })
      : null,
  )
})
