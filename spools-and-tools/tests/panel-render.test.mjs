// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// The panel and its title bar against a stand-in for the Switchboard api. Vue cannot mount in node,
// so each render is called with a stand-in instance and its vnodes are read as plain records.

import { test } from 'node:test'
import assert from 'node:assert/strict'

import spoolsAndTools from '../../src/index.mjs'
import { APP_ROOT_LAYER } from '../../src/view/app-root-layer.mjs'
import { stopWatchingPickKeys, watchPickKeys } from '../../src/view/filament-pick.mjs'
import { stopRunOnLeave } from '../../src/view/filament-run.mjs'
import { loadPrintFile, playOnAttach, playOnFilamentChange, setupInPlay, toolFilaments } from '../../src/view/print-play.mjs'
import { onSpoolMarks, toolSpoolMarks } from '../../src/view/spool-left.mjs'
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

function printToolChips (tree) {
  return allNodes(tree).filter(node => node.data?.attrs?.['data-print-tool'])
}

test('the print tool in play in its spool colour shows plain with no dot, the others grey with their sliced colour', () => {
  const panel = panelOf(fakeApi(TWO_TOOL_PRINTER))
  panel.fileTools = [0, 1]
  panel.slicedColours = ['#ff0000', '#00ff00']
  panel.play = { T0: { inPlay: 'T0', done: [] } }
  const chips = printToolChips(draw(panel))
  assert.deepEqual(chips.map(chip => [chip.data.attrs['data-print-tool'], chip.data.attrs['data-prints-now']]), [['T0', 'true'], ['T1', 'false']])
  assert.equal(nodeWithAttr(chips[0], 'data-sliced-colour'), undefined)
  assert.equal(nodeWithAttr(chips[1], 'data-sliced-colour').data.attrs['data-sliced-colour'], '#00ff00')
})

test('the print tool in play in another colour than its spool keeps its sliced colour dot', () => {
  const panel = panelOf(fakeApi(TWO_TOOL_PRINTER))
  panel.fileTools = [0, 1]
  panel.slicedColours = ['#0000ff', '#ff0000']
  panel.play = { T0: { inPlay: 'T0', done: [] } }
  const printingChip = printToolChips(draw(panel))[0]
  assert.equal(printingChip.data.attrs['data-prints-now'], 'true')
  assert.equal(nodeWithAttr(printingChip, 'data-sliced-colour').data.attrs['data-sliced-colour'], '#0000ff')
})

test('the print tool in play nearest its spool colour shows no dot, though the digits differ', () => {
  const panel = panelOf(fakeApi(TWO_TOOL_PRINTER))
  panel.fileTools = [0, 1]
  panel.slicedColours = ['#f00a0a', '#00ff00']
  panel.play = { T0: { inPlay: 'T0', done: [] } }
  assert.equal(nodeWithAttr(printToolChips(draw(panel))[0], 'data-sliced-colour'), undefined)
})

test('the dot weighs only the colours the file prints, not every filament of the project', () => {
  const panel = panelOf(fakeApi(TWO_TOOL_PRINTER))
  panel.fileTools = [0]
  panel.slicedColours = ['#cc0000', '#ff0000']
  panel.play = { T0: { inPlay: 'T0', done: [] } }
  assert.equal(nodeWithAttr(printToolChips(draw(panel))[0], 'data-sliced-colour'), undefined)
})

test('a load mid print reads the next layers at the print cursor and updates that tool only', async () => {
  const printer = { ...TWO_TOOL_PRINTER, print_stats: { state: 'printing', filename: 'cube.gcode' }, virtual_sdcard: { file_position: 500 } }
  const reads = []
  const panel = panelOf(fakeApi(printer))
  panel.$options.spoolsAndTools.api.moonrakerFetch = (path, options) => { reads.push(options.headers.Range); return Promise.resolve({ ok: true, text: () => Promise.resolve('T0\n') }) }
  const keptPlay = { inPlay: null, done: [] }
  panel.fileTools = [0, 1]
  panel.printFileReads = new AbortController()
  panel.play = { T1: keptPlay }
  playOnFilamentChange(panel, { T0: 'ready', T1: 'ready' }, { T0: 'empty', T1: 'ready' })
  await new Promise(setImmediate)
  assert.deepEqual(reads, ['bytes=500-262643'])
  assert.deepEqual(panel.play.T0, { inPlay: 'T0', done: [] })
  assert.equal(panel.play.T1, keptPlay)
})

