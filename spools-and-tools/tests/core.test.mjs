// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// The printer-free core: which printer module and integrations run, which tools a print file uses,
// and which commands a tool card offers.

import { test } from 'node:test'
import assert from 'node:assert/strict'

import { chosenIntegrations, chosenPrinterModule } from '../../src/core/choice.mjs'
import { fileInPlay, fileToolsFromHeader, lastToolChange, passedText, printsBeforeToolChange, readFileTools, readLastToolChange, readPrintWindow, readSlicedColours, slicedColoursOf, windowTools } from '../../src/core/print-file.mjs'
import { NOT_WHILE_PRINTING, NO_FILAMENT_IN_TOOL, isRegistered } from '../../src/core/printing.mjs'
import { headerActionsOf, spoolIdOf, spoolPickOffReason, toolActionsOf } from '../../src/core/spool-integrations.mjs'
import { NO_PICK, pickAfterClick, pickedCommands, picksSeveral } from '../../src/core/filament-pick.mjs'
import { attachCommand, cardAttaches, filamentCommands } from '../../src/core/tool-commands.mjs'

const CHOICE_MACRO = 'gcode_macro _SPOOLS_AND_TOOLS'
const FIRST_MODULE = { id: 'first', detect: () => false }
const SECOND_MODULE = { id: 'second', detect: () => true }
const FOUND_INTEGRATION = { id: 'found', detect: () => true }
const MISSING_INTEGRATION = { id: 'missing', detect: () => false }
const EVERY_INTEGRATION = [FOUND_INTEGRATION, MISSING_INTEGRATION]
const SCRIPTED_MODULE = { attach: () => 'ATTACH', detach: () => 'DETACH', load: () => 'LOAD', unload: () => 'UNLOAD' }
const SILENT_MODULE = { attach: () => null, detach: () => null, load: () => null, unload: () => null }
const IDLE_PRINTER = { print_stats: { state: 'standby' } }
const PRINTING_PRINTER = { print_stats: { state: 'printing', filename: 'part.gcode' } }
const PAUSED_PRINTER = { print_stats: { state: 'paused', filename: 'part.gcode' } }

function toolWith (fields) {
  return { index: 0, name: 'T0', extruder: 'extruder', attached: false, filament: 'ready', printTools: [], tag: null, ...fields }
}

function choicePrinter (choice) {
  return { [CHOICE_MACRO]: { printer_module: 'auto', integrations: 'auto', ...choice } }
}

test('the printer module named in the config wins over detection', () => {
  assert.equal(chosenPrinterModule(choicePrinter({ printer_module: 'first' }), [FIRST_MODULE, SECOND_MODULE]), FIRST_MODULE)
})

test('auto, or no choice macro, picks the first module that detects the printer', () => {
  assert.equal(chosenPrinterModule(choicePrinter({}), [FIRST_MODULE, SECOND_MODULE]), SECOND_MODULE)
  assert.equal(chosenPrinterModule({}, [FIRST_MODULE, SECOND_MODULE]), SECOND_MODULE)
})

test('no module detecting the printer means no printer module', () => {
  assert.equal(chosenPrinterModule({}, [FIRST_MODULE]), null)
})

test('auto integrations are the ones that detect themselves', () => {
  assert.deepEqual(chosenIntegrations({ printer: choicePrinter({}) }, EVERY_INTEGRATION), [FOUND_INTEGRATION])
  assert.deepEqual(chosenIntegrations({ printer: {} }, EVERY_INTEGRATION), [FOUND_INTEGRATION])
})

test('none turns every integration off', () => {
  assert.deepEqual(chosenIntegrations({ printer: choicePrinter({ integrations: 'none' }) }, EVERY_INTEGRATION), [])
})

test('a comma list keeps the named integrations, detected or not', () => {
  const printer = choicePrinter({ integrations: ' missing , unknown' })
  assert.deepEqual(chosenIntegrations({ printer }, EVERY_INTEGRATION), [MISSING_INTEGRATION])
})

test('the slicer filament list becomes sorted, distinct zero-based tool numbers', () => {
  assert.deepEqual(fileToolsFromHeader('; generated\n; filament: 3, 1,3\r\nG28'), [0, 2])
  assert.deepEqual(fileToolsFromHeader('; filament: 0,2'), [1])
})

test('a header with no filament list names no tools', () => {
  assert.equal(fileToolsFromHeader('; filament_type = PLA\nG28'), null)
})

