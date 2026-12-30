import { API, API_PATHS } from './constants.js'
import { t } from './i18n.js'
import { isCancelError, loadPdfjs, openPdfTask } from './pdfjs.js'
import { h, memo, useEffect, useRef, useState } from './react.js'

export const FileCard = memo(function FileCard(props) {
  const doc = props.doc
  const canvasRef = useRef(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    let task = null
    let openedDoc = null
    let renderTask = null
    setFailed(false)
    ;(async () => {
      try {
        const lib = await loadPdfjs()
        if (cancelled) return
        task = openPdfTask(lib, API + API_PATHS.originalPdf(doc.id), {
          disableAutoFetch: true,
          disableStream: true,
        })
        openedDoc = await task.promise
        if (cancelled) return
        const page = await openedDoc.getPage(1)
        if (cancelled) return
        const base = page.getViewport({ scale: 1 })
        const dpr = Math.min(window.devicePixelRatio || 1, 2)
        const scale = (320 / Math.max(1, base.width)) * dpr
        const viewport = page.getViewport({ scale })
        const canvas = canvasRef.current
        if (!canvas) return
        canvas.width = Math.max(1, Math.floor(viewport.width))
        canvas.height = Math.max(1, Math.floor(viewport.height))
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        renderTask = page.render({ canvasContext: ctx, viewport })
        await renderTask.promise
      } catch (error) {
        if (!cancelled && !isCancelError(error)) setFailed(true)
      } finally {
        if (openedDoc) openedDoc.destroy().catch(() => {})
        else if (task) task.destroy().catch(() => {})
      }
    })()
    return () => {
      cancelled = true
      if (renderTask) {
        try {
          renderTask.cancel()
        } catch (e) {
          /* ignore */
        }
      }
      if (openedDoc) openedDoc.destroy().catch(() => {})
      else if (task) task.destroy().catch(() => {})
    }
  }, [doc.id])

  return h(
    'button',
    { type: 'button', className: 'bdoc-file', title: doc.name, onClick: () => props.onOpen(doc.id) },
    h(
      'span',
      { className: 'bdoc-file-preview' },
      failed ? h('span', { className: 'bdoc-file-mark', 'aria-hidden': 'true' }) : h('canvas', { ref: canvasRef }),
    ),
    h(
      'span',
      { className: 'bdoc-file-body' },
      h('span', { className: 'bdoc-file-name' }, doc.name),
      h('span', { className: 'bdoc-file-meta' }, t('docPages', { pages: doc.pages })),
    ),
  )
})

export function DocList(props) {
  const { docs, onOpen, onPick, onFile, busy } = props
  const [dragging, setDragging] = useState(false)
  const hasDocs = Array.isArray(docs) && docs.length > 0
  const onDrop = (event) => {
    event.preventDefault()
    setDragging(false)
    const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0]
    if (file && onFile) onFile(file)
  }
  const onDragLeave = (event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false)
  }
  return h(
    'div',
    {
      className: 'bdoc-welcome' + (dragging ? ' is-dragging' : ''),
      onDragOver: (event) => {
        event.preventDefault()
        setDragging(true)
      },
      onDragLeave,
      onDrop,
    },
    h(
      'div',
      { className: 'bdoc-home' },
      h(
        'div',
        { className: 'bdoc-home-head' },
        h('h1', { className: 'bdoc-hero-title' }, t('emptyTitle')),
        h('p', { className: 'bdoc-hero-hint' }, props.hint || t('emptyHint')),
        h(
          'button',
          { className: 'bdoc-btn bdoc-btn-primary', type: 'button', onClick: onPick, disabled: busy },
          t('open'),
        ),
      ),
      hasDocs
        ? h(
            'section',
            { className: 'bdoc-recent' },
            h('h2', { className: 'bdoc-recent-head' }, t('recent')),
            h(
              'div',
              { className: 'bdoc-filegrid' },
              docs.map((doc) => h(FileCard, { key: doc.id, doc: doc, onOpen: onOpen })),
            ),
          )
        : null,
    ),
    dragging ? h('div', { className: 'bdoc-dropmask' }, t('dropHint')) : null,
  )
}
