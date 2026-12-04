// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// What the printer is doing, and whether a command is there to send.

export const NOT_WHILE_PRINTING = 'Not while printing'
export const NO_FILAMENT_IN_TOOL = 'No filament in this extruder'

export function isPrinting (printer) {
  return printer?.print_stats?.state === 'printing'
}

// A paused print is still in play: its file and its tools stay what the printer works with.
export function printInPlay (printer) {
  return isPrinting(printer) || printer?.print_stats?.state === 'paused'
}

// Klipper publishes every registered command in its gcode object, macros from printer.cfg included.
export function isRegistered (printer, command) {
  return command in (printer?.gcode?.commands ?? {})
}
