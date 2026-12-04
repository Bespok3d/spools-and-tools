// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// The panel and its title bar against a stand-in for the Switchboard api. Vue cannot mount in node,
// so each render is called with a stand-in instance and its vnodes are read as plain records.

import { test } from 'node:test'
import assert from 'node:assert/strict'

import spoolsAndTools from '../../src/index.mjs'
import { APP_ROOT_LAYER } from '../../src/view/app-root-layer.mjs'
import { SPOOLMAN_DOWN, USE_OTHER_SOURCES } from '../../src/view/spoolman-warning.mjs'

const RED_SPOOL = { id: 4, remaining_weight: 250, initial_weight: 500, filament: { name: 'Red', vendor: { name: 'Acme' }, material: 'PLA', color_hex: 'FF0000' } }
const SPOOLMAN_COMMANDS = { SH_ADD_SPOOL_FROM_TAG: {}, SH_BIND_CARD_UID: {}, SH_DETECT_SPOOLS: {}, SH_CLEAR_ALL_SPOOLS: {} }
const TOOL_SPOOL_DIALOG = { name: 'tool-spool-dialog' }
const VIEWPORT = { clientWidth: 1000, clientHeight: 800 }
const TOOL_CARD_BOX = { top: 20, bottom: 140 }
const TAG_BUTTON_BOX = { top: 100, bottom: 132, right: 300 }

// Two extruders, the second on the print head, and a T0 macro holding the red spool.
const TWO_TOOL_PRINTER = {
  extruder: {},
  extruder1: {},
  toolhead: { extruder: 'extruder1' },
  print_stats: { state: 'standby' },
  'gcode_macro T0': { spool_id: 4 },
  gcode: { commands: { T0: {}, T1: {}, ...SPOOLMAN_COMMANDS } }
}

function fakeApi (printer) {
  const sentScripts = []
  const tiles = []
  const spoolman = { installed: true, address: 'http://spoolman.test', spools: [RED_SPOOL], refresh: () => Promise.resolve() }
  return {
    sentScripts,
    tiles,
    printer,
    spoolman,
    toolSpoolDialog: TOOL_SPOOL_DIALOG,
    gcode: script => { sentScripts.push(script); return Promise.resolve() },
    notify: () => {},
    addTile: tile => tiles.push(tile),
    vue: { observable: state => state },
    moonrakerFetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve({ result: { spoolman_connected: true } }) })
  }
}

function drawElement (tag, data, children) {
  if (Array.isArray(data) || typeof data === 'string') return { tag, data: {}, children: textOrNodes(data) }
  return { tag, data: data ?? {}, children: textOrNodes(children) }
}

function textOrNodes (children) {
  return typeof children === 'string' ? [{ text: children }] : (children ?? [])
}

function viewOf (component) {
  return { $options: component, $vuetify: { theme: { dark: true } }, ...component.data() }
}

// The Spoolman watch stops at once, so no poll keeps the test running; a test sets the link itself.
function panelOf (api) {
  spoolsAndTools.onMount(api)()
  return viewOf(api.tiles[0].component)
}

// The title bar buttons are a component of their own, which Switchboard draws in the tile's title.
function titleBarOf (api) {
  spoolsAndTools.onMount(api)()
  return viewOf(api.tiles[0].titleActions)
}

function draw (view) {
  return view.$options.render.call(view, drawElement)
}

function allNodes (node) {
  return [node, ...(node.children ?? []).flatMap(allNodes)]
}

function nodeText (node) {
  return allNodes(node).map(child => child.text ?? '').join('')
}

function buttonsLabelled (tree, label) {
  return allNodes(tree).filter(node => node.tag === 'button' && node.data.attrs['aria-label'] === label)
}

function textButtonsLabelled (tree, label) {
  return allNodes(tree).filter(node => node.tag === 'button' && nodeText(node) === label)
}

function nodesWithRole (tree, role) {
  return allNodes(tree).filter(node => node.data?.attrs?.role === role)
}

function toolCards (tree) {
  return allNodes(tree).filter(node => node.data?.attrs?.['data-tool-card'])
}

function nodeWithAttr (tree, attr) {
  return allNodes(tree).find(node => node.data?.attrs?.[attr] !== undefined)
}

function panelWithSpoolmanDown (whenDown) {
  const panel = panelOf(fakeApi({ ...TWO_TOOL_PRINTER, 'gcode_macro _SPOOLS_AND_TOOLS': { spoolman_unreachable: whenDown } }))
  panel.$options.spoolsAndTools.spoolmanLink.isDown = true
  return panel
}

// A click whose target sits inside the element closest returns, or inside none, ending with this
// text selected in the page.
function cardClick (closestControl, selectedText = '') {
  const page = { getSelection: () => ({ toString: () => selectedText }) }
  return { target: { closest: () => closestControl, ownerDocument: { defaultView: page } } }
}