test('a file is in play only while printing or paused', () => {
  assert.equal(fileInPlay(PRINTING_PRINTER), 'part.gcode')
  assert.equal(fileInPlay({ print_stats: { state: 'paused', filename: 'part.gcode' } }), 'part.gcode')
  assert.equal(fileInPlay({ print_stats: { state: 'printing', filename: '' } }), null)
  assert.equal(fileInPlay({ print_stats: { state: 'complete', filename: 'part.gcode' } }), null)
})

test('the print file header is read from Moonraker, path encoded, first 4 KiB only', async () => {
  const requests = []
  const api = { moonrakerFetch: (path, options) => { requests.push({ path, options }); return Promise.resolve({ ok: true, text: () => Promise.resolve('; filament: 2') }) } }
  const signal = new AbortController().signal
  assert.deepEqual(await readFileTools(api, 'my parts/cube #1.gcode', signal), [1])
  assert.deepEqual(requests, [{ path: 'server/files/gcodes/my%20parts/cube%20%231.gcode', options: { headers: { Range: 'bytes=0-4095' }, signal } }])
})

test('a refused read of the print file fails with its name and status', async () => {
  const api = { moonrakerFetch: () => Promise.resolve({ ok: false, status: 404 }) }
  await assert.rejects(readFileTools(api, 'gone.gcode', null), { message: 'Cannot read gone.gcode: 404' })
})

test('the next layers are read from the print cursor, 256 KiB only', async () => {
  const requests = []
  const api = { moonrakerFetch: (path, options) => { requests.push({ path, options }); return Promise.resolve({ ok: true, text: () => Promise.resolve('T5\n') }) } }
  const signal = new AbortController().signal
  assert.deepEqual(await readPrintWindow(api, 'cube.gcode', 1000, signal), { windowTools: ['T5'], printsBeforeToolChange: false })
  assert.deepEqual(requests, [{ path: 'server/files/gcodes/cube.gcode', options: { headers: { Range: 'bytes=1000-263143' }, signal } }])
})

test('a line the window end cuts is left out, so a cut T12 is not read as T1', async () => {
  const api = { moonrakerFetch: () => Promise.resolve({ ok: true, text: () => Promise.resolve('G1 X1 E1\nT0\nT1') }) }
  assert.deepEqual(await readPrintWindow(api, 'cube.gcode', 0, null), { windowTools: ['T0'], printsBeforeToolChange: true })
})

test('the tool prints at the cursor when the window extrudes before its first tool change', () => {
  assert.equal(printsBeforeToolChange('G1  X129.685  E0.1140 F1782\nT4\n'), true)
  assert.equal(printsBeforeToolChange('G1 X126.685 Y166.646 E.87798\n'), true)
  assert.equal(printsBeforeToolChange('G1 E9.12 F2100\nG1 X1 Y2 E-.1\nG0 X1 Y1\nT4\nG1 X1 E5\n'), false)
  assert.equal(printsBeforeToolChange('G1 X1 E0\nG1 X1 ; E5\n'), false)
  assert.equal(printsBeforeToolChange('G2 X10 Y5 I2 J0 E.5\nT4\n'), true)
})

test('the next two layers name their print tools once each, in order', () => {
  const nextLayers = 'G1 X1\nT1\n;LAYER_CHANGE\nT0\nT1\n;LAYER_CHANGE\nT5\n;LAYER_CHANGE\nT4\n'
  assert.deepEqual(windowTools(nextLayers), ['T1', 'T0', 'T5'])
})

test('the next layers read Cura layer marks, and T12 is not T1', () => {
  assert.deepEqual(windowTools(';LAYER:3\nT12\n;LAYER:4\nT1\n;LAYER:5\nT2\n'), ['T12', 'T1'])
  assert.deepEqual(windowTools('G1 X1 ; T3 in a comment\nM104 T2 S200\n'), [])
})

test('the sliced colours come from the slicer settings at the end of the file, lower case', async () => {
  const requests = []
  const settings = '; CONFIG_BLOCK_START\n; filament_colour = #76D9F4;#A30000\n; filament_colour_type = 0;0\n'
  const api = { moonrakerFetch: (path, options) => { requests.push({ path, options }); return Promise.resolve({ ok: true, text: () => Promise.resolve(settings) }) } }
  assert.deepEqual(await readSlicedColours(api, 'my parts/cube.gcode', null), ['#76d9f4', '#a30000'])
  assert.deepEqual(requests, [{ path: 'server/files/gcodes/my%20parts/cube.gcode', options: { headers: { Range: 'bytes=-131072' }, signal: null } }])
})

