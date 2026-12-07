// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// What the panel keeps about the print in play: the print tools its file uses, the colour the
// slicer gave each, and which print tool each tool prints now. A new file in play drops the reads
// still coming for the one before, so a slow read never shows a print that is over.

import { readFileTools, readLastToolChange, readPrintWindow, readSlicedColours } from '../core/print-file.mjs'
import { playAfterLoad, playAtToolChange, startingPlay } from '../core/tool-in-play.mjs'
import { currentSetup } from '../setup.mjs'
import { spoolMatchColours } from './colours.mjs'
import { keepSpoolsLeft, spoolVerdictOf } from './spool-left.mjs'
import { toolSpool } from './spools.mjs'
import { errorText, tileApi, tileSpoolmanLink } from './widgets.mjs'

const EMPTY_WINDOW = Object.freeze({ windowTools: [], printsBeforeToolChange: false })

export function setupInPlay (panel) {
  return currentSetup(tileApi(panel), panel.fileTools, tileSpoolmanLink(panel))
}

export function loadPrintFile (panel, filename) {
  panel.printFileReads?.abort()
  panel.printFileReads = null
  panel.fileTools = null
  panel.slicedColours = null
  panel.play = {}
  if (!filename) return
  const printFileReads = new AbortController()
  panel.printFileReads = printFileReads
  Promise.all([readFileTools(tileApi(panel), filename, printFileReads.signal), slicedColoursOrNone(panel, filename, printFileReads)])
    .then(([fileTools, slicedColours]) => keepPrintFile(panel, printFileReads, fileTools, slicedColours))
    .then(() => startPlay(panel, filename, printFileReads))
    .catch(error => reportReadError(panel, printFileReads, error))
}

// The colours only check the pick, so the chips still show when they cannot be read.
function slicedColoursOrNone (panel, filename, printFileReads) {
  return readSlicedColours(tileApi(panel), filename, printFileReads.signal)
    .catch(error => { reportReadError(panel, printFileReads, error); return [] })
}

function keepPrintFile (panel, printFileReads, fileTools, slicedColours) {
  if (printFileReads.signal.aborted) return
  panel.fileTools = fileTools
  panel.slicedColours = slicedColours
}

// A load seen while the start was read already holds the newer play. The attached tool's tool
// change still names its print tool when the next layers cannot be read.
function startPlay (panel, filename, printFileReads) {
  if (printFileReads.signal.aborted) return null
  return readNextLayers(panel, filename, printFileReads)
    .then(printWindow => keepPlay(panel, printFileReads, tool => panel.play[tool.name] ?? startingPlay(tool.printTools, playClues(panel, tool, printWindow))))
    .catch(error => reportReadError(panel, printFileReads, error))
    .then(() => playOnAttach(panel))
}

// A tool the clues left open shows no print tool in play until it is attached: the tool change
// that attached it names it.
export function playOnAttach (panel) {
  const openTools = setupInPlay(panel).tools.filter(tool => tool.attached && !panel.play[tool.name]?.inPlay)
  if (openTools.length === 0 || !panel.fileTools || !panel.printFileReads) return
  const printFileReads = panel.printFileReads
  const api = tileApi(panel)
  readLastToolChange(api, api.printer.print_stats.filename, api.printer.virtual_sdcard?.file_position ?? 0, printFileReads.signal)
    .then(lastToolChange => keepPlay(panel, printFileReads, tool => attachedPlay(panel, tool, openTools, lastToolChange)))
    .catch(error => reportReadError(panel, printFileReads, error))
}

function attachedPlay (panel, tool, openTools, lastToolChange) {
  if (!openTools.some(openTool => openTool.name === tool.name)) return panel.play[tool.name]
  return playAtToolChange(panel.play[tool.name], tool.printTools, lastToolChange)
}

export function attachedToolNames (panel) {
  return setupInPlay(panel).tools.filter(tool => tool.attached).map(tool => tool.name).join(',')
}

// The filament leaving a tool says nothing yet: the play keeps the print tool it printed. The
// filament coming back is a load, a reseat or a new spool: the spool's marks and the next layers
// tell which.
export function playOnFilamentChange (panel, filamentNow, filamentBefore) {
  keepSpoolsLeft(panel, Object.keys(filamentNow).filter(toolName => isEmptied(filamentBefore?.[toolName], filamentNow[toolName])))
  const loadedTools = Object.keys(filamentNow).filter(toolName => filamentBefore?.[toolName] === 'empty' && filamentNow[toolName] !== 'empty')
  if (loadedTools.length === 0 || !panel.fileTools || !panel.printFileReads) return
  const printFileReads = panel.printFileReads
  readLoadClues(panel, loadedTools, printFileReads)
    .then(printWindow => settleLoads(panel, printFileReads, loadedTools, printWindow))
    .catch(error => reportReadError(panel, printFileReads, error))
}

function isEmptied (filamentBefore, filamentNow) {
  return Boolean(filamentBefore) && filamentBefore !== 'empty' && filamentNow === 'empty'
}