function settledReads () {
  return new Promise(setImmediate).then(() => new Promise(setImmediate))
}

test('a refused colour read still shows the print tools, and says why', async () => {
  const printer = { ...TWO_TOOL_PRINTER, print_stats: { state: 'printing', filename: 'cube.gcode' }, virtual_sdcard: { file_position: 0, file_size: 900 } }
  const notices = []
  const panel = panelOf(fakeApi(printer))
  panel.$options.spoolsAndTools.api.notify = notice => notices.push(notice)
  panel.$options.spoolsAndTools.api.moonrakerFetch = (path, options) => Promise.resolve(options.headers.Range === 'bytes=-131072' ? { ok: false, status: 404 } : { ok: true, text: () => Promise.resolve('; filament: 1,2\nT0\n') })
  loadPrintFile(panel, 'cube.gcode')
  await settledReads()
  assert.deepEqual(panel.fileTools, [0, 1])
  assert.deepEqual(panel.slicedColours, [])
  assert.deepEqual(notices, ['Cannot read cube.gcode: 404'])
})

test('a refused read of the next layers still settles the attached tool from its tool change', async () => {
  const printer = { ...TWO_TOOL_PRINTER, print_stats: { state: 'printing', filename: 'cube.gcode' }, virtual_sdcard: { file_position: 70000, file_size: 900000 } }
  const notices = []
  const panel = panelOf(fakeApi(printer))
  panel.$options.spoolsAndTools.api.notify = notice => notices.push(notice)
  panel.$options.spoolsAndTools.api.moonrakerFetch = (path, options) => Promise.resolve(readOnRange(options.headers.Range))
  loadPrintFile(panel, 'cube.gcode')
  await settledReads().then(settledReads)
  assert.deepEqual(notices, ['Cannot read cube.gcode: 500'])
  assert.deepEqual(panel.play.T1, { inPlay: 'T1', done: [] })
})

function readOnRange (byteRange) {
  if (byteRange === 'bytes=70000-332143') return { ok: false, status: 500 }
  if (byteRange === 'bytes=4464-71023') return { ok: true, arrayBuffer: () => Promise.resolve(new TextEncoder().encode('G1 X1\nT1\n').buffer) }
  return { ok: true, text: () => Promise.resolve('; filament: 1,2\n') }
}

test('a load on the attached tool that the clues leave open takes the print tool its tool change named', async () => {
  const printer = { ...TWO_TOOL_PRINTER, print_stats: { state: 'printing', filename: 'cube.gcode' }, virtual_sdcard: { file_position: 70000, file_size: 900000 } }
  const reads = []
  const panel = panelOf(fakeApi(printer))
  panel.$options.spoolsAndTools.api.moonrakerFetch = (path, options) => { reads.push(options.headers.Range); return Promise.resolve(loadReadOnRange(options.headers.Range)) }
  panel.fileTools = [0, 1]
  panel.printFileReads = new AbortController()
  panel.play = { T1: { inPlay: 'T1', done: [] } }
  playOnFilamentChange(panel, { T0: 'ready', T1: 'ready' }, { T0: 'ready', T1: 'empty' })
  await settledReads()
  assert.deepEqual(reads, ['bytes=70000-332143', 'bytes=4464-71023'])
  assert.deepEqual(panel.play.T1, { inPlay: 'T1', done: ['T1'] })
})

function loadReadOnRange (byteRange) {
  if (byteRange === 'bytes=4464-71023') return { ok: true, arrayBuffer: () => Promise.resolve(new TextEncoder().encode('G1 X1\nT1\n').buffer) }
  return { ok: true, text: () => Promise.resolve('G0 X1 Y1\n') }
}

function attachPanel (playOfAttachedTool, reads) {
  const printer = { ...TWO_TOOL_PRINTER, print_stats: { state: 'printing', filename: 'cube.gcode' }, virtual_sdcard: { file_position: 70000 } }
  const panel = panelOf(fakeApi(printer))
  panel.$options.spoolsAndTools.api.moonrakerFetch = (path, options) => { reads.push(options.headers.Range); return Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new TextEncoder().encode('G1 X1\nT1\n').buffer) }) }
  panel.fileTools = [0, 1]
  panel.printFileReads = new AbortController()
  panel.play = { T0: { inPlay: null, done: [] }, T1: playOfAttachedTool }
  return panel
}

