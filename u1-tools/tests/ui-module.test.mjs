// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// The tools snap-in against a stand-in for the switchboard api. Vue cannot mount in node, so the
// panel's render is called with a stand-in instance and its vnodes are read as plain records.

import { test } from 'node:test'
import assert from 'node:assert/strict'

import toolsSnapIn, {
  afcLanes, barIsOpen, ejectOffReason, filamentLine, offeredActions, spoolAddedMessage,
  spoolColours, spoolLabel, stripeBackground, toolLabel, toolTooltip
} from '../files/ui-modules/u1-tools.mjs'

const SPOOLMAN_COMMANDS = { SH_ADD_SPOOL_FROM_TAG: {}, SH_APPLY_TAG_TO_SPOOL: {}, SH_BIND_CARD_UID: {} }

function laneObject (laneName, toolNumber, fields) {
  return { name: laneName, lane: toolNumber, spool_id: null, filament_name: '', material: 'NONE', color: '#ffffff', colors: ['#ffffff'], ...fields }
}

function printerWith (lanes, fields) {
  const laneObjects = Object.fromEntries(lanes.map(lane => [`AFC_lane ${lane.name}`, lane]))
  return { AFC: { lanes: lanes.map(lane => lane.name), current_lane: null }, print_stats: { state: 'standby' }, gcode: { commands: {} }, ...laneObjects, ...fields }
}

function fakeApi (printer) {
  const sentScripts = []
  const notices = []
  const patches = []
  const tiles = []
  return {
    sentScripts,
    notices,
    patches,
    tiles,
    printer,
    gcode: script => { sentScripts.push(script); return Promise.resolve() },
    notify: message => notices.push(message),
    patchTile: (sharedName, patcher) => patches.push({ sharedName, patcher }),
    addTile: tile => tiles.push(tile)
  }
}

function drawElement (tag, data, children) {
  if (Array.isArray(data) || typeof data === 'string') return { tag, data: {}, children: textOrNodes(data) }
  return { tag, data: data ?? {}, children: textOrNodes(children) }
}

function textOrNodes (children) {
  return typeof children === 'string' ? [{ text: children }] : (children ?? [])
}

function panelOf (api) {
  toolsSnapIn.setup(api)
  const component = api.tiles[0].component
  return { $options: component, $vuetify: { theme: { dark: true } }, $store: { state: {}, dispatch: () => Promise.resolve() }, $watch: () => () => {}, ...component.data() }
}

