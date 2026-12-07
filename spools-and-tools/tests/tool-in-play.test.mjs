// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Which print tool a tool prints now, found by elimination: the next layers, the spool's colour,
// and the print tools already done.

import { test } from 'node:test'
import assert from 'node:assert/strict'

import { playAfterLoad, playAtToolChange, printsNow, slicedColourOf, startingPlay } from '../../src/core/tool-in-play.mjs'

// The slicer's colours for T0 to T5: T0 blue, T5 navy, T1 red, T4 green.
const SLICED_COLOURS = ['#76d9f4', '#a30000', '#a57c00', '#e9e9e7', '#41d400', '#1f1b9a']
const EXTRUDER_ZERO_TOOLS = ['T0', 'T5']
const THREE_PRINT_TOOLS = ['T0', 'T3', 'T5']

function cluesOf (windowTools, spoolColours = [], printsAtCursor = false) {
  return { windowTools, printsAtCursor, slicedColours: SLICED_COLOURS, spoolColours }
}

test('at print start, the print tool the next layers use is in play', () => {
  assert.deepEqual(startingPlay(EXTRUDER_ZERO_TOOLS, cluesOf(['T1', 'T0'])), { inPlay: 'T0', done: [] })
})

test('at print start with no clue, two print tools leave none in play', () => {
  assert.deepEqual(startingPlay(EXTRUDER_ZERO_TOOLS, cluesOf(['T1'])), { inPlay: null, done: [] })
})

test('at print start, the spool colour picks between two print tools', () => {
  assert.deepEqual(startingPlay(EXTRUDER_ZERO_TOOLS, cluesOf([], ['#1f1b9aff'])), { inPlay: 'T5', done: [] })
})

test('at print start, the spool colour nearest a sliced colour picks, from the tag or Spoolman', () => {
  assert.deepEqual(startingPlay(['T2', 'T4'], cluesOf([], ['#a57c00', '#d3af37'])), { inPlay: 'T2', done: [] })
  assert.deepEqual(startingPlay(['T2', 'T4'], cluesOf([], ['#d3af37'])), { inPlay: 'T2', done: [] })
})

test('two print tools as near the spool colour leave none in play', () => {
  const sameColourClues = { windowTools: [], printsAtCursor: false, slicedColours: ['#a30000', '#a30000'], spoolColours: ['#a30000'] }
  assert.deepEqual(startingPlay(['T0', 'T1'], sameColourClues), { inPlay: null, done: [] })
})

test('a print tool with no sliced colour leaves the colour out of the pick', () => {
  const shortFileClues = { windowTools: [], printsAtCursor: false, slicedColours: ['#76d9f4'], spoolColours: ['#76d9f4'] }
  assert.deepEqual(startingPlay(['T0', 'T1'], shortFileClues), { inPlay: null, done: [] })
})

test('a tool with one print tool has it in play', () => {
  assert.deepEqual(startingPlay(['T1'], cluesOf([])), { inPlay: 'T1', done: [] })
})

test('a reload with the print tool in play still in the next layers is a reseat', () => {
  const play = { inPlay: 'T0', done: [] }
  assert.equal(playAfterLoad(play, EXTRUDER_ZERO_TOOLS, cluesOf(['T0', 'T1'])), play)
})

test('a load with the print tool in play gone from the next layers swaps to the one left', () => {
  assert.deepEqual(playAfterLoad({ inPlay: 'T0', done: [] }, EXTRUDER_ZERO_TOOLS, cluesOf(['T1'])), { inPlay: 'T5', done: ['T0'] })
})

test('a reload while the print tool in play prints at the cursor is a reseat', () => {
  const play = { inPlay: 'T0', done: [] }
  assert.equal(playAfterLoad(play, EXTRUDER_ZERO_TOOLS, cluesOf(['T1'], [], true)), play)
})

test('a load just past a tool change to another print tool of the tool is a swap, though the tool prints there', () => {
  const clues = { ...cluesOf(['T0', 'T4'], [], true), lastToolChange: 'T4' }
  assert.deepEqual(playAfterLoad({ inPlay: 'T2', done: [] }, ['T2', 'T4'], clues), { inPlay: 'T4', done: ['T2'] })
})

test('a load at a tool change to another print tool of the tool is a swap, though the next layers come back to the one in play', () => {
  const clues = { ...cluesOf(['T5', 'T0']), lastToolChange: 'T5' }
  assert.deepEqual(playAfterLoad({ inPlay: 'T0', done: [] }, EXTRUDER_ZERO_TOOLS, clues), { inPlay: 'T5', done: ['T0'] })
})

test('a reload just past the tool change to the print tool in play is a reseat', () => {
  const play = { inPlay: 'T0', done: [] }
  assert.equal(playAfterLoad(play, EXTRUDER_ZERO_TOOLS, { ...cluesOf(['T1'], [], true), lastToolChange: 'T0' }), play)
})

test('a spool in the colour of another print tool is a swap, even where the one in play still prints', () => {
  assert.deepEqual(playAfterLoad({ inPlay: 'T0', done: [] }, EXTRUDER_ZERO_TOOLS, cluesOf(['T0'], ['#1f1b9a'], true)), { inPlay: 'T5', done: ['T0'] })
})

