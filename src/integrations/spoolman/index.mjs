// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Spoolman, through the UI's own Spoolman link. A tool's spool is the spool_id variable of its
// T<n> macro, the one both UIs' own spool dialogs set. A macro with no such variable cannot hold a
// spool, and an empty one holds none.

import { HEADER_ACTIONS, TOOL_ACTIONS, registeredActions } from './actions.mjs'

export const spoolman = Object.freeze({
  id: 'spoolman',
  detect: api => api.spoolman.installed === true,
  spoolId: (printer, tool) => toolMacro(printer, tool)?.spool_id || null,
  canPickSpool: (api, printer, tool) => api.spoolman.installed === true && 'spool_id' in (toolMacro(printer, tool) ?? {}),
  toolActions: printer => registeredActions(printer, TOOL_ACTIONS),
  headerActions: printer => registeredActions(printer, HEADER_ACTIONS)
})

function toolMacro (printer, tool) {
  return printer?.[`gcode_macro ${tool.name}`]
}