function drawPanel (panel) {
  return panel.$options.render.call(panel, drawElement)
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

test('the AFC tile is replaced by an empty tile and the tools tile is added', () => {
  const api = fakeApi(printerWith([]))
  toolsSnapIn.setup(api)
  assert.equal(api.patches[0].sharedName, 'afc')
  const hidden = api.patches[0].patcher({ name: 'afc-own' })
  assert.deepEqual(hidden.render(drawElement), { tag: undefined, data: {}, children: [] })
  assert.equal(api.tiles[0].name, 'tools')
  assert.equal(api.tiles[0].title, 'Tools')
})

test('the tiles accept the component cache Vue writes onto them', () => {
  const api = fakeApi(printerWith([]))
  toolsSnapIn.setup(api)
  assert.ok(Object.isExtensible(api.patches[0].patcher({ name: 'afc-own' })))
  assert.ok(Object.isExtensible(api.tiles[0].component))
})

test('the panel draws one row per lane, in the order AFC lists them', () => {
  const printer = printerWith([laneObject('E0', 0, { filament_name: 'eSun PLA Rainbow', material: 'PLA' }), laneObject('E1', 1)])
  const tree = drawPanel(panelOf(fakeApi(printer)))
  assert.equal(tree.children.length, 2)
  assert.match(nodeText(tree.children[0]), /T0 \(E0\)eSun PLA Rainbow, PLA/)
  assert.match(nodeText(tree.children[1]), /T1 \(E1\)No spool/)
})

test('a printer with no AFC lanes says so instead of drawing an empty panel', () => {
  assert.match(nodeText(drawPanel(panelOf(fakeApi({})))), /no tools/)
})

test('afcLanes skips a lane name with no lane object', () => {
  const printer = { AFC: { lanes: ['E0', 'E9'] }, 'AFC_lane E0': laneObject('E0', 0) }
  assert.deepEqual(afcLanes(printer).map(lane => lane.name), ['E0'])
})

test('a lane with no tool number is labelled by its name alone', () => {
  assert.equal(toolLabel(laneObject('E0', 2)), 'T2 (E0)')
  assert.equal(toolLabel(laneObject('lane1', null)), 'lane1')
})

test('the filament line is the lane name and material, then Spoolman, or No spool', () => {
  assert.equal(filamentLine(laneObject('E0', 0, { filament_name: 'PLA Basic', material: 'PLA' })), 'PLA Basic, PLA')
  assert.equal(filamentLine(laneObject('E0', 0)), 'No spool')
  assert.equal(filamentLine(laneObject('E0', 0), { filament: { name: 'PLA Matte', material: 'PLA' } }), 'PLA Matte, PLA')
})

test('a lane whose tag knows nothing has no material and no white swatch', () => {
  assert.equal(filamentLine(laneObject('E0', 0)), 'No spool')
  assert.deepEqual(spoolColours(laneObject('E0', 0), undefined), [])
  assert.deepEqual(spoolColours(laneObject('E0', 0, { material: 'PLA' }), undefined), ['#ffffff'])
})

test('the tooltip adds the vendor only when the name does not start with it', () => {
  const spool = { filament: { vendor: { name: 'eSun' } } }
  assert.equal(toolTooltip(laneObject('E0', 0, { filament_name: 'eSun PLA Basic' }), spool), 'eSun PLA Basic')
  assert.equal(toolTooltip(laneObject('E0', 0, { filament_name: 'PLA Basic' }), spool), 'eSun PLA Basic')
  assert.equal(toolTooltip(laneObject('E0', 0, { filament_name: 'PLA Basic' }), undefined), 'PLA Basic')
  assert.equal(toolTooltip(laneObject('E0', 0), { filament: { name: 'PLA Matte', vendor: { name: 'eSun' } } }), 'eSun PLA Matte')
})

test('the richest colour record wins, a tie keeps Spoolman, and a non hex colour is dropped', () => {
  const rainbowLane = laneObject('E0', 0, { material: 'PLA', colors: ['#30D68B', '#E736D4', 'A8C70C', 'red'] })
  const oneColourSpool = { filament: { color_hex: '112233' } }
  const greyLane = laneObject('E1', 1, { material: 'PLA', color: '#808080', colors: [] })
  assert.deepEqual(spoolColours(rainbowLane, oneColourSpool), ['#30d68b', '#e736d4', '#a8c70c'])
  assert.deepEqual(spoolColours(greyLane, oneColourSpool), ['#112233'])
  assert.deepEqual(spoolColours(greyLane, undefined), ['#808080'])
  assert.deepEqual(spoolColours(laneObject('E1', 1, { material: 'PLA', color: 'none', colors: [] }), undefined), [])
})

test('a multi colour Spoolman spool is read from its comma separated hexes', () => {
  const twoColourSpool = { filament: { color_hex: '', multi_color_hexes: 'FF0000,0000ff' } }
  assert.deepEqual(spoolColours(laneObject('E0', 0), twoColourSpool), ['#ff0000', '#0000ff'])
})

test('several colours are drawn as hard stripes and one colour as a fill', () => {
  assert.equal(stripeBackground(['#ff0000']), '#ff0000')
  assert.equal(stripeBackground(['#ff0000', '#0000ff']), 'linear-gradient(90deg, #ff0000 0% 50%, #0000ff 50% 100%)')
})

test('Eject is off on a tool not in use and while printing, and on while paused', () => {
  const lane = laneObject('E0', 0)
  const mounted = printerWith([lane], { AFC: { lanes: ['E0'], current_lane: 'E0' } })
  assert.equal(ejectOffReason(printerWith([lane]), lane), 'Only the tool in use can be ejected')
  assert.equal(ejectOffReason({ ...mounted, print_stats: { state: 'printing' } }, lane), 'Not while printing')
  assert.equal(ejectOffReason({ ...mounted, print_stats: { state: 'paused' } }, lane), null)
  assert.equal(ejectOffReason(mounted, lane), null)
})

test('Eject on the tool in use sends LANE_UNLOAD for its lane', () => {
  const api = fakeApi(printerWith([laneObject('E2', 2)], { AFC: { lanes: ['E2'], current_lane: 'E2' } }))
  const [eject] = buttonsLabelled(drawPanel(panelOf(api)), 'Eject')
  assert.equal(eject.data.attrs.disabled, false)
  eject.data.on.click()
  assert.deepEqual(api.sentScripts, ['LANE_UNLOAD LANE=E2'])
})

test('Eject on a tool not in use is drawn disabled with its reason', () => {
  const [eject] = buttonsLabelled(drawPanel(panelOf(fakeApi(printerWith([laneObject('E0', 0)])))), 'Eject')
  assert.equal(eject.data.attrs.disabled, true)
  assert.equal(eject.data.attrs.title, 'Only the tool in use can be ejected')
  assert.match(eject.data.class.join(' '), /v-btn--disabled/)
})

test('a refused gcode is shown as a notice', async () => {
  const api = { ...fakeApi(printerWith([laneObject('E0', 0)], { AFC: { lanes: ['E0'], current_lane: 'E0' } })), gcode: () => Promise.reject({ code: 400, message: 'Lane busy' }) }
  const [eject] = buttonsLabelled(drawPanel(panelOf(api)), 'Eject')
  await eject.data.on.click()
  assert.deepEqual(api.notices, ['Lane busy'])
})

test('the Spoolman buttons are offered only for the commands the printer has', () => {
  assert.deepEqual(offeredActions({ gcode: { commands: {} } }), [])
  assert.deepEqual(offeredActions({ gcode: { commands: { SH_BIND_CARD_UID: {} } } }).map(action => action.label), ['Link spool'])
  const tree = drawPanel(panelOf(fakeApi(printerWith([laneObject('E0', 0)]))))
  assert.equal(buttonsLabelled(tree, 'Add spool').length, 0)
})

test('the bar is open on an unknown spool, closed on a known one, and a toggle is forgotten when that changes', () => {
  assert.equal(barIsOpen({}, 'E0', false), true)
  assert.equal(barIsOpen({}, 'E0', true), false)
  assert.equal(barIsOpen({ E0: { open: true, spoolWasKnown: true } }, 'E0', true), true)
  assert.equal(barIsOpen({ E0: { open: true, spoolWasKnown: true } }, 'E0', false), true)
  assert.equal(barIsOpen({ E0: { open: false, spoolWasKnown: false } }, 'E0', true), false)
  assert.equal(barIsOpen({ E0: { open: false, spoolWasKnown: false } }, 'E0', false), false)
})

test('the collapse strip closes the open bar of a lane', () => {
  const panel = panelOf(fakeApi(printerWith([laneObject('E0', 0)], { gcode: { commands: SPOOLMAN_COMMANDS } })))
  const strip = allNodes(drawPanel(panel)).find(node => node.data?.attrs?.title === 'Hide the spool buttons')
  strip.data.on.click()
  assert.deepEqual(panel.barMemory, { E0: { open: false, spoolWasKnown: false } })
  assert.equal(buttonsLabelled(drawPanel(panel), 'Add spool').length, 0)
})

test('Add spool is off on a lane whose spool Spoolman knows', () => {
  const printer = printerWith([laneObject('E0', 0, { spool_id: 7 })], { gcode: { commands: SPOOLMAN_COMMANDS } })
  const panel = { ...panelOf(fakeApi(printer)), $store: { state: { spoolman: { spools: [{ id: 7, filament: {} }] } } }, barMemory: { E0: { open: true, spoolWasKnown: true } } }
  const [addSpool] = buttonsLabelled(drawPanel(panel), 'Add spool')
  assert.equal(addSpool.data.attrs.disabled, true)
  assert.equal(addSpool.data.attrs.title, 'This lane is already on a Spoolman spool')
})

test('Add spool sends the command for the lane channel, closes the bar and greets the new spool', async context => {
  context.mock.timers.enable({ apis: ['setTimeout'] })
  const api = fakeApi(printerWith([laneObject('E3', 3)], { gcode: { commands: SPOOLMAN_COMMANDS } }))
  const watchers = []
  const spools = [{ id: 42, filament: {}, remaining_weight: 1000 }]
  const panel = { ...panelOf(api), $store: { state: { spoolman: { spools } }, dispatch: () => Promise.resolve() }, $watch: (readValue, onChange) => { watchers.push(onChange); return () => {} } }
  buttonsLabelled(drawPanel(panel), 'Add spool')[0].data.on.click()
  assert.deepEqual(api.sentScripts, ['SH_ADD_SPOOL_FROM_TAG CHANNEL=3'])
  watchers[0](42)
  await new Promise(setImmediate)
  assert.deepEqual(api.notices, ['Spool added'])
  assert.deepEqual(panel.barMemory, { E3: { open: false, spoolWasKnown: true } })
})

test('Add spool says nothing when the lane never gets a spool', async context => {
  context.mock.timers.enable({ apis: ['setTimeout'] })
  const api = fakeApi(printerWith([laneObject('E3', 3)], { gcode: { commands: SPOOLMAN_COMMANDS } }))
  const panel = panelOf(api)
  buttonsLabelled(drawPanel(panel), 'Add spool')[0].data.on.click()
  context.mock.timers.tick(30000)
  await new Promise(setImmediate)
  assert.deepEqual(api.notices, [])
  assert.deepEqual(panel.barMemory, {})
})

test('a pick button opens the chooser with the spools of the UI store, and a pick sends the command', () => {
  const api = fakeApi(printerWith([laneObject('E1', 1)], { gcode: { commands: SPOOLMAN_COMMANDS } }))
  const spools = [{ id: 24, filament: { name: 'PLA Basic', material: 'PLA', vendor: { name: 'FlashForge' } } }]
  const dispatched = []
  const panel = { ...panelOf(api), $store: { state: { server: { spoolman: { spools } } }, dispatch: action => dispatched.push(action) } }
  buttonsLabelled(drawPanel(panel), 'Link spool')[0].data.on.click()
  assert.deepEqual(dispatched, ['server/spoolman/refreshSpools'])
  const chooser = allNodes(drawPanel(panel)).find(node => node.tag === 'select')
  assert.deepEqual(chooser.children.slice(1).map(nodeText), ['#24 FlashForge PLA Basic (PLA)'])
  chooser.data.on.change({ target: { value: '24' } })
  assert.equal(panel.choice, null)
  assert.deepEqual(api.sentScripts, ['SH_BIND_CARD_UID CHANNEL=1 SPOOL=24'])
})

test('Cancel closes the chooser without sending anything', () => {
  const api = fakeApi(printerWith([laneObject('E1', 1)], { gcode: { commands: SPOOLMAN_COMMANDS } }))
  const panel = panelOf(api)
  buttonsLabelled(drawPanel(panel), 'Update spool data')[0].data.on.click()
  buttonsLabelled(drawPanel(panel), 'Cancel')[0].data.on.click()
  assert.equal(panel.choice, null)
  assert.deepEqual(api.sentScripts, [])
})

test('the spool label reads id, vendor, name and material', () => {
  assert.equal(spoolLabel({ id: 3, filament: { name: 'PLA', vendor: { name: 'eSun' }, material: 'PLA' } }), '#3 eSun PLA (PLA)')
  assert.equal(spoolLabel({ id: 4 }), '#4')
})

test('the added spool message asks for a weight only when Spoolman tracks none', () => {
  assert.equal(spoolAddedMessage({ remaining_weight: 900 }), 'Spool added')
  assert.equal(spoolAddedMessage(undefined), 'Spool added')
  assert.match(spoolAddedMessage({ remaining_weight: null }), /no weight in Spoolman/)
})
