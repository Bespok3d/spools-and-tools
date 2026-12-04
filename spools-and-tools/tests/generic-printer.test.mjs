// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// The generic printer module: any Klipper tool changer, a printer with more than one extruder.

import { test } from 'node:test'
import assert from 'node:assert/strict'

import { generic } from '../../src/printers/generic.mjs'

const TOOL_CHANGER = {
  extruder2: {},
  extruder: {},
  extruder1: {},
  extruder_stepper: {},
  toolhead: { extruder: 'extruder1' },
  'filament_switch_sensor extruder': { filament_detected: true },
  'filament_motion_sensor extruder1': { filament_detected: false },
  'filament_switch_sensor extruder2': { filament_detected: null }
}

function toolNamed (printer, toolName) {
  return generic.tools(printer, null).find(tool => tool.name === toolName)
}

test('a printer with more than one extruder is generic, a single extruder printer is not', () => {
  assert.equal(generic.detect(TOOL_CHANGER), true)
  assert.equal(generic.detect({ extruder: {}, toolhead: {} }), false)
  assert.equal(generic.detect({ toolhead: {} }), false)
})

test('one tool per extruder, in extruder order, numbered by the extruder', () => {
  assert.deepEqual(generic.tools(TOOL_CHANGER, null).map(tool => [tool.name, tool.extruder]), [['T0', 'extruder'], ['T1', 'extruder1'], ['T2', 'extruder2']])
})

test('the attached tool is the toolhead extruder', () => {
  assert.deepEqual(generic.tools(TOOL_CHANGER, null).map(tool => tool.attached), [false, true, false])
})

test('a filament sensor named after the extruder tells ready or empty, else unknown', () => {
  assert.deepEqual(generic.tools(TOOL_CHANGER, null).map(tool => tool.filament), ['ready', 'empty', 'unknown'])
  assert.equal(toolNamed({ extruder: {} }, 'T0').filament, 'unknown')
})

test('print tools are the file tools with the same number, and a generic tool has no tag', () => {
  const tools = generic.tools(TOOL_CHANGER, [0, 2, 5])
  assert.deepEqual(tools.map(tool => tool.printTools), [['T0'], [], ['T2']])
  assert.deepEqual(tools.map(tool => tool.tag), [null, null, null])
})

test('attach runs the tool macro when there is one, else activates the extruder', () => {
  const tool = toolNamed(TOOL_CHANGER, 'T2')
  assert.equal(generic.attach({ gcode: { commands: { T2: {} } } }, tool), 'T2')
  assert.equal(generic.attach({}, tool), 'ACTIVATE_EXTRUDER EXTRUDER=extruder2')
  assert.equal(generic.detach({}, tool), null)
})

test('load and unload need the tool attached and the macro registered', () => {
  const macros = { gcode: { commands: { LOAD_FILAMENT: {}, UNLOAD_FILAMENT: {} } } }
  const attachedTool = toolNamed(TOOL_CHANGER, 'T1')
  const parkedTool = toolNamed(TOOL_CHANGER, 'T0')
  assert.equal(generic.load(macros, attachedTool), 'LOAD_FILAMENT')
  assert.equal(generic.unload(macros, attachedTool), 'UNLOAD_FILAMENT')
  assert.equal(generic.load(macros, parkedTool), null)
  assert.equal(generic.load({}, attachedTool), null)
})