test('an attached tool with no print tool in play takes the one its tool change named', async () => {
  const reads = []
  const panel = attachPanel({ inPlay: null, done: [] }, reads)
  playOnAttach(panel)
  await settledReads()
  assert.deepEqual(reads, ['bytes=4464-71023'])
  assert.deepEqual(panel.play.T1, { inPlay: 'T1', done: [] })
  assert.deepEqual(panel.play.T0, { inPlay: null, done: [] })
})

test('an attached tool with its print tool in play reads nothing', async () => {
  const reads = []
  const settled = { inPlay: 'T1', done: [] }
  const panel = attachPanel(settled, reads)
  playOnAttach(panel)
  await settledReads()
  assert.deepEqual(reads, [])
  assert.equal(panel.play.T1, settled)
})

test('a load at the end of the file reads nothing', async () => {
  const printer = { ...TWO_TOOL_PRINTER, print_stats: { state: 'printing', filename: 'cube.gcode' }, virtual_sdcard: { file_position: 900, file_size: 900 } }
  const reads = []
  const panel = panelOf(fakeApi(printer))
  panel.$options.spoolsAndTools.api.moonrakerFetch = (path, options) => { reads.push(options.headers.Range); return Promise.resolve({ ok: true, text: () => Promise.resolve('') }) }
  panel.fileTools = [0, 1]
  panel.printFileReads = new AbortController()
  playOnFilamentChange(panel, { T0: 'ready', T1: 'ready' }, { T0: 'empty', T1: 'ready' })
  await settledReads()
  assert.deepEqual(reads, [])
})

// A U1 mid print: E2 holds the gold spool and prints T2, with T4 mapped onto it for later; the next
// layers still print T2.
const GOLD_TAG = Object.freeze({ vendor: 'Zyoro', material: 'PLA', subType: 'Silk', colour: 'D3AF37FF' })
const RAINBOW_TAG = Object.freeze({ vendor: 'eSun', material: 'PLA', subType: 'Rainbow', colour: 'E040FBFF' })
const NO_TAG = Object.freeze({ vendor: 'NONE', material: 'NONE', subType: 'NONE', colour: 'FFFFFFFF' })

function taskOfE2 (spoolIsIn, tag) {
  return {
    extruder_map_table: [0, 1, 2, 3, 2],
    filament_exist: [false, false, spoolIsIn, false],
    filament_vendor: ['NONE', 'NONE', tag.vendor, 'NONE'],
    filament_type: ['NONE', 'NONE', tag.material, 'NONE'],
    filament_sub_type: ['NONE', 'NONE', tag.subType, 'NONE'],
    filament_color_rgba: ['FFFFFFFF', 'FFFFFFFF', tag.colour, 'FFFFFFFF']
  }
}

function goldPrintPanel () {
  const printer = {
    extruder: { state: 'PARKED' },
    extruder1: { state: 'ACTIVATE' },
    extruder2: { state: 'PARKED' },
    extruder3: { state: 'PARKED' },
    print_stats: { state: 'printing', filename: 'cube.gcode' },
    virtual_sdcard: { file_position: 500, file_size: 900000 },
    gcode: { commands: {} },
    print_task_config: taskOfE2(true, GOLD_TAG)
  }
  const api = fakeApi(printer)
  const panel = panelOf(api)
  api.moonrakerFetch = () => Promise.resolve({ ok: true, text: () => Promise.resolve('T2\n') })
  panel.fileTools = [2, 4]
  panel.slicedColours = ['', '', '#d3af37', '', '#00ff00']
  panel.printFileReads = new AbortController()
  panel.play = { T2: { inPlay: 'T2', done: [] } }
  seeSpools(panel)
  return { panel, printer }
}

// The order the panel's watches run in: the spool marks, then the filament.
function changeE2 (panel, printer, spoolIsIn, tag) {
  const filamentBefore = toolFilaments(panel)
  printer.print_task_config = taskOfE2(spoolIsIn, tag)
  seeSpools(panel)
  playOnFilamentChange(panel, toolFilaments(panel), filamentBefore)
}

