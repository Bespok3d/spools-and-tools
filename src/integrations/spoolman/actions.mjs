// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// The Spoolman helper's actions: per tool in the spool tag menu, for every tool in the title bar.

import { isRegistered } from '../../core/printing.mjs'

export const TOOL_ACTIONS = Object.freeze([
  Object.freeze({ command: 'SH_ADD_SPOOL_FROM_TAG', label: 'Add spool', icon: 'filePlus2', addsSpool: true, offWhenSpoolIsKnown: 'already on a Spoolman spool' }),
  Object.freeze({ command: 'SH_APPLY_TAG_TO_SPOOL', label: 'Update spool data', icon: 'refreshCw', addsSpool: false, offWhenSpoolIsKnown: null }),
  Object.freeze({ command: 'SH_BIND_CARD_UID', label: 'Link spool', icon: 'link2', addsSpool: false, offWhenSpoolIsKnown: null })
])

export const HEADER_ACTIONS = Object.freeze([
  Object.freeze({ command: 'SH_DETECT_SPOOLS', label: 'Detect spools', icon: 'radar', askFirst: null, confirmLabel: null }),
  Object.freeze({ command: 'SH_CLEAR_ACTIVE_SPOOL', label: 'Clear active', icon: 'eraser', askFirst: null, confirmLabel: null }),
  Object.freeze({ command: 'SH_CLEAR_ALL_SPOOLS', label: 'Clear all spools', icon: 'trash2', askFirst: 'Clear the spool on every tool?', confirmLabel: 'Clear all' })
])

// The Spoolman helper registers the SH_ gcode commands, and Klipper publishes every registered
// command in its gcode object, so a printer without that plugin gets no Spoolman buttons at all.
export function registeredActions (printer, actions) {
  return actions.filter(action => isRegistered(printer, action.command))
}
