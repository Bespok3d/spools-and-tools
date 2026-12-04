// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// The Snapmaker U1 on its stock firmware: four tools, each its own extruder, parked and picked by
// the firmware's own commands, fed by two feeders, and read by the printer's own spool tag reader.

import { u1Filament } from './filament.mjs'
import { u1PrintTools, u1Tag } from './print-task.mjs'

const EXTRUDER_NAMES = Object.freeze(['extruder', 'extruder1', 'extruder2', 'extruder3'])
const ATTACHED_TOOL_STATE = 'ACTIVATE'

export const snapmakerU1 = Object.freeze({
  id: 'snapmaker-u1',
  detect: printer => 'print_task_config' in (printer ?? {}),
  tools: u1Tools,
  attach: (printer, tool) => `PICK_EXTRUDER${commandSuffix(tool)}`,
  detach: (printer, tool) => `PARK_EXTRUDER${commandSuffix(tool)}`,
  load: (printer, tool) => (tool.filament === 'loaded' ? null : `AUTO_FEEDING EXTRUDER=${tool.index} LOAD=1`),
  unload: (printer, tool) => (tool.filament === 'loaded' ? `AUTO_FEEDING EXTRUDER=${tool.index} UNLOAD=1` : null)
})

// The firmware names the first tool's commands with no number, the others with theirs.
function commandSuffix (tool) {
  return tool.index === 0 ? '' : String(tool.index)
}

function u1Tools (printer, fileTools) {
  const attachedName = attachedExtruder(printer)
  return EXTRUDER_NAMES
    .map((extruderName, index) => ({ extruderName, index }))
    .filter(({ extruderName }) => extruderName in printer)
    .map(({ extruderName, index }) => ({
      index,
      name: `T${index}`,
      label: `E${index}`,
      extruder: extruderName,
      attached: extruderName === attachedName,
      filament: u1Filament(printer, index),
      printTools: u1PrintTools(printer, index, fileTools),
      tag: u1Tag(printer, index)
    }))
}

// Each extruder reports whether it sits on the print head. A firmware that does not falls back to
// the toolhead's active extruder.
function attachedExtruder (printer) {
  const reporting = EXTRUDER_NAMES.filter(extruderName => typeof printer[extruderName]?.state === 'string')
  if (reporting.length === 0) return printer.toolhead?.extruder ?? null
  return reporting.find(extruderName => printer[extruderName].state === ATTACHED_TOOL_STATE) ?? null
}
