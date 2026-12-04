// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// The middle of a tool card: the swatch, where the filament is, the filament's name with a link to
// its Spoolman page, and what is left on the spool.

import { stripeBackground } from './colours.mjs'
import { lucideIcon } from './icons.mjs'
import { filamentDisplayName, spoolPage } from './spool-name.mjs'
import { barWidth, gramsLeft, isWeighed } from './spool-weight.mjs'
import { spoolSwatch } from './swatch.mjs'
import { TINT_CLASSES, neutralColour, tileApi } from './widgets.mjs'

const NO_SPOOL = 'No spool'
const FILAMENT_NAME_BOX = Object.freeze({
  display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere', height: '40px', fontSize: '14px', lineHeight: '20px'
})
const SPOOL_LINK_LOOK = Object.freeze({ color: 'inherit', textDecorationLine: 'underline', textDecorationStyle: 'dotted', textUnderlineOffset: '3px' })

const FILAMENT_STATES = Object.freeze({
  loaded: Object.freeze({ text: 'In nozzle', icon: 'circleDot', tint: 'primary', opacity: 1 }),
  ready: Object.freeze({ text: 'Ready at extruder', icon: 'circle', tint: 'muted', opacity: 1 }),
  empty: Object.freeze({ text: 'Empty', icon: 'circleOff', tint: 'muted', opacity: 0.7 }),
  unknown: Object.freeze({ text: 'Filament not known', icon: 'circle', tint: 'muted', opacity: 0.7 })
})

export function cardBody (createElement, panel, setup, tool, spool, colours) {
  return createElement('div', { class: 'd-flex flex-column', style: { gap: '8px', padding: '8px 12px' } }, [
    createElement('div', { class: 'd-flex align-center justify-space-between' }, [
      spoolSwatch(createElement, panel, setup, tool, spool, colours),
      stateIcon(createElement, tool)
    ]),
    createElement('div', [
      filamentName(createElement, panel, tool, spool),
      gramsLine(createElement, spool),
      remainingBar(createElement, panel, spool, colours)
    ])
  ])
}

function stateIcon (createElement, tool) {
  const state = FILAMENT_STATES[tool.filament]
  return createElement('span', {
    class: ['d-inline-flex align-center justify-center', TINT_CLASSES[state.tint]],
    style: { width: '28px', height: '28px', opacity: state.opacity },
    attrs: { title: state.text, 'aria-label': state.text, role: 'img' }
  }, [lucideIcon(createElement, state.icon, 20)])
}

// A name too long for the card ends in an ellipsis; its tooltip holds all of it.
function filamentName (createElement, panel, tool, spool) {
  const name = filamentDisplayName(tool, spool)
  if (!name) return createElement('div', { class: 'text--secondary', style: { ...FILAMENT_NAME_BOX, fontStyle: 'italic' } }, NO_SPOOL)
  const page = spoolPage(tileApi(panel).spoolman.address, spool?.id)
  if (!page) return createElement('div', { style: FILAMENT_NAME_BOX, attrs: { title: name } }, name)
  return createElement('a', { style: { ...FILAMENT_NAME_BOX, ...SPOOL_LINK_LOOK }, attrs: { href: page, target: '_blank', rel: 'noopener', title: name } }, name)
}

function gramsLine (createElement, spool) {
  const grams = gramsLeft(spool)
  if (!grams) return createElement()
  return createElement('div', { class: 'text--secondary', style: { marginTop: '2px', fontSize: '12px', fontVariantNumeric: 'tabular-nums' } }, grams)
}

// The fill is the spool's own colour; its thin ring keeps a white or see-through spool visible.
function remainingBar (createElement, panel, spool, colours) {
  if (!isWeighed(spool)) return createElement()
  const fill = colours.length ? stripeBackground(colours) : neutralColour(panel, 0.4)
  return createElement('div', { style: { height: '4px', marginTop: '4px', borderRadius: '2px', overflow: 'hidden', background: neutralColour(panel, 0.1) } }, [
    createElement('div', { attrs: { 'data-remaining-bar': '' }, style: { height: '100%', width: barWidth(spool), borderRadius: '2px', background: fill, boxShadow: `inset 0 0 0 1px ${neutralColour(panel, 0.25)}` } })
  ])
}
