// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Lucide icons (ISC licence). The ui-plugin ships as one bundled file with no packages beside it,
// so the shapes it draws are copied in.

const LUCIDE_ICONS = Object.freeze({
  plugZap: [path('M6.3 20.3a2.4 2.4 0 0 0 3.4 0L12 18l-6-6-2.3 2.3a2.4 2.4 0 0 0 0 3.4Z'), path('m2 22 3-3'), path('M7.5 13.5 10 11'), path('M10.5 16.5 13 14'), path('m18 3-4 4h6l-4 4')],
  unplug: [path('m19 5 3-3'), path('m2 22 3-3'), path('M6.3 20.3a2.4 2.4 0 0 0 3.4 0L12 18l-6-6-2.3 2.3a2.4 2.4 0 0 0 0 3.4Z'), path('M7.5 13.5 10 11'), path('M10.5 16.5 13 14'), path('m12 6 6 6 2.3-2.3a2.4 2.4 0 0 0 0-3.4l-2.6-2.6a2.4 2.4 0 0 0-3.4 0Z')],
  arrowDownToLine: [path('M12 17V3'), path('m6 11 6 6 6-6'), path('M19 21H5')],
  arrowUpFromLine: [path('m18 9-6-6-6 6'), path('M12 3v14'), path('M5 21h14')],
  nfc: [path('M6 8.32a7.43 7.43 0 0 1 0 7.36'), path('M9.46 6.21a11.76 11.76 0 0 1 0 11.58'), path('M12.91 4.1a15.91 15.91 0 0 1 .01 15.8'), path('M16.37 2a20.16 20.16 0 0 1 0 20')],
  filePlus2: [path('M4 22h14a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v4'), path('M14 2v4a2 2 0 0 0 2 2h4'), path('M3 15h6'), path('M6 12v6')],
  refreshCw: [path('M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8'), path('M21 3v5h-5'), path('M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16'), path('M8 16H3v5')],
  link2: [path('M9 17H7A5 5 0 0 1 7 7h2'), path('M15 7h2a5 5 0 1 1 0 10h-2'), line(8, 12, 16, 12)],
  radar: [path('M19.07 4.93A10 10 0 0 0 6.99 3.34'), path('M4 6h.01'), path('M2.29 9.62A10 10 0 1 0 21.31 8.35'), path('M16.24 7.76A6 6 0 1 0 8.23 16.67'), path('M12 18h.01'), path('M17.99 11.66A6 6 0 0 1 15.77 16.67'), circle(12, 12, 2), path('m13.41 10.59 5.66-5.66')],
  eraser: [path('m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21'), path('M22 21H7'), path('m5 11 9 9')],
  trash2: [path('M3 6h18'), path('M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6'), path('M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2'), line(10, 11, 10, 17), line(14, 11, 14, 17)],
  circleDot: [circle(12, 12, 10), circle(12, 12, 1)],
  circle: [circle(12, 12, 10)],
  circleOff: [path('m2 2 20 20'), path('M8.35 2.69A10 10 0 0 1 21.3 15.65'), path('M19.08 19.08A10 10 0 1 1 4.92 4.92')]
})

export function lucideIcon (createElement, iconName, size) {
  return createElement('svg', {
    attrs: { viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }
  }, LUCIDE_ICONS[iconName].map(([tag, shapeAttrs]) => createElement(tag, { attrs: shapeAttrs })))
}

function path (pathData) {
  return ['path', { d: pathData }]
}

function circle (centreX, centreY, radius) {
  return ['circle', { cx: centreX, cy: centreY, r: radius }]
}

function line (startX, startY, endX, endY) {
  return ['line', { x1: startX, y1: startY, x2: endX, y2: endY }]
}
