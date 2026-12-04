// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// The spool list a tag menu action asks from, to apply the tag to a spool or link the tag to one.
// Neither UI's own spool dialog takes such an action, so this dialog lists the same spools the UI
// itself lists.

import { spoolLabel } from './spool-name.mjs'
import { SPOOLMAN_NOT_SET_UP, spoolList } from './spools.mjs'
import { LIST_ITEM_STYLE, dialogActions, dialogFrame, dialogTitle, sendGcode, textButton, themeClass, tileApi } from './widgets.mjs'

export function spoolPickDialog (createElement, panel) {
  const choice = panel.choice
  if (!choice) return createElement()
  const spools = spoolList(panel)
  const spoolItems = spools.length
    ? spools.map(spool => spoolPickItem(createElement, panel, spool))
    : [createElement('div', { class: 'text--secondary', style: { padding: '8px 12px' } }, noSpoolsReason(panel))]
  return dialogFrame(createElement, panel, () => closeSpoolPick(panel), [
    dialogTitle(createElement, `${choice.label} ${choice.toolLabel}`),
    createElement('div', { style: { overflowY: 'auto', padding: '0 8px' } }, spoolItems),
    dialogActions(createElement, [textButton(createElement, panel, { label: 'Cancel', tint: 'primary', onClick: () => closeSpoolPick(panel) })])
  ])
}

function noSpoolsReason (panel) {
  return tileApi(panel).spoolman.installed ? 'Spoolman lists no spools.' : SPOOLMAN_NOT_SET_UP
}

function spoolPickItem (createElement, panel, spool) {
  return createElement('button', {
    class: ['v-list-item v-list-item--link', themeClass(panel)],
    style: LIST_ITEM_STYLE,
    attrs: { type: 'button' },
    on: { click: () => pickSpool(panel, spool.id) }
  }, spoolLabel(spool))
}

function closeSpoolPick (panel) {
  panel.choice = null
}

function pickSpool (panel, spoolId) {
  const choice = panel.choice
  if (!choice) return
  closeSpoolPick(panel)
  sendGcode(tileApi(panel), `${choice.command} CHANNEL=${choice.channel} SPOOL=${spoolId}`)
}
