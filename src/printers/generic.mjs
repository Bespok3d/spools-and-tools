// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Any Klipper tool changer: a printer with more than one extruder. Its tools are its extruders; it
// attaches a tool with the printer's own T<n> macro, or with Klipper's ACTIVATE_EXTRUDER, and loads
// or unloads the attached tool with LOAD_FILAMENT and UNLOAD_FILAMENT when printer.cfg defines them.
// A filament sensor named after an extruder tells whether filament is at that extruder; it cannot
// tell whether the filament reaches the nozzle, so both Load and Unload are offered. Load and Unload
// work on the attached tool only, so they cannot run on several tools at once.

import { isRegistered } from '../core/printing.mjs'

const EXTRUDER_NAME = /^extruder(\d*)$/
const SENSOR_KINDS = Object.freeze(['filament_switch_sensor', 'filament_motion_sensor'])

export const generic = Object.freeze({
  id: 'generic',
  detect: printer => extruderNames(printer).length > 1,
  tools: genericTools,
  attach: (printer, tool) => (isRegistered(printer, tool.name) ? tool.name : `ACTIVATE_EXTRUDER EXTRUDER=${tool.extruder}`),
  detach: () => null,
  load: (printer, tool) => attachedToolCommand(printer, tool, 'LOAD_FILAMENT'),
  unload: (printer, tool) => attachedToolCommand(printer, tool, 'UNLOAD_FILAMENT'),
  autoFilament: false
})

function extruderNames (printer) {
  return Object.keys(printer ?? {}).filter(objectName => EXTRUDER_NAME.test(objectName))
}

// "extruder" is the first extruder, "extruder1" the second, and so on.
export function extruderIndex (extruderName) {
  return Number(EXTRUDER_NAME.exec(extruderName)[1] || 0)
}

function genericTools (printer, fileTools) {
  return extruderNames(printer)
    .sort((earlierName, laterName) => extruderIndex(earlierName) - extruderIndex(laterName))
    .map(extruderName => genericTool(printer, extruderName, fileTools))
}

function genericTool (printer, extruderName, fileTools) {
  const index = extruderIndex(extruderName)
  return {
    index,
    name: `T${index}`,
    label: `T${index}`,
    extruder: extruderName,
    attached: printer.toolhead?.extruder === extruderName,
    filament: sensorFilament(printer, extruderName),
    printTools: (fileTools ?? []).filter(toolIndex => toolIndex === index).map(toolIndex => `T${toolIndex}`),
    tag: null
  }
}

function sensorFilament (printer, extruderName) {
  const sensor = SENSOR_KINDS.map(sensorKind => printer[`${sensorKind} ${extruderName}`]).find(Boolean)
  if (typeof sensor?.filament_detected !== 'boolean') return 'unknown'
  return sensor.filament_detected ? 'ready' : 'empty'
}

function attachedToolCommand (printer, tool, command) {
  return tool.attached && isRegistered(printer, command) ? command : null
}
