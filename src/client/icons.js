import { h } from './react.js'

export function LayoutGlyph(props) {
  const mode = props.mode
  const gray = 'var(--dsw-alias-label-tertiary,#94a3b8)'
  const blue = '#3b63f3'
  const box = (x, y, w, height, color) =>
    h('rect', { x: x, y: y, width: w, height: height, rx: 1.2, stroke: color, strokeWidth: 1.4 })
  let marks
  if (mode === 'rl') marks = [box(1, 2, 6, 12, blue), box(9, 2, 6, 12, gray)]
  else if (mode === 'tb') marks = [box(2, 1, 12, 6, gray), box(2, 9, 12, 6, blue)]
  else if (mode === 'bt') marks = [box(2, 1, 12, 6, blue), box(2, 9, 12, 6, gray)]
  else if (mode === 'orig') marks = [box(3, 1, 10, 14, gray)]
  else if (mode === 'trans') marks = [box(3, 1, 10, 14, blue)]
  else marks = [box(1, 2, 6, 12, gray), box(9, 2, 6, 12, blue)]
  return h('svg', { viewBox: '0 0 16 16', width: 16, height: 16, fill: 'none', 'aria-hidden': 'true' }, marks)
}

export function ViewIcon(props) {
  const stroke = 'currentColor'
  const common = { fill: 'none', stroke: stroke, strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' }
  if (props.kind === 'out') {
    return h(
      'svg',
      { viewBox: '0 0 16 16', width: 16, height: 16, 'aria-hidden': 'true' },
      h('circle', { cx: 7, cy: 7, r: 4.2, ...common }),
      h('path', { d: 'M10.2 10.2 13 13M5.2 7h3.6', ...common }),
    )
  }
  if (props.kind === 'in') {
    return h(
      'svg',
      { viewBox: '0 0 16 16', width: 16, height: 16, 'aria-hidden': 'true' },
      h('circle', { cx: 7, cy: 7, r: 4.2, ...common }),
      h('path', { d: 'M10.2 10.2 13 13M5.2 7h3.6M7 5.2v3.6', ...common }),
    )
  }
  if (props.kind === 'hand') {
    return h(
      'svg',
      { viewBox: '0 0 16 16', width: 16, height: 16, 'aria-hidden': 'true' },
      h('path', {
        fill: stroke,
        d: 'M6.7 7.4V4.1a.85.85 0 0 1 1.7 0v2.8h.15V2.7a.85.85 0 0 1 1.7 0v4h.15V4.5a.85.85 0 0 1 1.7 0v3.3h.1V5.8c.15-.7.8-1.1 1.4-.8.35.2.45.6.35.95l-.55 2.2c-.4 1.55-1.7 2.65-3.3 2.65H6.9c-1.55 0-2.7-1-3.05-2.3-.25-.8-.1-1.45.4-2l.85-1.05c.25-.3.6-.4.9-.2.2.12.28.32.28.5v1.45z',
      }),
    )
  }
  if (props.kind === 'marquee') {
    return h(
      'svg',
      { viewBox: '0 0 16 16', width: 16, height: 16, 'aria-hidden': 'true' },
      h('rect', {
        x: 1.3,
        y: 1.6,
        width: 9.2,
        height: 8.4,
        rx: 1.3,
        fill: 'none',
        stroke: stroke,
        strokeWidth: 1.35,
      }),
      h('path', { fill: stroke, d: 'M7.4 6.1 13.5 13.1 10.7 12.5 9.5 15.1 8.2 14.5 9.4 11.9 7 11.5z' }),
    )
  }
  if (props.kind === 'patch') {
    return h(
      'svg',
      { viewBox: '0 0 16 16', width: 16, height: 16, 'aria-hidden': 'true' },
      h('path', { d: 'M3 13l1.6-4.2L10.8 2.6a1.4 1.4 0 0 1 2 0l.6.6a1.4 1.4 0 0 1 0 2L7.2 11.4 3 13z', ...common }),
      h('path', { d: 'M9.6 3.8l2.6 2.6', ...common }),
    )
  }
  if (props.kind === 'undo') {
    return h(
      'svg',
      { viewBox: '0 0 16 16', width: 16, height: 16, 'aria-hidden': 'true' },
      h('path', { d: 'M5.5 4.2 2.5 7l3 2.8', ...common }),
      h('path', { d: 'M3 7h6.4a3.6 3.6 0 1 1 0 7.2H7.2', ...common }),
    )
  }
  return h(
    'svg',
    { viewBox: '0 0 16 16', width: 16, height: 16, 'aria-hidden': 'true' },
    h('path', { d: 'M12.6 6.2A5 5 0 1 1 8 3.1', ...common }),
    h('path', { d: 'M8 1.4v2.2h2.2', ...common }),
  )
}

export function DownloadIcon() {
  return h(
    'svg',
    { viewBox: '0 0 16 16', width: 16, height: 16, fill: 'none', 'aria-hidden': 'true' },
    h('path', { d: 'M8 2v7.2', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }),
    h('path', {
      d: 'M4.6 6.6 8 10l3.4-3.4',
      stroke: 'currentColor',
      strokeWidth: 1.6,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
    }),
    h('path', { d: 'M3.2 13.2h9.6', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }),
  )
}

export function SparkIcon() {
  return h(
    'svg',
    { viewBox: '0 0 16 16', width: 14, height: 14, fill: 'currentColor', 'aria-hidden': 'true' },
    h('path', { d: 'M8 1.1 9.05 4.7 12.7 5.75 9.05 6.8 8 10.4 6.95 6.8 3.3 5.75 6.95 4.7 8 1.1z' }),
    h('path', {
      d: 'M12.35 9.15 12.9 10.7 14.45 11.25 12.9 11.8 12.35 13.35 11.8 11.8 10.25 11.25 11.8 10.7 12.35 9.15z',
    }),
  )
}

export function NavIcon(props) {
  const kind = props.kind
  const stroke = 'currentColor'
  const line = (y) => h('path', { d: 'M3 ' + y + 'h10', stroke: stroke, strokeWidth: 1.4, strokeLinecap: 'round' })
  if (kind === 'outline') {
    return h(
      'svg',
      { viewBox: '0 0 16 16', width: 16, height: 16, fill: 'none', 'aria-hidden': 'true' },
      line(4),
      line(8),
      line(12),
    )
  }
  return h(
    'svg',
    { viewBox: '0 0 16 16', width: 16, height: 16, fill: 'none', 'aria-hidden': 'true' },
    h('rect', { x: 2, y: 2, width: 5, height: 5, rx: 1, stroke: stroke, strokeWidth: 1.3 }),
    h('rect', { x: 9, y: 2, width: 5, height: 5, rx: 1, stroke: stroke, strokeWidth: 1.3 }),
    h('rect', { x: 2, y: 9, width: 5, height: 5, rx: 1, stroke: stroke, strokeWidth: 1.3 }),
    h('rect', { x: 9, y: 9, width: 5, height: 5, rx: 1, stroke: stroke, strokeWidth: 1.3 }),
  )
}

export function BabeldocIcon(props) {
  const size = props && typeof props.size === 'number' ? props.size : 20
  return h(
    'svg',
    { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
    h('rect', { x: 3.2, y: 2.6, width: 17.6, height: 18.8, rx: 3, stroke: 'currentColor', strokeWidth: 1.6 }),
    h('path', { d: 'M12 2.6v18.8', stroke: 'currentColor', strokeWidth: 1.4, opacity: 0.5 }),
    h('path', {
      d: 'M5.8 7.2h3.8M5.8 10.2h3.8M5.8 13.2h3.1M5.8 16.2h3.6',
      stroke: 'currentColor',
      strokeWidth: 1.4,
      strokeLinecap: 'round',
    }),
    h('path', {
      d: 'M14.6 7.4h3.6M14.6 10.4h3.6M14.6 13.4h2.9M14.6 16.4h3.4',
      stroke: 'currentColor',
      strokeWidth: 1.4,
      strokeLinecap: 'round',
      opacity: 0.65,
    }),
  )
}
