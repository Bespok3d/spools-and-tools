// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// The Spoolman integration: the spool on each tool macro and the spool tag commands.

import { test } from 'node:test'
import assert from 'node:assert/strict'

import { spoolman } from '../../src/integrations/spoolman/index.mjs'

const FIRST_TOOL = { index: 0, name: 'T0' }
const SPOOLMAN_ON = { spoolman: { installed: true } }
const SPOOLMAN_OFF = { spoolman: { installed: false } }

function registered (...commands) {
  return { gcode: { commands: Object.fromEntries(commands.map(command => [command, {}])) } }
}

test('Spoolman is found when the UI has it installed', () => {
  assert.equal(spoolman.detect(SPOOLMAN_ON), true)
  assert.equal(spoolman.detect(SPOOLMAN_OFF), false)
})

test('the spool of a tool is the spool id on its tool macro', () => {
  assert.equal(spoolman.spoolId({ 'gcode_macro T0': { spool_id: 12 } }, FIRST_TOOL), 12)
  assert.equal(spoolman.spoolId({ 'gcode_macro T0': {} }, FIRST_TOOL), null)
  assert.equal(spoolman.spoolId({ 'gcode_macro T0': { spool_id: '' } }, FIRST_TOOL), null)
  assert.equal(spoolman.spoolId({}, FIRST_TOOL), null)
})

test('a spool can be picked with Spoolman installed and a tool macro with a spool_id to hold it', () => {
  const printer = { 'gcode_macro T0': { spool_id: null } }
  assert.equal(spoolman.canPickSpool(SPOOLMAN_ON, printer, FIRST_TOOL), true)
  assert.equal(spoolman.canPickSpool(SPOOLMAN_OFF, printer, FIRST_TOOL), false)
  assert.equal(spoolman.canPickSpool(SPOOLMAN_ON, { 'gcode_macro T0': {} }, FIRST_TOOL), false)
  assert.equal(spoolman.canPickSpool(SPOOLMAN_ON, {}, FIRST_TOOL), false)
})

test('only the tag commands the printer has are offered', () => {
  const printer = registered('SH_ADD_SPOOL_FROM_TAG', 'SH_BIND_CARD_UID', 'SH_CLEAR_ALL_SPOOLS')
  assert.deepEqual(spoolman.toolActions(printer).map(action => action.label), ['Add spool', 'Link spool'])
  assert.deepEqual(spoolman.headerActions(printer).map(action => action.label), ['Clear all spools'])
  assert.deepEqual(spoolman.toolActions({}), [])
})

test('Add spool makes a spool and is off when the tool already has one', () => {
  const [addSpool] = spoolman.toolActions(registered('SH_ADD_SPOOL_FROM_TAG'))
  assert.equal(addSpool.addsSpool, true)
  assert.equal(addSpool.offWhenSpoolIsKnown, 'already on a Spoolman spool')
})

test('only Clear all spools asks first', () => {
  const printer = registered('SH_DETECT_SPOOLS', 'SH_CLEAR_ACTIVE_SPOOL', 'SH_CLEAR_ALL_SPOOLS')
  assert.deepEqual(spoolman.headerActions(printer).map(action => action.askFirst), [null, null, 'Clear the spool on every tool?'])
})