test('settings with no colour line give none, a print tool with no colour gets none, a refused read fails with its name', async () => {
  assert.deepEqual(slicedColoursOf('; extruder_colour = #FF0000\n'), [])
  assert.deepEqual(slicedColoursOf('; filament_colour = #FF0000;;#00FF00\r\n'), ['#ff0000', '', '#00ff00'])
  assert.deepEqual(slicedColoursOf('; filament_colour = #FF0000FF;#00FF0080\n'), ['#ff0000', '#00ff00'])
  const api = { moonrakerFetch: () => Promise.resolve({ ok: false, status: 404 }) }
  await assert.rejects(readSlicedColours(api, 'gone.gcode', null), { message: 'Cannot read gone.gcode: 404' })
})

function bytesOf (fileText) {
  return new TextEncoder().encode(fileText)
}

test('the last tool change is read back from the print cursor, the line at the cursor included', async () => {
  const requests = []
  const fileStart = 'G1 X1\nT1\nG1 X2 E1\nT4\nG1 X3 E1\n'
  const api = { moonrakerFetch: (path, options) => { requests.push(options.headers.Range); return Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(bytesOf(fileStart).buffer) }) } }
  assert.equal(await readLastToolChange(api, 'cube.gcode', fileStart.indexOf('T4'), null), 'T4')
  assert.equal(await readLastToolChange(api, 'cube.gcode', fileStart.indexOf('G1 X2'), null), 'T1')
  assert.deepEqual(requests, ['bytes=0-1041', 'bytes=0-1032'])
})

test('a look-back read far in the file starts 64 KiB back and ends just past the cursor line', async () => {
  const requests = []
  const api = { moonrakerFetch: (path, options) => { requests.push(options.headers.Range); return Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(bytesOf('T1 S200\nT2\n').buffer) }) } }
  assert.equal(await readLastToolChange(api, 'cube.gcode', 100000, null), 'T2')
  assert.deepEqual(requests, ['bytes=34464-101023'])
})

test('the passed text leaves out the line a mid file read cuts, the lines after the cursor, and a cut cursor line', () => {
  const lookback = bytesOf('T1 S200\nG1 X1\nT3\nT5\n')
  assert.equal(passedText(lookback, lookback.indexOf(84, 8), true), 'G1 X1\nT3\n')
  assert.equal(passedText(lookback, 0, false), 'T1 S200\n')
  assert.equal(passedText(bytesOf('G1 X1\nT3'), 6, false), 'G1 X1\n')
  assert.equal(passedText(bytesOf('é ; T5'), 8, true), '')
})

test('the last tool change in the passed text names its print tool, and T12 is not T1', () => {
  assert.equal(lastToolChange('T1\nM104 T3 S200\nT12\nG1 X1\n'), 'T12')
  assert.equal(lastToolChange('G1 X1 ; T3\n'), null)
})

test('a command is registered when Klipper lists it', () => {
  assert.equal(isRegistered({ gcode: { commands: { T0: {} } } }, 'T0'), true)
  assert.equal(isRegistered({}, 'T0'), false)
})

test('a parked tool offers Attach, an attached one Detach', () => {
  assert.deepEqual(attachCommand(IDLE_PRINTER, SCRIPTED_MODULE, toolWith({})), { label: 'Attach', script: 'ATTACH', offReason: null })
  assert.deepEqual(attachCommand(IDLE_PRINTER, SCRIPTED_MODULE, toolWith({ attached: true })), { label: 'Detach', script: 'DETACH', offReason: null })
})

test('a module with no script for it offers no command', () => {
  assert.equal(attachCommand(IDLE_PRINTER, SILENT_MODULE, toolWith({})), null)
  assert.deepEqual(filamentCommands(IDLE_PRINTER, SILENT_MODULE, toolWith({})), [])
})

test('Load and Unload each show when the module has a script for them', () => {
  assert.deepEqual(filamentCommands(IDLE_PRINTER, SCRIPTED_MODULE, toolWith({})), [
    { label: 'Load', script: 'LOAD', offReason: null },
    { label: 'Unload', script: 'UNLOAD', offReason: null }
  ])
  const unloadOnly = { ...SCRIPTED_MODULE, load: () => null }
  assert.deepEqual(filamentCommands(IDLE_PRINTER, unloadOnly, toolWith({})).map(command => command.label), ['Unload'])
})

test('commands are off while printing, and Load is off with no filament', () => {
  assert.equal(attachCommand(PRINTING_PRINTER, SCRIPTED_MODULE, toolWith({})).offReason, NOT_WHILE_PRINTING)
  assert.deepEqual(filamentCommands(PRINTING_PRINTER, SCRIPTED_MODULE, toolWith({})).map(command => command.offReason), [NOT_WHILE_PRINTING, NOT_WHILE_PRINTING])
  assert.deepEqual(filamentCommands(IDLE_PRINTER, SCRIPTED_MODULE, toolWith({ filament: 'empty' })).map(command => command.offReason), [NO_FILAMENT_IN_TOOL, null])
})

