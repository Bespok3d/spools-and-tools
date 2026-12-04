// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// What the U1's print task holds about a tool: the spool tag it read, and the print tools the
// printer mapped onto it.

import { spoolIsIn } from './filament.mjs'

// What the printer reports for a tag field it never read.
const NOTHING_THE_TAG_KNOWS = 'NONE'
const DEFAULT_TAG_COLOUR = 'FFFFFFFF'

// No spool, or a tag that names no material, reads as no tag: a brand on its own tells nobody what
// is in the tool, and it is the material a slicer matches on.
export function u1Tag (printer, index) {
  const task = printer.print_task_config
  const material = task?.filament_type?.[index]
  if (!spoolIsIn(printer, index) || !material || material === NOTHING_THE_TAG_KNOWS) return null
  const words = [task.filament_vendor?.[index], material, task.filament_sub_type?.[index]]
  return {
    material,
    colours: tagColours(task, index),
    name: words.filter(word => word && word !== NOTHING_THE_TAG_KNOWS).join(' ')
  }
}

// A reel carries up to five colours since firmware 2.0; with none listed, its single colour counts.
function tagColours (task, index) {
  const colourMulti = task.filament_color_multi?.[index]
  const colourCount = colourMulti?.nums ?? 0
  const listed = (colourMulti?.colors ?? []).slice(0, colourCount).filter(colour => typeof colour === 'string')
  if (listed.length) return listed.map(colour => `#${colour.slice(0, 6)}`)
  return [`#${(task.filament_color_rgba?.[index] ?? DEFAULT_TAG_COLOUR).slice(0, 6)}`]
}

// With no print in play, or a file that lists no tools, a tool feeds none: between prints the
// printer holds its default map, which says nothing about any print.
export function u1PrintTools (printer, index, fileTools) {
  const toolOfPrintTool = printer.print_task_config?.extruder_map_table ?? []
  return (fileTools ?? []).filter(printTool => toolOfPrintTool[printTool] === index).map(printTool => `T${printTool}`)
}
