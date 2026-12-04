// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Which printer module and which integrations run, as the plugin's config picks them. The config
// reaches the browser as the variables of an empty macro the daemon renders from it.

const CHOICE_MACRO = 'gcode_macro _SPOOLS_AND_TOOLS'
const AUTO = 'auto'
const NO_INTEGRATIONS = 'none'

// What the panel does while Spoolman does not answer, as the config picks it.
export const WHEN_SPOOLMAN_DOWN = Object.freeze({ warn: 'warn', tryOthers: 'try-others', nothing: 'nothing' })

export function chosenPrinterModule (printer, printerModules) {
  const picked = printer?.[CHOICE_MACRO]?.printer_module ?? AUTO
  const named = printerModules.find(printerModule => printerModule.id === picked)
  return named ?? printerModules.find(printerModule => printerModule.detect(printer)) ?? null
}

// A named integration runs even when it is not detected: each one guards its own parts.
export function chosenIntegrations (api, integrations) {
  const picked = api.printer?.[CHOICE_MACRO]?.integrations ?? AUTO
  if (picked === AUTO) return integrations.filter(integration => integration.detect(api))
  if (picked === NO_INTEGRATIONS) return []
  const pickedIds = String(picked).split(',').map(pickedId => pickedId.trim())
  return integrations.filter(integration => pickedIds.includes(integration.id))
}

// A value the config does not offer falls back to the default, warn.
export function whenSpoolmanDown (printer) {
  const configured = printer?.[CHOICE_MACRO]?.spoolman_unreachable
  return Object.values(WHEN_SPOOLMAN_DOWN).includes(configured) ? configured : WHEN_SPOOLMAN_DOWN.warn
}