function seeSpools (panel) {
  onSpoolMarks(panel, toolSpoolMarks(panel, setupInPlay(panel)))
}

test('another spool loaded where the one taken out still prints is a swap', async () => {
  const { panel, printer } = goldPrintPanel()
  changeE2(panel, printer, false, NO_TAG)
  changeE2(panel, printer, true, RAINBOW_TAG)
  await settledReads()
  assert.deepEqual(panel.play.T2, { inPlay: 'T4', done: ['T2'] })
})

test('a load kept as a reseat before the tag is read swaps when the tag names another spool', async () => {
  const { panel, printer } = goldPrintPanel()
  const goldPlay = panel.play.T2
  changeE2(panel, printer, false, NO_TAG)
  changeE2(panel, printer, true, NO_TAG)
  await settledReads()
  assert.equal(panel.play.T2, goldPlay)
  printer.print_task_config = taskOfE2(true, RAINBOW_TAG)
  seeSpools(panel)
  assert.deepEqual(panel.play.T2, { inPlay: 'T4', done: ['T2'] })
  assert.deepEqual(panel.loadsAwaitingSpool, {})
})

test('the same spool put back stays a reseat once its tag is read', async () => {
  const { panel, printer } = goldPrintPanel()
  const goldPlay = panel.play.T2
  changeE2(panel, printer, false, NO_TAG)
  changeE2(panel, printer, true, NO_TAG)
  await settledReads()
  printer.print_task_config = taskOfE2(true, GOLD_TAG)
  seeSpools(panel)
  assert.equal(panel.play.T2, goldPlay)
  assert.deepEqual(panel.loadsAwaitingSpool, {})
})

// Two U1 tools with a spool in the feeder and none at the nozzle, so both offer Load.
const U1_TWO_SPOOLS_IN = {
  ...TWO_TOOL_PRINTER,
  print_task_config: { filament_exist: [true, true] },
  'filament_motion_sensor e0_filament': { filament_detected: false },
  'filament_motion_sensor e1_filament': { filament_detected: false }
}
const CMD_CLICK = { metaKey: true }
const CTRL_CLICK = { ctrlKey: true }

// The page the panel lives in, holding the key and focus listeners the panel adds.
function panelInPage (api) {
  const listeners = {}
  const page = {
    addEventListener: (eventName, listener) => { listeners[eventName] = listener },
    removeEventListener: (eventName, listener) => { if (listeners[eventName] === listener) delete listeners[eventName] }
  }
  const panel = panelOf(api)
  panel.$el = { ownerDocument: { defaultView: page } }
  watchPickKeys(panel)
  return { panel, listeners }
}

function clickLoad (panel, cardPosition, event) {
  buttonsLabelled(draw(panel), 'Load')[cardPosition].data.on.click(event)
}

function settled () {
  return new Promise(resolve => setImmediate(resolve))
}

function confirmLoadOnBoth (panel, listeners) {
  clickLoad(panel, 0, CMD_CLICK)
  clickLoad(panel, 1, CMD_CLICK)
  listeners.keyup({ key: 'Meta' })
  textButtonsLabelled(nodesWithRole(draw(panel), 'dialog')[0], 'Load')[0].data.on.click()
}

// Each command stays running until the test finishes it.
function holdCommands (api) {
  const finishCommands = []
  api.gcode = script => { api.sentScripts.push(script); return new Promise(resolve => finishCommands.push(resolve)) }
  return finishCommands
}

function consoleLines (consoleMethod) {
  return consoleMethod.mock.calls.map(call => call.arguments[0])
}

function runBar (panel) {
  return nodesWithRole(draw(panel), 'status')[0]
}

test('a plain click on Load sends it at once', () => {
  const api = fakeApi(U1_TWO_SPOOLS_IN)
  const { panel } = panelInPage(api)
  clickLoad(panel, 1, {})
  assert.deepEqual(api.sentScripts, ['AUTO_FEEDING EXTRUDER=1 LOAD=1'])
  assert.equal(nodesWithRole(draw(panel), 'dialog').length, 0)
})

