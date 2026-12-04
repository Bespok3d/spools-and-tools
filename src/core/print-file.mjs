// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// The print tools the file in play uses, read from the list the slicer writes near its top.

import { printInPlay } from './printing.mjs'

// The slicer writes the list of filaments a file uses near its top; a few kilobytes reach it.
const HEADER_BYTES = 4096
const SLICER_FILAMENT_LIST = /^; filament: *([0-9][0-9, ]*)\r?$/m

export function fileInPlay (printer) {
  if (!printInPlay(printer)) return null
  return printer.print_stats.filename || null
}

export function readFileTools (api, filename, signal) {
  return api.moonrakerFetch(gcodeFilePath(filename), { headers: { Range: `bytes=0-${HEADER_BYTES - 1}` }, signal })
    .then(response => headerText(response, filename))
    .then(fileToolsFromHeader)
}

function gcodeFilePath (filename) {
  return 'server/files/gcodes/' + filename.split('/').map(encodeURIComponent).join('/')
}

function headerText (response, filename) {
  if (!response.ok) throw new Error(`Cannot read ${filename}: ${response.status}`)
  return response.text()
}

// The slicer counts filaments from 1; print tools count from 0. No list, no tools known.
export function fileToolsFromHeader (header) {
  const filamentList = SLICER_FILAMENT_LIST.exec(header)
  if (!filamentList) return null
  const toolIndexes = filamentList[1].split(',').map(filamentNumber => Number.parseInt(filamentNumber, 10) - 1)
  return [...new Set(toolIndexes.filter(toolIndex => toolIndex >= 0))].sort((lowerIndex, higherIndex) => lowerIndex - higherIndex)
}
