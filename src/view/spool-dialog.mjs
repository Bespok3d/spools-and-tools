// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// The UI's own spool dialog for a tool, the one its own tool spool control opens. One closed dialog
// per tool is always drawn and opened by its value, because Mainsail's dialog reads the tool only
// when its value turns true.

import { tileApi } from './widgets.mjs'

export function toolDialogs (createElement, panel, tools) {
  const api = tileApi(panel)
  return tools.map(tool => createElement(api.toolSpoolDialog, {
    key: `spool-dialog-${tool.name}`,
    props: { tool: tool.name, value: panel.spoolDialogTool === tool.name },
    on: { input: shown => showSpoolDialog(panel, tool.name, shown) }
  }))
}

export function showSpoolDialog (panel, toolName, shown) {
  panel.spoolDialogTool = shown ? toolName : null
}
