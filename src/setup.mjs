// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// The printer module and integrations in use, and the tools they report, for one render.

import { WHEN_SPOOLMAN_DOWN, chosenIntegrations, chosenPrinterModule, whenSpoolmanDown } from './core/choice.mjs'
import { INTEGRATIONS } from './integrations/index.mjs'
import { asksAboutSpoolman, integrationsInUse, isSpoolman } from './integrations/spoolman/reachability.mjs'
import { PRINTER_MODULES } from './printers/index.mjs'

export function currentSetup (api, fileTools, spoolmanLink) {
  const printerModule = chosenPrinterModule(api.printer, PRINTER_MODULES)
  return {
    printerModule,
    integrations: currentIntegrations(api, spoolmanLink),
    tools: printerModule ? printerModule.tools(api.printer, fileTools) : []
  }
}

// The integrations the config picks, whether Spoolman answers or not.
export function configuredIntegrations (api) {
  return chosenIntegrations(api, INTEGRATIONS)
}

export function currentIntegrations (api, spoolmanLink) {
  return integrationsInUse(configuredIntegrations(api), spoolmanLink, whenSpoolmanDown(api.printer))
}

export function asksToLeaveSpoolman (api, spoolmanLink) {
  return asksAboutSpoolman(configuredIntegrations(api), spoolmanLink, whenSpoolmanDown(api.printer))
}

export function spoolmanWatched (api) {
  if (whenSpoolmanDown(api.printer) === WHEN_SPOOLMAN_DOWN.nothing) return false
  return configuredIntegrations(api).some(isSpoolman)
}
