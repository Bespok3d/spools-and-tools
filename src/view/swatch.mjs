// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// The spool's swatch on a tool card: its colours, the material written on it, and a click that opens
// the UI's own spool dialog for the tool.

import { stripeBackground } from './colours.mjs'
import { spoolPickOffReason } from '../core/spool-integrations.mjs'
import { showSpoolDialog } from './spool-dialog.mjs'
import { shownMaterial } from './spool-name.mjs'
import { neutralColour, tileApi } from './widgets.mjs'

// Above this, dark text on the colour has more contrast than light text: the WCAG crossover.
const LIGHT_COLOUR_LUMINANCE = 0.179
const SWATCH_GLOSS = 'inset 0 2px 3px oklch(1 0 0 / 35%), inset 0 -3px 5px oklch(0 0 0 / 30%), 0 1px 2px oklch(0 0 0 / 35%)'
const STRIPED_LABEL = Object.freeze({ backgroundColor: 'oklch(0 0 0 / 55%)', color: 'oklch(1 0 0)' })
const DARK_LABEL = '#000000cc'
const LIGHT_LABEL = '#ffffffee'
const SWATCH_SHAPE = Object.freeze({
  flex: '0 0 auto', width: '48px', height: '48px', borderRadius: '50%', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'inherit'
})
const SWATCH_LABEL_LINE = Object.freeze({ display: 'block', fontWeight: 700, lineHeight: 1.05, maxWidth: '44px', padding: '0 2px', borderRadius: '2px' })

export function spoolSwatch (createElement, panel, setup, tool, spool, colours) {
  const offReason = spoolPickOffReason(tileApi(panel), setup.integrations, tool)
  return createElement('button', {
    style: { ...SWATCH_SHAPE, ...swatchPaint(panel, colours), opacity: offReason ? 0.5 : 1, cursor: offReason ? 'default' : 'pointer' },
    attrs: { type: 'button', disabled: Boolean(offReason), title: offReason || 'Change spool', 'aria-label': 'Change spool' },
    on: { click: () => showSpoolDialog(panel, tool.name, true) }
  }, [materialLabel(createElement, panel, tool, spool, colours)])
}

function swatchPaint (panel, colours) {
  if (colours.length === 0) return { background: 'transparent', border: `2px dashed ${neutralColour(panel, 0.4)}` }
  return { background: stripeBackground(colours), border: 'none', boxShadow: `${SWATCH_GLOSS}, 0 0 0 1px ${neutralColour(panel, 0.15)}` }
}

function materialLabel (createElement, panel, tool, spool, colours) {
  const material = shownMaterial(tool, spool)
  if (!material) return createElement()
  const lines = materialLines(material)
  const look = { ...SWATCH_LABEL_LINE, ...swatchLabelLook(colours, panel.$vuetify.theme.dark), fontSize: labelFontSize(lines) }
  return createElement('span', { class: 'd-flex flex-column align-center' }, lines.map(materialLine => createElement('span', { style: look }, materialLine)))
}

// A material such as PLA-CF breaks after its dash, so it fits on the swatch.
export function materialLines (material) {
  return material.split(/(?<=-)/).map(materialLine => materialLine.trim()).filter(Boolean)
}

export function labelFontSize (lines) {
  const longest = Math.max(...lines.map(materialLine => materialLine.length))
  if (longest > 5) return '8px'
  return longest > 4 ? '9px' : '11px'
}

// Stripes have no one colour to contrast with, so their label gets a dark plate of its own.
export function swatchLabelLook (colours, darkTheme) {
  if (colours.length > 1) return STRIPED_LABEL
  if (colours.length === 1) return { color: swatchLabelColour(colours[0], darkTheme) }
  return {}
}

export function swatchLabelColour (colour, darkTheme) {
  return colourLuminance(colourOverCard(colour, darkTheme)) > LIGHT_COLOUR_LUMINANCE ? DARK_LABEL : LIGHT_LABEL
}

// A see-through colour shows the card behind it, near black on a dark theme and white on a light
// one, so the label is picked for the colour the eye gets.
export function colourOverCard (colour, darkTheme) {
  const digits = colour.replace('#', '')
  const opacity = digits.length === 8 ? parseInt(digits.slice(6), 16) / 255 : 1
  const cardChannel = darkTheme ? 0 : 255
  const seenChannels = [0, 2, 4].map(start => Math.round(opacity * parseInt(digits.slice(start, start + 2), 16) + (1 - opacity) * cardChannel))
  return `#${seenChannels.map(channel => channel.toString(16).padStart(2, '0')).join('')}`
}

// The relative luminance of WCAG, of the colour's first six hex digits.
export function colourLuminance (colour) {
  const digits = colour.replace('#', '')
  const [red, green, blue] = [0, 2, 4].map(start => linearChannel(parseInt(digits.slice(start, start + 2), 16) / 255))
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

function linearChannel (channel) {
  return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
}
