// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// How near a spool's colour is to a sliced colour, and when the spool is in a print tool's colour.

import { test } from 'node:test'
import assert from 'node:assert/strict'

import { colourDistance, spoolIsSlicedColour } from '../../src/core/colour-match.mjs'

// The slicer's colours for T0 to T5: T0 light blue, T1 red, T2 gold, T3 white, T4 green, T5 navy.
const SLICED_COLOURS = ['#76d9f4', '#a30000', '#a57c00', '#e9e9e7', '#41d400', '#1f1b9a']
const WHITE_SPOOL = ['#e9e9e7']
const GOLD_SPOOL = ['#a57c00', '#d3af37']
const RED_SPOOL = ['#a30000']
const LIGHT_BLUE_SPOOL = ['#76d9f4', '#169bea']
const LOADED_SPOOLS = [WHITE_SPOOL, GOLD_SPOOL, RED_SPOOL, LIGHT_BLUE_SPOOL]

test('a colour is no distance from itself, transparency aside, and black is one from white', () => {
  assert.equal(colourDistance('#76d9f4', '#76d9f4'), 0)
  assert.equal(colourDistance('#76d9f4ff', '#76d9f4'), 0)
  assert.ok(Math.abs(colourDistance('#000000', '#ffffff') - 1) < 1e-6)
})

test('a spool whose tag has the sliced colour is in it, though Spoolman names another', () => {
  assert.equal(spoolIsSlicedColour(LIGHT_BLUE_SPOOL, '#76d9f4', SLICED_COLOURS, LOADED_SPOOLS), true)
})

test('a spool nearest a sliced colour with no digits in common is in it', () => {
  assert.equal(spoolIsSlicedColour(['#d3af37'], '#a57c00', SLICED_COLOURS, [WHITE_SPOOL, ['#d3af37'], RED_SPOOL, LIGHT_BLUE_SPOOL]), true)
})

test('a red spool printing a blue print tool is not in its colour', () => {
  assert.equal(spoolIsSlicedColour(RED_SPOOL, '#76d9f4', SLICED_COLOURS, LOADED_SPOOLS), false)
})

test('in a file of one colour, the spool nearest that colour among the loaded ones is in it', () => {
  assert.equal(spoolIsSlicedColour(RED_SPOOL, '#76d9f4', ['#76d9f4'], LOADED_SPOOLS), false)
  assert.equal(spoolIsSlicedColour(LIGHT_BLUE_SPOOL, '#76d9f4', ['#76d9f4'], LOADED_SPOOLS), true)
})

test('a spool with no colour, or a print tool with none, says nothing', () => {
  assert.equal(spoolIsSlicedColour([], '#76d9f4', SLICED_COLOURS, LOADED_SPOOLS), false)
  assert.equal(spoolIsSlicedColour(RED_SPOOL, null, SLICED_COLOURS, LOADED_SPOOLS), false)
})