test('Cmd or Ctrl clicks pick tools for Load, mark their buttons and send nothing yet', () => {
  const api = fakeApi(U1_TWO_SPOOLS_IN)
  const { panel } = panelInPage(api)
  clickLoad(panel, 1, CMD_CLICK)
  clickLoad(panel, 0, CTRL_CLICK)
  assert.deepEqual(buttonsLabelled(draw(panel), 'Load').map(button => button.data.attrs['aria-pressed']), ['true', 'true'])
  assert.deepEqual(api.sentScripts, [])
  assert.equal(nodesWithRole(draw(panel), 'dialog').length, 0)
})

test('letting go of the key asks, and the confirm loads every picked tool in turn, in tool order', async (context) => {
  context.mock.method(console, 'info', () => {})
  const api = fakeApi(U1_TWO_SPOOLS_IN)
  const { panel, listeners } = panelInPage(api)
  clickLoad(panel, 1, CMD_CLICK)
  clickLoad(panel, 0, CMD_CLICK)
  listeners.keyup({ key: 'Meta' })
  const dialog = nodesWithRole(draw(panel), 'dialog')[0]
  assert.match(nodeText(dialog), /Load E0, E1\?/)
  textButtonsLabelled(dialog, 'Load')[0].data.on.click()
  await settled()
  assert.deepEqual(api.sentScripts, ['AUTO_FEEDING EXTRUDER=0 LOAD=1', 'AUTO_FEEDING EXTRUDER=1 LOAD=1'])
  assert.equal(nodesWithRole(draw(panel), 'dialog').length, 0)
})

test('Cancel drops the pick and sends nothing', () => {
  const api = fakeApi(U1_TWO_SPOOLS_IN)
  const { panel, listeners } = panelInPage(api)
  clickLoad(panel, 0, CMD_CLICK)
  listeners.keyup({ key: 'Control' })
  textButtonsLabelled(nodesWithRole(draw(panel), 'dialog')[0], 'Cancel')[0].data.on.click()
  assert.equal(nodesWithRole(draw(panel), 'dialog').length, 0)
  assert.deepEqual(buttonsLabelled(draw(panel), 'Load').map(button => button.data.attrs['aria-pressed']), ['false', 'false'])
  assert.deepEqual(api.sentScripts, [])
})

test('a key let go with no tool picked, or another key, asks nothing; leaving the page drops the pick', () => {
  const { panel, listeners } = panelInPage(fakeApi(U1_TWO_SPOOLS_IN))
  listeners.keyup({ key: 'Meta' })
  assert.equal(nodesWithRole(draw(panel), 'dialog').length, 0)
  clickLoad(panel, 0, CMD_CLICK)
  listeners.keyup({ key: 'Shift' })
  assert.equal(nodesWithRole(draw(panel), 'dialog').length, 0)
  listeners.blur()
  listeners.keyup({ key: 'Meta' })
  assert.equal(nodesWithRole(draw(panel), 'dialog').length, 0)
})

test('leaving the page keeps a confirm already open', () => {
  const { panel, listeners } = panelInPage(fakeApi(U1_TWO_SPOOLS_IN))
  clickLoad(panel, 0, CMD_CLICK)
  listeners.keyup({ key: 'Meta' })
  listeners.blur()
  assert.equal(nodesWithRole(draw(panel), 'dialog').length, 1)
})

test('a key let go before the mouse button still picks the tool, and asks at once', () => {
  const api = fakeApi(U1_TWO_SPOOLS_IN)
  const { panel, listeners } = panelInPage(api)
  listeners.mousedown(CMD_CLICK)
  listeners.keyup({ key: 'Meta' })
  clickLoad(panel, 1, {})
  listeners.click()
  assert.deepEqual(api.sentScripts, [])
  assert.match(nodeText(nodesWithRole(draw(panel), 'dialog')[0]), /Load E1\?/)
})

test('a click after a pick press is done sends plainly', () => {
  const api = fakeApi(U1_TWO_SPOOLS_IN)
  const { panel, listeners } = panelInPage(api)
  listeners.mousedown(CMD_CLICK)
  listeners.click()
  clickLoad(panel, 0, {})
  assert.deepEqual(api.sentScripts, ['AUTO_FEEDING EXTRUDER=0 LOAD=1'])
})

