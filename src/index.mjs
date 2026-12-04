// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// "Spools and Tools": a tool changer's tools in Fluidd and in Mainsail alike, one card per tool.
// Each card shows its spool as a swatch with the material on it, the filament and what is left on
// the spool, where the filament is, and the print tools it feeds as chips. A click on a card attaches
// its tool. The card's footer attaches or detaches the tool, loads or unloads the filament and, with
// a spool integration that has tag actions, opens the spool tag menu. A click on a card's swatch
// opens the UI's own spool dialog for that tool.
//
// What a tool is and which commands drive it comes from the printer module the config picks or the
// printer is detected as; which spool a tool holds comes from the spool integrations in use. While
// Spoolman does not answer, the config picks whether the panel warns, leaves Spoolman at once, or
// does nothing.

import { newSpoolmanLink, watchSpoolman } from './integrations/spoolman/reachability.mjs'
import { spoolmanWatched } from './setup.mjs'
import { titleActions } from './view/title-bar.mjs'
import { toolsPanel } from './view/tools-panel.mjs'

export default {
  id: 'spools-and-tools',
  title: 'Spools and Tools',
  capabilities: [],
  uis: ['fluidd', 'mainsail'],
  minSwitchboardVersion: '0.1.0-pre.10',
  onMount (api) {
    const spoolmanLink = newSpoolmanLink(api.vue)
    api.addTile({ name: 'tools', title: 'Spools and Tools', component: toolsPanel(api, spoolmanLink), titleActions: titleActions(api, spoolmanLink) })
    return watchSpoolman(api, spoolmanLink, spoolmanWatched.bind(null, api))
  }
}
