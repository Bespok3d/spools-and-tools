// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// The commands a tool card offers, built from what the printer module sends, and when each is off.

import { NOT_WHILE_PRINTING, NO_FILAMENT_IN_TOOL, isPrinting, printInPlay } from './printing.mjs'

// No command means no button: the printer module has nothing to send for it. A paused print still
// holds its tool, so a tool change waits until the print is over.
export function attachCommand (printer, printerModule, tool) {
  const script = tool.attached ? printerModule.detach(printer, tool) : printerModule.attach(printer, tool)
  if (!script) return null
  return { label: tool.attached ? 'Detach' : 'Attach', script, offReason: printInPlay(printer) ? NOT_WHILE_PRINTING : null }
}

// The printer module decides which of Load and Unload a tool offers, so a printer that cannot tell
// where the filament is can offer both.
export function filamentCommands (printer, printerModule, tool) {
  return [
    filamentCommand('Load', printerModule.load(printer, tool), loadOffReason(printer, tool)),
    filamentCommand('Unload', printerModule.unload(printer, tool), unloadOffReason(printer))
  ].filter(Boolean)
}

function filamentCommand (label, script, offReason) {
  return script ? { label, script, offReason } : null
}

function loadOffReason (printer, tool) {
  if (isPrinting(printer)) return NOT_WHILE_PRINTING
  return tool.filament === 'empty' ? NO_FILAMENT_IN_TOOL : null
}

function unloadOffReason (printer) {
  return isPrinting(printer) ? NOT_WHILE_PRINTING : null
}

export function cardAttaches (printer, printerModule, tool) {
  const command = attachCommand(printer, printerModule, tool)
  return Boolean(command) && !tool.attached && !command.offReason
}
