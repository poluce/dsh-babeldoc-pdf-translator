import { t } from './i18n.js'
import { isCancelError, useVisibilityRegistry } from './pdfjs.js'
import { h, memo, useEffect, useRef, useState } from './react.js'

export const PdfThumbItem = memo(function PdfThumbItem(props) {
  const { number, active, translated, pdfDoc, observe, onGo } = props
  const btnRef = useRef(null)
  const canvasRef = useRef(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const node = btnRef.current
    if (!node || !observe) return undefined
    return observe(node, setVisible)
  }, [observe])

  useEffect(() => {
    if (!visible || !pdfDoc) return undefined
    let cancelled = false
    let renderTask = null
    ;(async () => {
      try {
        const page = await pdfDoc.getPage(number)
        if (cancelled) return
        const base = page.getViewport({ scale: 1 })
        const dpr = Math.min(window.devicePixelRatio || 1, 2)
        const targetW = 140
        const scale = (targetW / Math.max(1, base.width)) * dpr
        const viewport = page.getViewport({ scale })
        const off = document.createElement('canvas')
        off.width = Math.max(1, Math.floor(viewport.width))
        off.height = Math.max(1, Math.floor(viewport.height))
        const offCtx = off.getContext('2d', { alpha: false })
        if (!offCtx) return
        offCtx.fillStyle = '#ffffff'
        offCtx.fillRect(0, 0, off.width, off.height)
        renderTask = page.render({ canvasContext: offCtx, viewport })
        await renderTask.promise
        if (cancelled) return
        const canvas = canvasRef.current
        if (!canvas) return
        canvas.width = off.width
        canvas.height = off.height
        const ctx = canvas.getContext('2d')
        if (ctx) ctx.drawImage(off, 0, 0)
        off.width = 0
        off.height = 0
      } catch (error) {
        if (!cancelled && !isCancelError(error)) {
          /* ignore transient thumb render failure */
        }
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
    }
  }, [visible, pdfDoc, number])

  return h(
    'button',
    {
      ref: btnRef,
      type: 'button',
      className: 'bdoc-thumb' + (active ? ' is-on' : ''),
      onClick: () => onGo(number),
    },
    h('span', { className: 'bdoc-thumb-frame' }, h('canvas', { ref: canvasRef })),
    translated ? h('span', { className: 'bdoc-thumb-dot' }) : null,
    h('span', { className: 'bdoc-thumb-no' }, number),
  )
})

export const NavDrawer = memo(function NavDrawer(props) {
  const mode = props.outline.length === 0 ? 'thumbs' : props.mode
  const current = props.outline.reduce((found, item) => (item.page <= props.page ? item : found), null)
  const listRef = useRef(null)
  const observeThumb = useVisibilityRegistry(listRef, '300px 0px')
  return h(
    'div',
    { className: 'bdoc-navdrawer' },
    h(
      'div',
      { className: 'bdoc-navdrawer-head' },
      h(
        'div',
        { className: 'bdoc-navtabs' },
        h(
          'button',
          {
            type: 'button',
            className: 'bdoc-navtab' + (mode === 'outline' ? ' is-on' : ''),
            disabled: props.outline.length === 0,
            onClick: () => props.onMode('outline'),
          },
          t('navOutline'),
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'bdoc-navtab' + (mode === 'thumbs' ? ' is-on' : ''),
            onClick: () => props.onMode('thumbs'),
          },
          t('navThumbs'),
        ),
      ),
      h('button', { type: 'button', className: 'bdoc-iconbtn', title: t('close'), onClick: props.onClose }, '✕'),
    ),
    mode === 'outline'
      ? h(
          'div',
          { className: 'bdoc-navlist' },
          props.outline.length === 0
            ? h('p', { className: 'bdoc-navempty' }, t('outlineEmpty'))
            : props.outline.map((item, index) =>
                h(
                  'button',
                  {
                    key: index + ':' + item.page + ':' + item.title,
                    type: 'button',
                    className: 'bdoc-outline' + (current === item ? ' is-on' : ''),
                    style: { paddingLeft: 10 + Math.min(item.level - 1, 2) * 14 + 'px' },
                    onClick: () => props.onGo(item.page),
                  },
                  h('span', { className: 'bdoc-outline-title' }, item.title),
                  h('span', { className: 'bdoc-outline-page' }, item.page),
                ),
              ),
        )
      : h(
          'div',
          { className: 'bdoc-thumblist', ref: listRef },
          Array.from({ length: props.pages }, (_, index) => {
            const number = index + 1
            return h(PdfThumbItem, {
              key: number,
              number,
              active: number === props.page,
              translated: !!(props.translated && props.translated.has(number)),
              pdfDoc: props.pdfDoc,
              observe: observeThumb,
              onGo: props.onGo,
            })
          }),
        ),
  )
})
