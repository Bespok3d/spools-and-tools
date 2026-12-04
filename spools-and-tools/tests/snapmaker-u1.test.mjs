// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// The Snapmaker U1 printer module: four tools, the feeders, the RFID tag fields and the slicer's
// tool map.

import { test } from 'node:test'
import assert from 'node:assert/strict'

import { snapmakerU1 } from '../../src/printers/snapmaker-u1/index.mjs'
import { feederSaysLoaded, u1Filament } from '../../src/printers/snapmaker-u1/filament.mjs'
import { u1PrintTools, u1Tag } from '../../src/printers/snapmaker-u1/print-task.mjs'

const FEEDER_ON = { module_exist: true, disable_auto: false }

function u1Printer (fields) {
  return {
    extruder: { state: 'PARKED' },
    extruder1: { state: 'ACTIVATE' },
    extruder2: { state: 'PARKED' },
    extruder3: { state: 'PARKED' },
    print_task_config: { filament_exist: [true, true, false, true] },
    ...fields
  }
}

function taskWith (fields) {
  return { filament_exist: [true, true, true, true], filament_type: ['PLA', 'NONE', 'PETG', 'PLA'], ...fields }
}

test('the U1 is the printer that reports a print task config', () => {
  assert.equal(snapmakerU1.detect(u1Printer({})), true)
  assert.equal(snapmakerU1.detect({ extruder: {} }), false)
})

test('one tool per U1 extruder the printer reports', () => {
  const printer = u1Printer({})
  delete printer.extruder3
  assert.deepEqual(snapmakerU1.tools(printer, null).map(tool => [tool.index, tool.name, tool.label, tool.extruder]), [[0, 'T0', 'E0', 'extruder'], [1, 'T1', 'E1', 'extruder1'], [2, 'T2', 'E2', 'extruder2']])
})

test('the attached tool is the extruder in the ACTIVATE state', () => {
  assert.deepEqual(snapmakerU1.tools(u1Printer({}), null).map(tool => tool.attached), [false, true, false, false])
})

test('with no extruder state, the attached tool is the toolhead extruder', () => {
  const printer = u1Printer({ extruder: {}, extruder1: {}, extruder2: {}, extruder3: {}, toolhead: { extruder: 'extruder2' } })
  assert.deepEqual(snapmakerU1.tools(printer, null).map(tool => tool.attached), [false, false, true, false])
})

test('attach and detach pick and park, with no number for the first tool', () => {
  const [firstTool, secondTool] = snapmakerU1.tools(u1Printer({}), null)
  assert.equal(snapmakerU1.attach({}, firstTool), 'PICK_EXTRUDER')
  assert.equal(snapmakerU1.detach({}, secondTool), 'PARK_EXTRUDER1')
})

test('a tool with filament in its nozzle unloads, any other loads, with the auto feeding', () => {
  const thirdTool = { index: 2, filament: 'ready' }
  const loadedTool = { index: 2, filament: 'loaded' }
  assert.equal(snapmakerU1.load({}, thirdTool), 'AUTO_FEEDING EXTRUDER=2 LOAD=1')
  assert.equal(snapmakerU1.unload({}, thirdTool), null)
  assert.equal(snapmakerU1.load({}, loadedTool), null)
  assert.equal(snapmakerU1.unload({}, loadedTool), 'AUTO_FEEDING EXTRUDER=2 UNLOAD=1')
})

test('the feeder knows the nozzle only when it exists, runs auto, and has not failed', () => {
  assert.equal(feederSaysLoaded({ ...FEEDER_ON, channel_state: 'load_finish' }), true)
  assert.equal(feederSaysLoaded({ ...FEEDER_ON, channel_state: 'unload_heating' }), true)
  assert.equal(feederSaysLoaded({ ...FEEDER_ON, channel_state: 'unload_finish' }), false)
  assert.equal(feederSaysLoaded({ ...FEEDER_ON, channel_state: 'idle' }), null)
  assert.equal(feederSaysLoaded({ ...FEEDER_ON, channel_state: 'load_fail' }), null)
  assert.equal(feederSaysLoaded({ ...FEEDER_ON, disable_auto: true, channel_state: 'load_finish' }), null)
  assert.equal(feederSaysLoaded({ channel_state: 'load_finish' }), null)
  assert.equal(feederSaysLoaded(null), null)
})

test('the feeder verdict decides the nozzle first; tools 2 and 3 feed from the right', () => {
  const printer = u1Printer({
    'filament_feed right': { extruder3: { ...FEEDER_ON, channel_state: 'unload_finish' } },
    'filament_motion_sensor e3_filament': { filament_detected: true }
  })
  assert.equal(u1Filament(printer, 3), 'ready')
})

test('with no feeder verdict, the motion sensor decides the nozzle', () => {
  const printer = u1Printer({ 'filament_motion_sensor e0_filament': { filament_detected: false } })
  assert.equal(u1Filament(printer, 0), 'ready')
})

test('with no feeder and no sensor, a spool in the tool counts as loaded', () => {
  assert.equal(u1Filament(u1Printer({}), 1), 'loaded')
  assert.equal(u1Filament(u1Printer({}), 2), 'empty')
})

test('the tag carries the material, its colours and a name without NONE', () => {
  const printer = { print_task_config: taskWith({ filament_vendor: ['Snapmaker'], filament_sub_type: ['NONE'], filament_color_rgba: ['FF0000FF'] }) }
  assert.deepEqual(u1Tag(printer, 0), { material: 'PLA', colours: ['#FF0000'], name: 'Snapmaker PLA' })
})

test('a multi colour tag lists its colours, as many as it counts', () => {
  const printer = { print_task_config: taskWith({ filament_color_multi: [{ nums: 2, colors: ['00FF00FF', '0000FFFF', 'FFFFFFFF'] }] }) }
  assert.deepEqual(u1Tag(printer, 0).colours, ['#00FF00', '#0000FF'])
})

test('a tag with no colour is white', () => {
  assert.deepEqual(u1Tag({ print_task_config: taskWith({}) }, 2).colours, ['#FFFFFF'])
})

test('no spool, or no material on the tag, means no tag', () => {
  assert.equal(u1Tag({ print_task_config: taskWith({ filament_exist: [false] }) }, 0), null)
  assert.equal(u1Tag({ print_task_config: taskWith({}) }, 1), null)
  assert.equal(u1Tag({ print_task_config: taskWith({ filament_type: [''] }) }, 0), null)
})

test('print tools are the slicer tools mapped onto this tool', () => {
  const printer = { print_task_config: { extruder_map_table: [2, 0, 2, 3] } }
  assert.deepEqual(u1PrintTools(printer, 2, [0, 1, 2]), ['T0', 'T2'])
  assert.deepEqual(u1PrintTools(printer, 2, null), [])
})
