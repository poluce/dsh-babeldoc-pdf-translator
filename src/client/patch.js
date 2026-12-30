import { t } from './i18n.js'
import { Fragment, h } from './react.js'

export function unrotateNormalizedRect(rect, rotate) {
  const [x0, y0, x1, y1] = rect
  const deg = (((rotate || 0) % 360) + 360) % 360
  if (deg === 90) return [y0, 1 - x1, y1, 1 - x0]
  if (deg === 180) return [1 - x1, 1 - y1, 1 - x0, 1 - y0]
  if (deg === 270) return [1 - y1, x0, 1 - y0, x1]
  return [x0, y0, x1, y1]
}

export function cropCanvasRegion(canvas, normRect, padRatio) {
  if (!canvas || !(canvas.width > 0) || !(canvas.height > 0)) return ''
  const pad = padRatio || 0.08
  const w = normRect[2] - normRect[0]
  const hVal = normRect[3] - normRect[1]
  const x0 = Math.max(0, normRect[0] - Math.min(0.06, w * pad))
  const y0 = Math.max(0, normRect[1] - Math.min(0.06, hVal * pad))
  const x1 = Math.min(1, normRect[2] + Math.min(0.06, w * pad))
  const y1 = Math.min(1, normRect[3] + Math.min(0.06, hVal * pad))
  const sx = Math.floor(x0 * canvas.width)
  const sy = Math.floor(y0 * canvas.height)
  const sw = Math.max(2, Math.floor((x1 - x0) * canvas.width))
  const sh = Math.max(2, Math.floor((y1 - y0) * canvas.height))
  const scale = Math.min(1, 1100 / Math.max(sw, sh))
  const out = document.createElement('canvas')
  out.width = Math.max(2, Math.round(sw * scale))
  out.height = Math.max(2, Math.round(sh * scale))
  const ctx = out.getContext('2d')
  if (!ctx) return ''
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, out.width, out.height)
  ctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, out.width, out.height)
  const url = out.toDataURL('image/jpeg', 0.86)
  out.width = 0
  out.height = 0
  return url
}

export async function renderOrigRegionImage(origPdfDoc, pageNumber, pdfRect) {
  if (!origPdfDoc) return ''
  try {
    const page = await origPdfDoc.getPage(pageNumber)
    const base = page.getViewport({ scale: 1 })
    const scale = Math.min(2.2, 1400 / Math.max(1, base.width))
    const viewport = page.getViewport({ scale })
    const off = document.createElement('canvas')
    off.width = Math.max(2, Math.floor(viewport.width))
    off.height = Math.max(2, Math.floor(viewport.height))
    const ctx = off.getContext('2d', { alpha: false })
    if (!ctx) return ''
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, off.width, off.height)
    await page.render({ canvasContext: ctx, viewport }).promise
    const url = cropCanvasRegion(off, pdfRect, 0.12)
    off.width = 0
    off.height = 0
    return url
  } catch (error) {
    return ''
  }
}

export function PatchPopover(props) {
  const { sel, onRestore, onStartRewrite, onRegenerate, onApplyText, onChangeText, onChangeHint, onClose } = props
  if (!sel) return null
  const box = sel.viewBox
  const expanded = sel.mode === 'edit'
  const popW = expanded ? 336 : 246
  const popH = expanded ? 220 : 38
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800
  const left = Math.max(10, Math.min(vw - popW - 10, box.right - popW))
  const below = box.bottom + 8 + popH <= vh - 10
  const top = below ? box.bottom + 8 : Math.max(10, box.top - popH - 8)
  return h(
    Fragment,
    null,
    h('div', {
      className: 'bdoc-patchbox',
      style: { left: box.left + 'px', top: box.top + 'px', width: box.width + 'px', height: box.height + 'px' },
    }),
    h(
      'div',
      {
        className: 'bdoc-patchpop' + (expanded ? ' is-edit' : ''),
        style: { left: left + 'px', top: top + 'px', width: expanded ? popW + 'px' : 'auto' },
        onMouseDown: (event) => event.stopPropagation(),
      },
      !expanded
        ? h(
            'div',
            { className: 'bdoc-patchbar' },
            h(
              'button',
              { type: 'button', className: 'bdoc-patchbtn is-primary', disabled: sel.applying, onClick: onRestore },
              t('patchRestore'),
            ),
            h(
              'button',
              { type: 'button', className: 'bdoc-patchbtn', disabled: sel.applying, onClick: onStartRewrite },
              t('patchRewrite'),
            ),
            h(
              'button',
              { type: 'button', className: 'bdoc-patchbtn is-icon', title: t('close'), onClick: onClose },
              '✕',
            ),
          )
        : h(
            'div',
            { className: 'bdoc-patchedit' },
            h(
              'div',
              { className: 'bdoc-patchedit-head' },
              h('span', null, t('patchRewrite')),
              sel.usedVision === true
                ? h('span', { className: 'bdoc-patchtag is-v', title: sel.imageFormat || '' }, t('patchVisionTag'))
                : null,
              sel.usedVision === false
                ? h('span', { className: 'bdoc-patchtag', title: sel.visionError || '' }, t('patchTextTag'))
                : null,
              h('span', { className: 'bdoc-spacer' }),
              h(
                'button',
                { type: 'button', className: 'bdoc-patchbtn is-icon', title: t('close'), onClick: onClose },
                '✕',
              ),
            ),
            h('textarea', {
              className: 'bdoc-patchta',
              value: sel.text,
              disabled: sel.applying,
              placeholder: sel.loading ? t('patchThinking') : t('patchTextPlaceholder'),
              onChange: (event) => onChangeText(event.target.value),
            }),
            h('input', {
              className: 'bdoc-patchhint',
              type: 'text',
              value: sel.hint,
              disabled: sel.loading || sel.applying,
              placeholder: t('patchHintPlaceholder'),
              onChange: (event) => onChangeHint(event.target.value),
              onKeyDown: (event) => {
                if (event.key === 'Enter' && !sel.loading && !sel.applying) {
                  event.preventDefault()
                  onRegenerate()
                }
              },
            }),
            sel.err ? h('div', { className: 'bdoc-patcherr' }, sel.err) : null,
            h(
              'div',
              { className: 'bdoc-patchedit-foot' },
              h(
                'button',
                {
                  type: 'button',
                  className: 'bdoc-patchbtn',
                  disabled: sel.loading || sel.applying,
                  onClick: onRegenerate,
                },
                sel.loading ? t('patchThinking') : t('patchRetry'),
              ),
              h('span', { className: 'bdoc-spacer' }),
              h(
                'button',
                { type: 'button', className: 'bdoc-patchbtn', disabled: sel.applying, onClick: onClose },
                t('setCancel'),
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'bdoc-patchbtn is-primary',
                  disabled: sel.applying || !String(sel.text || '').trim(),
                  onClick: onApplyText,
                },
                t('patchApply'),
              ),
            ),
          ),
    ),
  )
}
