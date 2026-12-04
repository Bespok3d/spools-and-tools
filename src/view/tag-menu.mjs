// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// The spool tag menu a tool card's tag button opens: the Spoolman helper's actions for that tool.

import { addSpoolFromTag } from './add-spool.mjs'
import { lucideIcon } from './icons.mjs'
import { spoolIdOf, toolActionsOf } from '../core/spool-integrations.mjs'
import { knownSpool, refreshSpoolList } from './spools.mjs'
import { LIST_ITEM_STYLE, OVERLAY_EDGES, dividerColour, themeClass, tileApi } from './widgets.mjs'

// The menu keeps this far from the window's edge and this far from its button.
const MENU_EDGE_MARGIN = 8
const MENU_BUTTON_GAP = 4
// The menu as drawn in Fluidd and Mainsail, three actions and one reason line, measured.
const MENU_HEIGHT = 194
const MENU_WIDTH = 208

export function toggleTagMenu (panel, tool, event) {
  if (panel.tagMenu?.toolName === tool.name) return closeTagMenu(panel)
  const tagButton = event.currentTarget
  const viewport = tagButton.ownerDocument.documentElement
  const cardBox = tagButton.closest('[data-tool-card]').getBoundingClientRect()
  panel.tagMenu = { toolName: tool.name, place: menuPlace(cardBox, tagButton.getBoundingClientRect(), viewport.clientWidth, viewport.clientHeight) }
}

export function closeTagMenu (panel) {
  panel.tagMenu = null
}

// The menu drops down under its card, never over it, and opens above the card only when the
// whole menu does not fit under it and there is more room above. Its right edge lines up with
// the button, pushed inside the window so no side of it is ever off screen.
export function menuPlace (cardBox, buttonBox, viewportWidth, viewportHeight) {
  const width = Math.min(MENU_WIDTH, viewportWidth - 2 * MENU_EDGE_MARGIN)
  const left = Math.max(MENU_EDGE_MARGIN, Math.min(buttonBox.right - width, viewportWidth - MENU_EDGE_MARGIN - width))
  const across = { left: `${left}px`, width: `${width}px` }
  const roomBelow = viewportHeight - cardBox.bottom - MENU_BUTTON_GAP - MENU_EDGE_MARGIN
  const roomAbove = cardBox.top - MENU_BUTTON_GAP - MENU_EDGE_MARGIN
  if (roomBelow >= MENU_HEIGHT || roomBelow >= roomAbove) return { ...across, top: `${cardBox.bottom + MENU_BUTTON_GAP}px`, maxHeight: `${Math.max(0, roomBelow)}px` }
  return { ...across, bottom: `${viewportHeight - cardBox.top + MENU_BUTTON_GAP}px`, maxHeight: `${Math.max(0, roomAbove)}px` }
}

// The menu is drawn over the whole window, not inside its card, so no card or tile edge cuts it.
// The window does not move it along when it scrolls, so a wheel or touch scroll closes it like a
// click outside.
export function tagMenu (createElement, panel, setup) {
  const tool = openMenuTool(panel, setup)
  if (!tool) return createElement()
  const printer = tileApi(panel).printer
  const spool = knownSpool(panel, spoolIdOf(setup.integrations, printer, tool))
  const items = toolActionsOf(setup.integrations, printer).map(action => tagMenuItem(createElement, panel, tool, action, spool ? action.offWhenSpoolIsKnown : null))
  return createElement('div', [
    createElement('div', { style: { ...OVERLAY_EDGES, zIndex: 100 }, on: { click: () => closeTagMenu(panel), wheel: () => closeTagMenu(panel), touchmove: () => closeTagMenu(panel) } }),
    createElement('div', {
      class: ['v-sheet elevation-8', themeClass(panel)],
      attrs: { role: 'menu' },
      style: { position: 'fixed', ...panel.tagMenu.place, overflowY: 'auto', zIndex: 101, borderRadius: '4px', padding: '4px 0' }
    }, [
      createElement('div', { class: 'text--secondary', style: { padding: '6px 12px', fontSize: '12px' } }, `${tool.label} spool tag`),
      createElement('div', { style: { height: '1px', margin: '4px 0', background: dividerColour(panel) } }),
      ...items
    ])
  ])
}

// A tool the printer stopped reporting takes its open menu with it.
function openMenuTool (panel, setup) {
  if (!panel.tagMenu) return undefined
  return setup.tools.find(tool => tool.name === panel.tagMenu.toolName)
}

// A tool already on a spool Spoolman knows has nothing to add, so Add is drawn off and says why,
// instead of making a second spool for a reel that already has one.
function tagMenuItem (createElement, panel, tool, action, offReason) {
  return createElement('button', {
    class: ['v-list-item v-list-item--link', themeClass(panel), offReason ? 'v-list-item--disabled' : ''],
    style: LIST_ITEM_STYLE,
    attrs: { type: 'button', role: 'menuitem', disabled: Boolean(offReason) },
    on: { click: () => pickTagAction(panel, tool, action) }
  }, [
    lucideIcon(createElement, action.icon, 16),
    createElement('span', { class: 'd-flex flex-column', style: { marginLeft: '8px' } }, [
      createElement('span', action.label),
      offReason ? createElement('span', { class: 'text--secondary', style: { fontSize: '12px' } }, offReason) : createElement()
    ])
  ])
}

function pickTagAction (panel, tool, action) {
  closeTagMenu(panel)
  runToolAction(panel, tool, action)
}

function runToolAction (panel, tool, action) {
  if (action.addsSpool) return addSpoolFromTag(panel, tool, action)
  refreshSpoolList(panel)
  panel.choice = { toolLabel: tool.label, channel: tool.index, command: action.command, label: action.label }
}