function tagButtonClick () {
  const toolCard = { getBoundingClientRect: () => TOOL_CARD_BOX }
  return { currentTarget: { getBoundingClientRect: () => TAG_BUTTON_BOX, closest: selector => (selector === '[data-tool-card]' ? toolCard : null), ownerDocument: { documentElement: VIEWPORT } } }
}

function menuItemLabelled (tree, label) {
  return nodesWithRole(tree, 'menuitem').find(node => nodeText(node).startsWith(label))
}

test('one card per tool, the attached one marked, its spool named and weighed', () => {
  const tree = draw(panelOf(fakeApi(TWO_TOOL_PRINTER)))
  assert.deepEqual(toolCards(tree).map(card => card.data.attrs['data-tool-card']), ['T0', 'T1'])
  assert.equal(nodesWithRole(tree, 'img').filter(node => node.data.attrs['aria-label'] === 'Attached to print head').length, 1)
  assert.match(nodeText(toolCards(tree)[0]), /Acme Red/)
  assert.match(nodeText(toolCards(tree)[0]), /250 g left/)
})

test('a U1 card is named after its extruder, its spool still on the tool macro', () => {
  const u1Printer = { ...TWO_TOOL_PRINTER, print_task_config: { filament_exist: [true, false] } }
  const cards = toolCards(draw(panelOf(fakeApi(u1Printer))))
  assert.deepEqual(cards.map(card => nodeText(card).slice(0, 2)), ['E0', 'E1'])
  assert.match(nodeText(cards[0]), /Acme Red/)
})

test('a printer with no tools says so', () => {
  assert.equal(nodeText(draw(panelOf(fakeApi({})))), 'The printer reports no tools.')
})

test('the parked tool offers Attach and sends its tool macro', () => {
  const api = fakeApi(TWO_TOOL_PRINTER)
  const attachButtons = buttonsLabelled(draw(panelOf(api)), 'Attach')
  assert.equal(attachButtons.length, 1)
  attachButtons[0].data.on.click()
  assert.deepEqual(api.sentScripts, ['T0'])
})

test('a click on a parked card attaches it, a click on one of its buttons does not', () => {
  const api = fakeApi(TWO_TOOL_PRINTER)
  const [parkedCard, attachedCard] = toolCards(draw(panelOf(api)))
  parkedCard.data.on.click(cardClick({ tag: 'button' }))
  attachedCard.data.on.click(cardClick(null))
  assert.deepEqual(api.sentScripts, [])
  parkedCard.data.on.click(cardClick(null))
  assert.deepEqual(api.sentScripts, ['T0'])
})

test('a click that ends a text selection on a parked card does not attach it', () => {
  const api = fakeApi(TWO_TOOL_PRINTER)
  const [parkedCard] = toolCards(draw(panelOf(api)))
  parkedCard.data.on.click(cardClick(null, 'Acme Red'))
  assert.deepEqual(api.sentScripts, [])
})

test('the swatch opens the UI spool dialog of its tool', () => {
  const panel = panelOf(fakeApi(TWO_TOOL_PRINTER))
  buttonsLabelled(draw(panel), 'Change spool')[0].data.on.click()
  const shownDialogs = allNodes(draw(panel)).filter(node => node.tag === TOOL_SPOOL_DIALOG && node.data.props.value)
  assert.deepEqual(shownDialogs.map(node => node.data.props.tool), ['T0'])
})

test('Add spool is off for a tool already on a Spoolman spool', () => {
  const panel = panelOf(fakeApi(TWO_TOOL_PRINTER))
  buttonsLabelled(draw(panel), 'Spool tag')[0].data.on.click(tagButtonClick())
  const addSpool = menuItemLabelled(draw(panel), 'Add spool')
  assert.equal(addSpool.data.attrs.disabled, true)
  assert.match(nodeText(addSpool), /already on a Spoolman spool/)
})

test('an Add spool the printer refuses shows why and stops waiting for the spool', async () => {
  const api = fakeApi(TWO_TOOL_PRINTER)
  const notices = []
  const panel = panelOf({ ...api, gcode: () => Promise.reject({ code: 400, message: 'Unknown command' }), notify: notice => notices.push(notice) })
  const watch = { stopped: false }
  panel.$watch = () => () => { watch.stopped = true }
  buttonsLabelled(draw(panel), 'Spool tag')[1].data.on.click(tagButtonClick())
  menuItemLabelled(draw(panel), 'Add spool').data.on.click()
  await new Promise(setImmediate)
  assert.deepEqual(notices, ['Unknown command'])
  assert.equal(watch.stopped, true)
})