test('a spool other than the one taken out is a swap, even where the one in play still prints', () => {
  const clues = { ...cluesOf(['T2'], [], true), spoolChanged: true }
  assert.deepEqual(playAfterLoad({ inPlay: 'T2', done: [] }, ['T2', 'T4'], clues), { inPlay: 'T4', done: ['T2'] })
})

test('a spool in the colour of the print tool in play keeps it', () => {
  const play = { inPlay: 'T0', done: [] }
  assert.equal(playAfterLoad(play, EXTRUDER_ZERO_TOOLS, cluesOf(['T0'], ['#76d9f4'])), play)
})

test('a spool nearest the colour of the print tool in play keeps it', () => {
  const play = { inPlay: 'T0', done: [] }
  assert.equal(playAfterLoad(play, EXTRUDER_ZERO_TOOLS, cluesOf(['T0'], ['#169bea'], true)), play)
})

test('a stand in spool only near another print tool colour is still a reseat while the next layers print the one in play', () => {
  const play = { inPlay: 'T0', done: [] }
  assert.equal(playAfterLoad(play, EXTRUDER_ZERO_TOOLS, cluesOf(['T0'], ['#000000'], true)), play)
})

test('the spool colour never brings back a print tool done; the one not yet done is in play', () => {
  assert.deepEqual(playAfterLoad({ inPlay: 'T3', done: ['T0'] }, THREE_PRINT_TOOLS, cluesOf([], ['#76d9f4'])), { inPlay: 'T5', done: ['T0', 'T3'] })
})

test('an empty sliced colour leaves the colour out of the pick', () => {
  const blankColourClues = { windowTools: [], printsAtCursor: false, slicedColours: ['#76d9f4', ''], spoolColours: ['#76d9f4'] }
  assert.deepEqual(startingPlay(['T0', 'T1'], blankColourClues), { inPlay: null, done: [] })
})

test('a print tool already done comes back when the next layers name it', () => {
  assert.deepEqual(playAfterLoad({ inPlay: 'T5', done: ['T0'] }, EXTRUDER_ZERO_TOOLS, cluesOf(['T0'])), { inPlay: 'T0', done: ['T0', 'T5'] })
})

test('with three print tools, the one done and the one leaving leave the third', () => {
  assert.deepEqual(playAfterLoad({ inPlay: 'T3', done: ['T0'] }, THREE_PRINT_TOOLS, cluesOf([])), { inPlay: 'T5', done: ['T0', 'T3'] })
})

test('with three print tools and no clue, two left leave none in play', () => {
  assert.deepEqual(playAfterLoad({ inPlay: 'T0', done: [] }, THREE_PRINT_TOOLS, cluesOf([])), { inPlay: null, done: ['T0'] })
})

test('with three print tools, the spool colour picks among the two left', () => {
  assert.deepEqual(playAfterLoad({ inPlay: 'T0', done: [] }, THREE_PRINT_TOOLS, cluesOf([], ['#1f1b9a'])), { inPlay: 'T5', done: ['T0'] })
})

test('a load with no play yet picks from the clues', () => {
  assert.deepEqual(playAfterLoad(undefined, EXTRUDER_ZERO_TOOLS, cluesOf(['T5'])), { inPlay: 'T5', done: [] })
})

test('the tool change that attaches a tool settles its open play', () => {
  assert.deepEqual(playAtToolChange({ inPlay: null, done: ['T0'] }, EXTRUDER_ZERO_TOOLS, 'T5'), { inPlay: 'T5', done: ['T0'] })
  assert.deepEqual(playAtToolChange(undefined, EXTRUDER_ZERO_TOOLS, 'T0'), { inPlay: 'T0', done: [] })
})

test('a tool change keeps a settled play, and one to another tool leaves the play open', () => {
  const settled = { inPlay: 'T0', done: [] }
  const open = { inPlay: null, done: [] }
  assert.equal(playAtToolChange(settled, EXTRUDER_ZERO_TOOLS, 'T5'), settled)
  assert.equal(playAtToolChange(open, EXTRUDER_ZERO_TOOLS, 'T1'), open)
  assert.equal(playAtToolChange(open, EXTRUDER_ZERO_TOOLS, null), open)
})

test('the sliced colour of a print tool is the slicer colour at its number', () => {
  assert.equal(slicedColourOf(SLICED_COLOURS, 'T5'), '#1f1b9a')
  assert.equal(slicedColourOf([], 'T5'), null)
  assert.equal(slicedColourOf(null, 'T0'), null)
})

test('a tool prints its print tool in play only while it has filament', () => {
  const play = { inPlay: 'T0', done: [] }
  assert.equal(printsNow(play, { filament: 'ready' }, 'T0'), true)
  assert.equal(printsNow(play, { filament: 'unknown' }, 'T0'), true)
  assert.equal(printsNow(play, { filament: 'empty' }, 'T0'), false)
  assert.equal(printsNow(play, { filament: 'ready' }, 'T5'), false)
  assert.equal(printsNow(undefined, { filament: 'ready' }, 'T0'), false)
})