test('a print started during the run stops the Loads still to go', async (context) => {
  const consoleInfo = context.mock.method(console, 'info', () => {})
  const printer = { ...U1_TWO_SPOOLS_IN, print_stats: { state: 'standby' } }
  const api = fakeApi(printer)
  api.gcode = script => { api.sentScripts.push(script); printer.print_stats = { state: 'printing', filename: 'part.gcode' }; return Promise.resolve() }
  const { panel, listeners } = panelInPage(api)
  confirmLoadOnBoth(panel, listeners)
  await settled()
  assert.deepEqual(api.sentScripts, ['AUTO_FEEDING EXTRUDER=0 LOAD=1'])
  assert.ok(consoleLines(consoleInfo).includes('🧵🖋️ Load E1: skipped, it cannot Load now'))
})

test('the first command the printer refuses stops the rest and shows why', async (context) => {
  context.mock.method(console, 'info', () => {})
  const consoleWarn = context.mock.method(console, 'warn', () => {})
  const api = fakeApi(U1_TWO_SPOOLS_IN)
  const notices = []
  api.gcode = script => { api.sentScripts.push(script); return Promise.reject(new Error('Feeder jammed')) }
  api.notify = notice => notices.push(notice)
  const { panel, listeners } = panelInPage(api)
  confirmLoadOnBoth(panel, listeners)
  await settled()
  assert.deepEqual(api.sentScripts, ['AUTO_FEEDING EXTRUDER=0 LOAD=1'])
  assert.deepEqual(notices, ['Load E0 failed: Feeder jammed'])
  assert.deepEqual(consoleLines(consoleWarn), ['🧵🖋️ Load E0 failed: Feeder jammed; not sent: E1'])
  assert.equal(runBar(panel), undefined)
})

test('each step of the run goes to the console, on lines starting with the Spools and Tools mark', async (context) => {
  const consoleInfo = context.mock.method(console, 'info', () => {})
  const { panel, listeners } = panelInPage(fakeApi(U1_TWO_SPOOLS_IN))
  confirmLoadOnBoth(panel, listeners)
  await settled()
  assert.deepEqual(consoleLines(consoleInfo), [
    '🧵🖋️ Load E0, E1: start',
    '🧵🖋️ Load E0 (1 of 2): AUTO_FEEDING EXTRUDER=0 LOAD=1',
    '🧵🖋️ Load E1 (2 of 2): AUTO_FEEDING EXTRUDER=1 LOAD=1',
    '🧵🖋️ Load done'
  ])
})

test('while the Loads run, a bar shows the tool in turn, and goes when they are done', async (context) => {
  context.mock.method(console, 'info', () => {})
  const api = fakeApi(U1_TWO_SPOOLS_IN)
  const finishCommands = holdCommands(api)
  const { panel, listeners } = panelInPage(api)
  confirmLoadOnBoth(panel, listeners)
  assert.equal(nodeText(runBar(panel)), 'Load E0, 1 of 2.Stop')
  finishCommands[0]()
  await settled()
  assert.equal(nodeText(runBar(panel)), 'Load E1, 2 of 2.Stop')
  finishCommands[1]()
  await settled()
  assert.equal(runBar(panel), undefined)
})

test('Stop lets the tool in turn finish and sends none of the rest', async (context) => {
  const consoleInfo = context.mock.method(console, 'info', () => {})
  const api = fakeApi(U1_TWO_SPOOLS_IN)
  const finishCommands = holdCommands(api)
  const { panel, listeners } = panelInPage(api)
  confirmLoadOnBoth(panel, listeners)
  textButtonsLabelled(runBar(panel), 'Stop')[0].data.on.click()
  assert.equal(nodeText(runBar(panel)), 'Load E0, 1 of 2. Stopping after this one.')
  finishCommands[0]()
  await settled()
  assert.deepEqual(api.sentScripts, ['AUTO_FEEDING EXTRUDER=0 LOAD=1'])
  assert.equal(runBar(panel), undefined)
  assert.equal(consoleLines(consoleInfo).at(-1), '🧵🖋️ Load stopped by the user; not sent: E1')
})

