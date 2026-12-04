// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// The chosen integrations read as one: the first spool any of them knows, a spool pick when any
// can make it, and the actions of all of them.

import { NO_FILAMENT_IN_TOOL } from './printing.mjs'

const NO_SPOOL_MANAGER = 'No spool manager'

export function spoolIdOf (integrations, printer, tool) {
  return integrations.map(integration => integration.spoolId(printer, tool)).find(spoolId => spoolId != null) ?? null
}

export function spoolPickOffReason (api, integrations, tool) {
  if (!integrations.some(integration => integration.canPickSpool(api, api.printer, tool))) return NO_SPOOL_MANAGER
  return tool.filament === 'empty' ? NO_FILAMENT_IN_TOOL : null
}

export function toolActionsOf (integrations, printer) {
  return integrations.flatMap(integration => integration.toolActions(printer))
}

export function headerActionsOf (integrations, printer) {
  return integrations.flatMap(integration => integration.headerActions(printer))
}
