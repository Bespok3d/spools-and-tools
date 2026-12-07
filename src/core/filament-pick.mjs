// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Load or Unload on several tools at once: a Cmd or Ctrl click on the button picks the tool, and
// letting go of the key asks to run it on every tool picked. On by default; a printer module whose
// printer cannot load or unload a tool by itself turns it off with autoFilament: false.

import { filamentCommands } from './tool-commands.mjs'

export const NO_PICK = Object.freeze({ label: null, toolNames: [], asking: false })

export function picksSeveral (printerModule) {
  return printerModule.autoFilament !== false
}

// A pick of the other command starts over, so one confirm runs one command.
export function pickAfterClick (pick, label, toolName) {
  if (pick.label !== label) return { label, toolNames: [toolName], asking: false }
  const toolNames = pick.toolNames.includes(toolName)
    ? pick.toolNames.filter(pickedName => pickedName !== toolName)
    : [...pick.toolNames, toolName]
  return { ...pick, toolNames }
}

// Read again when confirmed and before each send, so a tool whose button went off meanwhile, a
// print having started, is left out.
export function pickedCommands (printer, printerModule, tools, pick) {
  return tools
    .filter(tool => pick.toolNames.includes(tool.name))
    .map(tool => ({ tool, command: pickedCommand(printer, printerModule, tool, pick.label) }))
    .filter(picked => picked.command)
    .map(picked => ({ toolName: picked.tool.name, toolLabel: picked.tool.label, script: picked.command.script }))
}

function pickedCommand (printer, printerModule, tool, label) {
  const command = filamentCommands(printer, printerModule, tool).find(filamentCommand => filamentCommand.label === label)
  return command && !command.offReason ? command : null
}