test('a refused last command names no tool left to send', async (context) => {
  context.mock.method(console, 'info', () => {})
  const consoleWarn = context.mock.method(console, 'warn', () => {})
  const api = fakeApi(U1_TWO_SPOOLS_IN)
  api.gcode = script => { api.sentScripts.push(script); return api.sentScripts.length === 2 ? Promise.reject(new Error('Feeder jammed')) : Promise.resolve() }
  const { panel, listeners } = panelInPage(api)
  confirmLoadOnBoth(panel, listeners)
  await settled()
  assert.deepEqual(consoleLines(consoleWarn), ['🧵🖋️ Load E1 failed: Feeder jammed'])
})

test('while the Loads run, Load stays off on every tool, so no second run mixes in', async (context) => {
  context.mock.method(console, 'info', () => {})
  const api = fakeApi(U1_TWO_SPOOLS_IN)
  const finishCommands = holdCommands(api)
  const { panel, listeners } = panelInPage(api)
  confirmLoadOnBoth(panel, listeners)
  assert.deepEqual(buttonsLabelled(draw(panel), 'Load').map(button => button.data.attrs.disabled), [true, true])
  finishCommands[0]()
  await settled()
  finishCommands[1]()
  await settled()
  assert.deepEqual(buttonsLabelled(draw(panel), 'Load').map(button => button.data.attrs.disabled), [false, false])
})

test('leaving the page stops the run after the tool in turn', async (context) => {
  const consoleInfo = context.mock.method(console, 'info', () => {})
  const api = fakeApi(U1_TWO_SPOOLS_IN)
  const finishCommands = holdCommands(api)
  const { panel, listeners } = panelInPage(api)
  confirmLoadOnBoth(panel, listeners)
  stopRunOnLeave(panel)
  finishCommands[0]()
  await settled()
  assert.deepEqual(api.sentScripts, ['AUTO_FEEDING EXTRUDER=0 LOAD=1'])
  assert.equal(consoleLines(consoleInfo).at(-1), '🧵🖋️ Load stopped by leaving the page; not sent: E1')
})

test('Stop pressed while the last tool runs is noted when it is done', async (context) => {
  const consoleInfo = context.mock.method(console, 'info', () => {})
  const api = fakeApi(U1_TWO_SPOOLS_IN)
  const finishCommands = holdCommands(api)
  const { panel, listeners } = panelInPage(api)
  confirmLoadOnBoth(panel, listeners)
  finishCommands[0]()
  await settled()
  textButtonsLabelled(runBar(panel), 'Stop')[0].data.on.click()
  finishCommands[1]()
  await settled()
  assert.equal(consoleLines(consoleInfo).at(-1), '🧵🖋️ Load done; stopped by the user with the last tool already sent')
})

test('a confirm whose tools can no longer Load starts no run', (context) => {
  const consoleInfo = context.mock.method(console, 'info', () => {})
  const printer = { ...U1_TWO_SPOOLS_IN }
  const api = fakeApi(printer)
  const { panel, listeners } = panelInPage(api)
  clickLoad(panel, 0, CMD_CLICK)
  listeners.keyup({ key: 'Meta' })
  const loadButton = textButtonsLabelled(nodesWithRole(draw(panel), 'dialog')[0], 'Load')[0]
  printer.print_stats = { state: 'printing', filename: 'part.gcode' }
  loadButton.data.on.click()
  assert.deepEqual(api.sentScripts, [])
  assert.equal(runBar(panel), undefined)
  assert.deepEqual(consoleLines(consoleInfo), ['🧵🖋️ Load: no picked tool can Load now'])
})

test('a printer that turns multi Load off sends a Cmd click at once', () => {
  const api = fakeApi({ ...TWO_TOOL_PRINTER, gcode: { commands: { ...TWO_TOOL_PRINTER.gcode.commands, LOAD_FILAMENT: {} } } })
  const { panel } = panelInPage(api)
  clickLoad(panel, 0, CMD_CLICK)
  assert.deepEqual(api.sentScripts, ['LOAD_FILAMENT'])
  assert.equal(nodesWithRole(draw(panel), 'dialog').length, 0)
})

test('the panel stops watching the keys when it goes', () => {
  const { panel, listeners } = panelInPage(fakeApi(U1_TWO_SPOOLS_IN))
  stopWatchingPickKeys(panel)
  assert.deepEqual(Object.keys(listeners), [])
})