test('the Add spool wait reads the new spool id even while Spoolman does not answer', () => {
  const printer = { ...TWO_TOOL_PRINTER, 'gcode_macro _SPOOLS_AND_TOOLS': { spoolman_unreachable: 'try-others' } }
  const panel = panelOf(fakeApi(printer))
  const watchedReads = []
  panel.$watch = readSpoolId => { watchedReads.push(readSpoolId); return () => {} }
  buttonsLabelled(draw(panel), 'Spool tag')[1].data.on.click(tagButtonClick())
  menuItemLabelled(draw(panel), 'Add spool').data.on.click()
  panel.$options.spoolsAndTools.spoolmanLink.isDown = true
  printer['gcode_macro T1'] = { spool_id: 7 }
  assert.equal(watchedReads[0](), 7)
})

test('Link spool asks for a spool and sends it for the tool channel', () => {
  const api = fakeApi(TWO_TOOL_PRINTER)
  const panel = panelOf(api)
  buttonsLabelled(draw(panel), 'Spool tag')[0].data.on.click(tagButtonClick())
  menuItemLabelled(draw(panel), 'Link spool').data.on.click()
  assert.equal(panel.tagMenu, null)
  textButtonsLabelled(draw(panel), '#4 Acme Red (PLA)')[0].data.on.click()
  assert.deepEqual(api.sentScripts, ['SH_BIND_CARD_UID CHANNEL=0 SPOOL=4'])
  assert.equal(panel.choice, null)
})

test('with Spoolman picked in the config but not set up in the UI, the spool pick says so', () => {
  const api = fakeApi({ ...TWO_TOOL_PRINTER, 'gcode_macro _SPOOLS_AND_TOOLS': { integrations: 'spoolman' } })
  api.spoolman = { installed: false, spools: [] }
  const panel = panelOf(api)
  buttonsLabelled(draw(panel), 'Spool tag')[0].data.on.click(tagButtonClick())
  menuItemLabelled(draw(panel), 'Link spool').data.on.click()
  assert.match(nodeText(nodesWithRole(draw(panel), 'dialog')[0]), /Spoolman is not set up in this UI\./)
})

test('a title bar action runs at once, Clear all spools only after its confirm', () => {
  const api = fakeApi(TWO_TOOL_PRINTER)
  const titleBar = titleBarOf(api)
  buttonsLabelled(draw(titleBar), 'Detect spools')[0].data.on.click()
  buttonsLabelled(draw(titleBar), 'Clear all spools')[0].data.on.click()
  assert.deepEqual(api.sentScripts, ['SH_DETECT_SPOOLS'])
  const confirmTree = draw(titleBar)
  assert.match(nodeText(nodesWithRole(confirmTree, 'dialog')[0]), /Clear the spool on every tool\?/)
  const appRootLayer = allNodes(confirmTree).find(node => node.tag === APP_ROOT_LAYER)
  assert.equal(nodesWithRole(appRootLayer, 'dialog').length, 1)
  textButtonsLabelled(confirmTree, 'Clear all')[0].data.on.click()
  assert.deepEqual(api.sentScripts, ['SH_DETECT_SPOOLS', 'SH_CLEAR_ALL_SPOOLS'])
  assert.equal(titleBar.confirmAction, null)
})

test('the weight bar is the spool colour, the top stripe says enough left', () => {
  const firstCard = toolCards(draw(panelOf(fakeApi(TWO_TOOL_PRINTER))))[0]
  assert.equal(nodeWithAttr(firstCard, 'data-remaining-bar').data.style.background, '#ff0000')
  assert.equal(nodeWithAttr(firstCard, 'data-weight-stripe').data.style.background, 'var(--v-primary-base)')
})

test('while Spoolman does not answer, the panel warns and keeps it until the user picks the other sources', () => {
  const panel = panelWithSpoolmanDown('warn')
  const warnedTree = draw(panel)
  assert.match(nodeText(nodesWithRole(warnedTree, 'alert')[0]), new RegExp(SPOOLMAN_DOWN))
  assert.match(nodeText(toolCards(warnedTree)[0]), /Acme Red/)
  textButtonsLabelled(warnedTree, USE_OTHER_SOURCES)[0].data.on.click()
  const leftTree = draw(panel)
  assert.equal(nodesWithRole(leftTree, 'alert').length, 0)
  assert.doesNotMatch(nodeText(toolCards(leftTree)[0]), /Acme Red/)
})

test('try-others leaves Spoolman at once, nothing keeps it, neither warns', () => {
  const triedTree = draw(panelWithSpoolmanDown('try-others'))
  assert.equal(nodesWithRole(triedTree, 'alert').length, 0)
  assert.doesNotMatch(nodeText(toolCards(triedTree)[0]), /Acme Red/)
  const keptTree = draw(panelWithSpoolmanDown('nothing'))
  assert.equal(nodesWithRole(keptTree, 'alert').length, 0)
  assert.match(nodeText(toolCards(keptTree)[0]), /Acme Red/)
})

test('with Spoolman answering, the panel shows no warning', () => {
  assert.equal(nodesWithRole(draw(panelOf(fakeApi(TWO_TOOL_PRINTER))), 'alert').length, 0)
})