function settleLoads (panel, printFileReads, loadedTools, printWindow) {
  if (printFileReads.signal.aborted) return
  const playsBefore = panel.play
  keepPlay(panel, printFileReads, tool => loadedPlay(panel, tool, loadedTools, printWindow))
  awaitSpoolMarks(panel, setupInPlay(panel).tools.filter(tool => loadedTools.includes(tool.name)), playsBefore, printWindow)
}

// A tag is read a moment after its filament is in, so a load kept as a reseat with no mark to
// compare yet waits for one, holding the swap it is if the spool turns out to be another.
function awaitSpoolMarks (panel, loadedTools, playsBefore, printWindow) {
  const awaitingTools = loadedTools.filter(tool => isReseatWithNoMarks(panel, tool, playsBefore[tool.name]))
  if (awaitingTools.length === 0) return
  const awaitingLoads = awaitingTools.map(tool => [tool.name, { kept: panel.play[tool.name], swap: swapOnAnotherSpool(panel, tool, playsBefore[tool.name], printWindow) }])
  panel.loadsAwaitingSpool = { ...panel.loadsAwaitingSpool, ...Object.fromEntries(awaitingLoads) }
}

function isReseatWithNoMarks (panel, tool, playBefore) {
  return Boolean(playBefore?.inPlay) && panel.play[tool.name] === playBefore && spoolVerdictOf(panel, tool.name) === 'unknown'
}

function swapOnAnotherSpool (panel, tool, playBefore, printWindow) {
  return decidedLoad(playBefore, tool, { ...playClues(panel, tool, printWindow), spoolChanged: true }, printWindow)
}

function readLoadClues (panel, loadedTools, printFileReads) {
  const filename = tileApi(panel).printer.print_stats.filename
  return Promise.all([readNextLayers(panel, filename, printFileReads), readCursorToolChange(panel, loadedTools, filename, printFileReads)])
    .then(([printWindow, lastToolChange]) => ({ ...printWindow, lastToolChange }))
}

// The tool change before the cursor names what the attached tool prints, and no other tool's. It
// only sharpens the next layers' answer, so a failed read still lets them answer.
function readCursorToolChange (panel, loadedTools, filename, printFileReads) {
  const api = tileApi(panel)
  const attachedLoad = setupInPlay(panel).tools.some(tool => tool.attached && loadedTools.includes(tool.name))
  if (!attachedLoad || isPastFileEnd(api.printer.virtual_sdcard)) return Promise.resolve(null)
  return readLastToolChange(api, filename, api.printer.virtual_sdcard?.file_position ?? 0, printFileReads.signal)
    .catch(error => { reportReadError(panel, printFileReads, error); return null })
}

// A load the clues leave open on the attached tool falls back on its tool change, as an attach does.
function loadedPlay (panel, tool, loadedTools, printWindow) {
  if (!loadedTools.includes(tool.name)) return panel.play[tool.name]
  return decidedLoad(panel.play[tool.name], tool, playClues(panel, tool, printWindow), printWindow)
}

function decidedLoad (play, tool, clues, printWindow) {
  return playAtToolChange(playAfterLoad(play, tool.printTools, clues), tool.printTools, tool.attached ? printWindow.lastToolChange : null)
}

export function toolFilaments (panel) {
  return Object.fromEntries(setupInPlay(panel).tools.map(tool => [tool.name, tool.filament]))
}

// Past the file's end there is nothing left to print, and nothing to read.
function readNextLayers (panel, filename, printFileReads) {
  const virtualSdcard = tileApi(panel).printer.virtual_sdcard
  if (isPastFileEnd(virtualSdcard)) return Promise.resolve(EMPTY_WINDOW)
  return readPrintWindow(tileApi(panel), filename, virtualSdcard?.file_position ?? 0, printFileReads.signal)
}

function isPastFileEnd (virtualSdcard) {
  return (virtualSdcard?.file_position ?? 0) >= virtualSdcard?.file_size
}

function keepPlay (panel, printFileReads, toolPlay) {
  if (printFileReads.signal.aborted) return
  panel.play = Object.fromEntries(setupInPlay(panel).tools.map(tool => [tool.name, toolPlay(tool)]))
}

function playClues (panel, tool, printWindow) {
  const spool = toolSpool(panel, setupInPlay(panel).integrations, tool)
  return {
    windowTools: printWindow.windowTools,
    printsAtCursor: tool.attached && printWindow.printsBeforeToolChange,
    lastToolChange: tool.attached ? printWindow.lastToolChange ?? null : null,
    slicedColours: panel.slicedColours ?? [],
    spoolColours: spoolMatchColours(tool, spool),
    spoolChanged: spoolVerdictOf(panel, tool.name) === 'another'
  }
}

function reportReadError (panel, printFileReads, error) {
  if (printFileReads.signal.aborted) return
  tileApi(panel).notify(errorText(error))
}
