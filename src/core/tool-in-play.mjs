// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Which of the print tools mapped onto a tool is the one it prints now, found by elimination. A
// lane's play keeps the print tool in play and the ones already done. On a load, the next layers
// tell a reseat from a swap: the print tool in play still printing there means the same filament
// came back; else it is done, and the next one is the only print tool the clues leave. A spool
// other than the one taken out is a swap, wherever the next layers print.
//
// The clues: the print tools the next two layers change to, whether the tool prints at the cursor
// before any change, the last tool change before the cursor, the colours the slicer gave each print
// tool, the colours of the spool in the tool, and whether it is another spool than the one taken out.

import { spoolDistance } from './colour-match.mjs'

const NO_PLAY = Object.freeze({ inPlay: null, done: [] })

export function startingPlay (printTools, clues) {
  return { inPlay: onlyCandidate(printTools, clues, []), done: [] }
}

export function playAfterLoad (play, printTools, clues) {
  const lanePlay = play ?? NO_PLAY
  if (isReseat(lanePlay.inPlay, printTools, clues)) return lanePlay
  const done = lanePlay.inPlay ? [...lanePlay.done, lanePlay.inPlay] : lanePlay.done
  const candidates = printTools.filter(printTool => printTool !== lanePlay.inPlay)
  return { inPlay: onlyCandidate(candidates, clues, done), done }
}

// When the clues leave a tool's play open, the tool change that attached the tool names its print
// tool. A known play stays: the elimination already settled it.
export function playAtToolChange (play, printTools, lastToolChange) {
  if (play?.inPlay || !printTools.includes(lastToolChange)) return play
  return { inPlay: lastToolChange, done: play?.done ?? [] }
}

// The spool's colour, when it is exactly another print tool's and not the one in play, says the
// filament changed even where the next layers still print the one in play. A colour only near
// another's does not outweigh the next layers: a stand in spool of another colour is a reseat,
// unless its tag or Spoolman link says it is not the spool taken out.
function isReseat (inPlay, printTools, clues) {
  if (!inPlay || clues.spoolChanged || changedToAnother(inPlay, printTools, clues)) return false
  const stillPrints = clues.windowTools.includes(inPlay) || clues.printsAtCursor
  return stillPrints && !colourNamesAnother(inPlay, printTools, clues)
}

// The attached tool prints what its last tool change named: a change to another of its print tools
// means the one in play is done, though the next layers come back to it.
function changedToAnother (inPlay, printTools, clues) {
  return clues.lastToolChange !== inPlay && printTools.includes(clues.lastToolChange)
}

function colourNamesAnother (inPlay, printTools, clues) {
  if (hasExactColour(inPlay, clues)) return false
  return printTools.some(printTool => printTool !== inPlay && hasExactColour(printTool, clues))
}

// A spool colour may carry transparency after its six digits; the slicer's never does.
function hasExactColour (printTool, clues) {
  const slicedColour = slicedColourOf(clues.slicedColours, printTool)
  return Boolean(slicedColour) && clues.spoolColours.some(spoolColour => spoolColour.slice(0, 7) === slicedColour)
}

// The next layers name the print tool outright, so a done one coming back is found too; then the
// spool's colour picks among the ones not yet done; then the one not yet done. Two left with no
// clue: none is in play, rather than a guess.
function onlyCandidate (candidates, clues, done) {
  const notDone = candidates.filter(printTool => !done.includes(printTool))
  return onlyOne(candidates.filter(printTool => clues.windowTools.includes(printTool))) ??
    onlyOne(closestPrintTools(notDone, clues)) ??
    onlyOne(notDone)
}

function onlyOne (printTools) {
  return printTools.length === 1 ? printTools[0] : null
}

// The print tools whose sliced colour is the nearest to the spool's. The colour picks none when the
// spool has no colour or one of the print tools has none.
function closestPrintTools (printTools, clues) {
  const slicedColours = printTools.map(printTool => slicedColourOf(clues.slicedColours, printTool))
  if (clues.spoolColours.length === 0 || slicedColours.some(slicedColour => !slicedColour)) return []
  const distances = slicedColours.map(slicedColour => spoolDistance(clues.spoolColours, slicedColour))
  const nearest = Math.min(...distances)
  return printTools.filter((printTool, position) => distances[position] === nearest)
}

// The slicer lists its colours in print tool order, as #rrggbb.
export function slicedColourOf (slicedColours, printTool) {
  return slicedColours?.[Number(printTool.slice(1))] ?? null
}

// A tool with no filament prints nothing, whatever its play says.
export function printsNow (play, tool, printTool) {
  return play?.inPlay === printTool && tool.filament !== 'empty'
}
