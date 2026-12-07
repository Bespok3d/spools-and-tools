// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// What the file in play tells about its print tools: the list the slicer writes near its top, the
// colour the slicer gave each in its settings at the end, what the next layers print, and the last
// tool change the print passed.

import { printInPlay } from './printing.mjs'

// The slicer writes the list of filaments a file uses near its top; a few kilobytes reach it.
const HEADER_BYTES = 4096
const SLICER_FILAMENT_LIST = /^; filament: *([0-9][0-9, ]*)\r?$/m
// Two layers of a busy six colour print measured 146 KB; this reaches them with room to spare,
// and never reads the whole file.
const PRINT_WINDOW_BYTES = 262144
const LAYERS_IN_WINDOW = 2
const LAYER_START = /^;(LAYER_CHANGE|LAYER:)/gm
const TOOL_CHANGE = /^T(\d+)(?!\d)/gm
const FIRST_TOOL_CHANGE = /^T\d/m
const EXTRUDING_MOVE = /^G[0-3] (?=[^;\n]*[XY])[^;\n]*E\d*\.?\d*[1-9]/m
// The slicer writes its settings at the file's end; in a six colour print the colour line sat 34 KB
// from the end, inside a 46 KB block.
const SETTINGS_BYTES = 131072
const SLICED_COLOUR_LINE = /^; filament_colour = (.*?)\r?$/m
// A tool is attached by its tool change, so the change sits just before the print cursor, or at it
// while the tool change still runs.
const LOOKBACK_BYTES = 65536
// A tool change line can carry a comment; a read this long holds it whole.
const CURSOR_LINE_BYTES = 1024
const NEWLINE_BYTE = 10

export function fileInPlay (printer) {
  if (!printInPlay(printer)) return null
  return printer.print_stats.filename || null
}

export function readFileTools (api, filename, signal) {
  return readFileRange(api, filename, `0-${HEADER_BYTES - 1}`, signal)
    .then(response => response.text())
    .then(fileToolsFromHeader)
}

// Klipper's file position is the start of the next line it prints, so the window starts on a whole
// line; its end can cut a line, so the window stops at its last whole line.
export function readPrintWindow (api, filename, filePosition, signal) {
  const lastByte = filePosition + PRINT_WINDOW_BYTES - 1
  return readFileRange(api, filename, `${filePosition}-${lastByte}`, signal)
    .then(response => response.text())
    .then(windowText => printWindowOf(windowText.slice(0, windowText.lastIndexOf('\n') + 1)))
}

export function printWindowOf (windowText) {
  return { windowTools: windowTools(windowText), printsBeforeToolChange: printsBeforeToolChange(windowText) }
}

// Moonraker's own colour list for the file can differ from the slicer's, so the file is read.
export function readSlicedColours (api, filename, signal) {
  return readFileRange(api, filename, `-${SETTINGS_BYTES}`, signal)
    .then(response => response.text())
    .then(slicedColoursOf)
}

// While a line runs, Klipper's file position is that line's start, so the line at the cursor counts
// as passed. Bytes, not text, place the cursor: a multibyte letter in a comment would shift text.
export function readLastToolChange (api, filename, filePosition, signal) {
  const firstByte = Math.max(0, filePosition - LOOKBACK_BYTES)
  const lastByte = filePosition + CURSOR_LINE_BYTES - 1
  return readFileRange(api, filename, `${firstByte}-${lastByte}`, signal)
    .then(response => response.arrayBuffer())
    .then(lookbackBuffer => new Uint8Array(lookbackBuffer))
    .then(lookbackBytes => lastToolChange(passedText(lookbackBytes, filePosition - firstByte, firstByte > 0)))
}

function gcodeFilePath (filename) {
  return 'server/files/gcodes/' + filename.split('/').map(encodeURIComponent).join('/')
}

function readFileRange (api, filename, byteRange, signal) {
  return api.moonrakerFetch(gcodeFilePath(filename), { headers: { Range: `bytes=${byteRange}` }, signal })
    .then(response => readableResponse(response, filename))
}

function readableResponse (response, filename) {
  if (!response.ok) throw new Error(`Cannot read ${filename}: ${response.status}`)
  return response
}

// The slicer lists one colour per print tool, split by semicolons; a print tool with none is ''.
// A colour with alpha is cut to #rrggbb, the form spool colours are compared in.
export function slicedColoursOf (settingsText) {
  const colourLine = SLICED_COLOUR_LINE.exec(settingsText)
  if (!colourLine) return []
  return colourLine[1].split(';').map(slicedColour => slicedColour.trim().toLowerCase().slice(0, 7))
}

// A read that starts mid file
// starts mid line, and a cut line could read as a tool change, so it is left out; so is a cursor
// line the read cut.
export function passedText (lookbackBytes, cursorOffset, startsMidFile) {
  const cursorLineEnd = lookbackBytes.indexOf(NEWLINE_BYTE, cursorOffset)
  const passedBytes = lookbackBytes.subarray(0, cursorLineEnd === -1 ? cursorOffset : cursorLineEnd + 1)
  const firstWholeLine = startsMidFile ? secondLineStart(passedBytes) : 0
  return new TextDecoder().decode(passedBytes.subarray(firstWholeLine))
}

function secondLineStart (passedBytes) {
  const firstLineEnd = passedBytes.indexOf(NEWLINE_BYTE)
  return firstLineEnd === -1 ? passedBytes.length : firstLineEnd + 1
}

export function lastToolChange (printedText) {
  const toolChanges = [...printedText.matchAll(TOOL_CHANGE)]
  return toolChanges.length === 0 ? null : `T${Number(toolChanges.at(-1)[1])}`
}

// The print tools changed to from the window's start to the start of its third layer.
export function windowTools (windowText) {
  const layerStarts = [...windowText.matchAll(LAYER_START)].map(layerStart => layerStart.index)
  const windowEnd = layerStarts[LAYERS_IN_WINDOW] ?? windowText.length
  const toolChanges = [...windowText.slice(0, windowEnd).matchAll(TOOL_CHANGE)].map(toolChange => `T${Number(toolChange[1])}`)
  return [...new Set(toolChanges)]
}

// The tool printing at the cursor has no tool change ahead of it: it shows as an extruding move
// before the window's first tool change.
export function printsBeforeToolChange (windowText) {
  const firstToolChange = windowText.search(FIRST_TOOL_CHANGE)
  const beforeToolChange = firstToolChange === -1 ? windowText : windowText.slice(0, firstToolChange)
  return EXTRUDING_MOVE.test(beforeToolChange)
}

// The slicer counts filaments from 1; print tools count from 0. No list, no tools known.
export function fileToolsFromHeader (header) {
  const filamentList = SLICER_FILAMENT_LIST.exec(header)
  if (!filamentList) return null
  const toolIndexes = filamentList[1].split(',').map(filamentNumber => Number.parseInt(filamentNumber, 10) - 1)
  return [...new Set(toolIndexes.filter(toolIndex => toolIndex >= 0))].sort((lowerIndex, higherIndex) => lowerIndex - higherIndex)
}