test('while paused, Attach and Detach are off and Load and Unload work', () => {
  assert.equal(attachCommand(PAUSED_PRINTER, SCRIPTED_MODULE, toolWith({})).offReason, NOT_WHILE_PRINTING)
  assert.equal(attachCommand(PAUSED_PRINTER, SCRIPTED_MODULE, toolWith({ attached: true })).offReason, NOT_WHILE_PRINTING)
  assert.deepEqual(filamentCommands(PAUSED_PRINTER, SCRIPTED_MODULE, toolWith({})).map(command => command.offReason), [null, null])
  assert.equal(cardAttaches(PAUSED_PRINTER, SCRIPTED_MODULE, toolWith({})), false)
})

test('a card click attaches only a parked tool that can attach now', () => {
  assert.equal(cardAttaches(IDLE_PRINTER, SCRIPTED_MODULE, toolWith({})), true)
  assert.equal(cardAttaches(IDLE_PRINTER, SCRIPTED_MODULE, toolWith({ attached: true })), false)
  assert.equal(cardAttaches(PRINTING_PRINTER, SCRIPTED_MODULE, toolWith({})), false)
  assert.equal(cardAttaches(IDLE_PRINTER, SILENT_MODULE, toolWith({})), false)
})

const SPOOL_SEVEN = { spoolId: () => 7, canPickSpool: () => true, toolActions: () => ['tag action'], headerActions: () => ['header action'] }
const NO_SPOOL = { spoolId: () => null, canPickSpool: () => false, toolActions: () => [], headerActions: () => [] }

test('the spool of a tool is the first one an integration knows', () => {
  assert.equal(spoolIdOf([NO_SPOOL, SPOOL_SEVEN], {}, toolWith({})), 7)
  assert.equal(spoolIdOf([NO_SPOOL], {}, toolWith({})), null)
})

test('picking a spool needs an integration that can, and filament in the tool', () => {
  const api = { printer: {} }
  assert.equal(spoolPickOffReason(api, [NO_SPOOL], toolWith({})), 'No spool manager')
  assert.equal(spoolPickOffReason(api, [SPOOL_SEVEN], toolWith({ filament: 'empty' })), NO_FILAMENT_IN_TOOL)
  assert.equal(spoolPickOffReason(api, [SPOOL_SEVEN], toolWith({})), null)
})

test('tool and header actions gather every integration', () => {
  assert.deepEqual(toolActionsOf([SPOOL_SEVEN, NO_SPOOL, SPOOL_SEVEN], {}), ['tag action', 'tag action'])
  assert.deepEqual(headerActionsOf([SPOOL_SEVEN, NO_SPOOL], {}), ['header action'])
})

test('Load and Unload on several tools are on unless the printer module turns them off', () => {
  assert.equal(picksSeveral(SCRIPTED_MODULE), true)
  assert.equal(picksSeveral({ ...SCRIPTED_MODULE, autoFilament: false }), false)
})

test('a pick click adds the tool, a second click on it takes it out, and the other command starts over', () => {
  const loadPick = pickAfterClick(pickAfterClick(NO_PICK, 'Load', 'T0'), 'Load', 'T1')
  assert.deepEqual(loadPick, { label: 'Load', toolNames: ['T0', 'T1'], asking: false })
  assert.deepEqual(pickAfterClick(loadPick, 'Load', 'T0').toolNames, ['T1'])
  assert.deepEqual(pickAfterClick(loadPick, 'Unload', 'T1'), { label: 'Unload', toolNames: ['T1'], asking: false })
})

test('the picked commands run in tool order, leaving out a tool whose button is off now', () => {
  const tools = [toolWith({ name: 'T0', label: 'E0' }), toolWith({ name: 'T1', label: 'E1', filament: 'empty' }), toolWith({ name: 'T2', label: 'E2' })]
  const pick = { label: 'Load', toolNames: ['T2', 'T1', 'T0'], asking: true }
  assert.deepEqual(pickedCommands(IDLE_PRINTER, SCRIPTED_MODULE, tools, pick), [{ toolName: 'T0', toolLabel: 'E0', script: 'LOAD' }, { toolName: 'T2', toolLabel: 'E2', script: 'LOAD' }])
  assert.deepEqual(pickedCommands(PRINTING_PRINTER, SCRIPTED_MODULE, tools, pick), [])
})
