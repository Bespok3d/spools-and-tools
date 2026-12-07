// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// The grid of tool cards, one per extruder. A card's header names the tool, marks the one attached
// and lists the print tools it feeds, the one it prints now in full and the others greyed. Each
// carries a dot in the colour the slicer gave it, but the one printing now in the spool's own colour,
// where the dot would say nothing; a click on the card attaches its tool.

import { cardBody } from './card-body.mjs'
import { cardFooter } from './card-footer.mjs'
import { spoolColours, spoolMatchColours } from './colours.mjs'
import { lucideIcon } from './icons.mjs'
import { attachCommand, cardAttaches } from '../core/tool-commands.mjs'
import { spoolIsSlicedColour } from '../core/colour-match.mjs'
import { printsNow, slicedColourOf } from '../core/tool-in-play.mjs'
import { isLow, isWeighed } from './spool-weight.mjs'
import { toolSpool } from './spools.mjs'
import { dividerColour, neutralColour, sendGcode, themeClass, tileApi } from './widgets.mjs'

// A tool count that rows of four fill evenly, or that one row of four holds, is drawn four to a row;
// any other count six to a row.
const ROW_OF_FOUR = 4
const ROW_OF_SIX = 6
const PRIMARY_TINT = 'color-mix(in srgb, var(--v-primary-base) 10%, transparent)'
const CARD_SHADOW = '0 1px 2px oklch(0 0 0 / 18%), 0 2px 6px -2px oklch(0 0 0 / 22%)'
const GREYED_CHIP_OPACITY = 0.45

export function toolGrid (createElement, panel, setup) {
  const loadedColours = loadedSpoolsColours(panel, setup)
  return createElement('div', {
    style: { display: 'grid', gridTemplateColumns: `repeat(${columnsPerRow(setup.tools.length)}, minmax(0, 1fr))`, gap: '8px', padding: '12px' }
  }, setup.tools.map(tool => toolCard(createElement, panel, setup, tool, loadedColours)))
}

// A tool with no filament holds no spool, whatever Spoolman or its tag still say.
function loadedSpoolsColours (panel, setup) {
  return setup.tools.map(tool => tool.filament === 'empty' ? [] : spoolMatchColours(tool, toolSpool(panel, setup.integrations, tool)))
}

// The slicer lists every filament of the project; the file prints only some of them.
function fileColours (panel) {
  return (panel.fileTools ?? []).map(fileTool => panel.slicedColours?.[fileTool])
}

export function columnsPerRow (toolCount) {
  return toolCount < ROW_OF_FOUR || toolCount % ROW_OF_FOUR === 0 ? ROW_OF_FOUR : ROW_OF_SIX
}

function toolCard (createElement, panel, setup, tool, loadedColours) {
  const printer = tileApi(panel).printer
  const spool = toolSpool(panel, setup.integrations, tool)
  const colours = spoolColours(tool, spool)
  const chipColours = { spool: spoolMatchColours(tool, spool), loaded: loadedColours }
  return createElement('div', {
    key: tool.name,
    class: ['v-sheet', themeClass(panel)],
    attrs: { 'data-tool-card': tool.name },
    style: cardStyle(panel, tool.attached, cardAttaches(printer, setup.printerModule, tool)),
    on: { click: event => attachFromCard(panel, setup, tool, event) }
  }, [
    createElement('div', { attrs: { 'data-weight-stripe': '' }, style: { height: '4px', borderRadius: '3px 3px 0 0', background: weightStripeColour(panel, spool) } }),
    cardHeader(createElement, panel, tool, chipColours),
    cardBody(createElement, panel, setup, tool, spool, colours),
    cardFooter(createElement, panel, setup, tool)
  ])
}

// Blue while the spool has enough left, red once it runs low; grey when nobody weighs the spool.
export function weightStripeColour (panel, spool) {
  if (!isWeighed(spool)) return neutralColour(panel, 0.2)
  return isLow(spool) ? 'var(--v-error-base)' : 'var(--v-primary-base)'
}

// The attached card trades its 1px padding for a 2px border, so every card keeps the same size.
function cardStyle (panel, attached, attachesOnClick) {
  return {
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    minWidth: 0,
    borderRadius: '4px',
    border: attached ? '2px solid var(--v-primary-base)' : `1px solid ${dividerColour(panel)}`,
    padding: attached ? 0 : '1px',
    boxShadow: CARD_SHADOW,
    cursor: attachesOnClick ? 'pointer' : 'default'
  }
}

// A click that ends a text selection on the card is the user copying, not asking to attach.
function attachFromCard (panel, setup, tool, event) {
  if (event.target.closest('button, a')) return
  if (event.target.ownerDocument.defaultView.getSelection()?.toString()) return
  const api = tileApi(panel)
  if (!cardAttaches(api.printer, setup.printerModule, tool)) return
  sendGcode(api, attachCommand(api.printer, setup.printerModule, tool).script)
}

function cardHeader (createElement, panel, tool, chipColours) {
  return createElement('div', {
    class: 'd-flex align-center',
    style: { gap: '8px', padding: '8px 12px 4px', background: tool.attached ? PRIMARY_TINT : 'transparent' }
  }, [
    createElement('span', { style: { fontSize: '16px', fontWeight: 500 } }, tool.label),
    tool.attached ? attachedBadge(createElement) : createElement(),
    createElement('span', { class: 'd-flex', style: { marginLeft: 'auto', gap: '4px' } }, tool.printTools.map(printTool => toolChip(createElement, panel, tool, chipColours, printTool)))
  ])
}

function attachedBadge (createElement) {
  return createElement('span', {
    class: 'd-inline-flex align-center justify-center',
    style: { width: '20px', height: '20px', borderRadius: '50%', background: 'var(--v-primary-base)', color: '#ffffff' },
    attrs: { title: 'Attached to print head', 'aria-label': 'Attached to print head', role: 'img' }
  }, [lucideIcon(createElement, 'plugZap', 12)])
}

function toolChip (createElement, panel, tool, chipColours, printTool) {
  const printing = printsNow(panel.play[tool.name], tool, printTool)
  const slicedColour = slicedColourOf(panel.slicedColours, printTool)
  const dotSaysNothing = printing && spoolIsSlicedColour(chipColours.spool, slicedColour, fileColours(panel), chipColours.loaded)
  return createElement('span', {
    class: 'd-inline-flex align-center',
    attrs: { 'data-print-tool': printTool, 'data-prints-now': String(printing) },
    style: { gap: '4px', padding: '0 6px', borderRadius: '4px', fontSize: '11px', lineHeight: '20px', background: dividerColour(panel), opacity: printing ? 1 : GREYED_CHIP_OPACITY }
  }, [dotSaysNothing ? createElement() : slicedColourDot(createElement, slicedColour), printTool])
}

function slicedColourDot (createElement, slicedColour) {
  if (!slicedColour) return createElement()
  return createElement('span', { attrs: { 'data-sliced-colour': slicedColour }, style: { width: '8px', height: '8px', borderRadius: '50%', background: slicedColour } })
}
