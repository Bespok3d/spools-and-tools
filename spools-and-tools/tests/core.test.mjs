// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// The printer-free core: which printer module and integrations run, which tools a print file uses,
// and which commands a tool card offers.

import { test } from 'node:test'
import assert from 'node:assert/strict'

import { chosenIntegrations, chosenPrinterModule } from '../../src/core/choice.mjs'
import { fileInPlay, fileToolsFromHeader, readFileTools } from '../../src/core/print-file.mjs'
import { NOT_WHILE_PRINTING, NO_FILAMENT_IN_TOOL, isRegistered } from '../../src/core/printing.mjs'
import { headerActionsOf, spoolIdOf, spoolPickOffReason, toolActionsOf } from '../../src/core/spool-integrations.mjs'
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
