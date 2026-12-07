// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// The Spoolman spools the UI itself has loaded, read through the Switchboard.

import { spoolIdOf } from '../core/spool-integrations.mjs'
import { errorText, tileApi } from './widgets.mjs'

export const SPOOLMAN_NOT_SET_UP = 'Spoolman is not set up in this UI.'

export function spoolList (view) {
  return tileApi(view).spoolman.spools ?? []
}

export function knownSpool (view, spoolId) {
  if (spoolId == null) return undefined
  return spoolList(view).find(spool => spool.id === spoolId)
}

export function toolSpool (view, integrations, tool) {
  return knownSpool(view, spoolIdOf(integrations, tileApi(view).printer, tool))
}

// The list is what the browser fetched from Spoolman when the page loaded, so a spool added in
// Spoolman since is missing from it until it is fetched again. A UI with no Spoolman has nothing
// to fetch, even when the config picks Spoolman.
export function refreshSpoolList (view) {
  const api = tileApi(view)
  if (!api.spoolman.installed) return Promise.resolve()
  return api.spoolman.refresh().catch(error => api.notify(errorText(error)))
}
