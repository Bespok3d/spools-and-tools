// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// The spool integrations' actions for every tool at once, drawn in the tile's title bar. An action that
// clears every tool asks first.

import { APP_ROOT_LAYER } from './app-root-layer.mjs'
import { headerActionsOf } from '../core/spool-integrations.mjs'
import { currentIntegrations } from '../setup.mjs'
import { dialogActions, dialogFrame, dialogTitle, iconButton, sendGcode, textButton, tileApi, tileSpoolmanLink } from './widgets.mjs'

export function titleActions (api, spoolmanLink) {
  return {
    name: 'spools-and-tools-title-actions',
    data: () => ({ confirmAction: null }),
    render: renderTitleActions,
    spoolsAndTools: { api, spoolmanLink }
  }
}

function renderTitleActions (createElement) {
  const api = tileApi(this)
  const actions = headerActionsOf(currentIntegrations(api, tileSpoolmanLink(this)), api.printer)
  return createElement('span', { class: 'd-inline-flex align-center', style: { gap: '4px' } }, [
    ...actions.map(action => iconButton(createElement, this, { label: action.label, icon: action.icon, onClick: () => runHeaderAction(this, action) })),
    confirmDialog(createElement, this)
  ])
}

function runHeaderAction (titleBar, action) {
  if (action.askFirst) return askFirst(titleBar, action)
  sendGcode(tileApi(titleBar), action.command)
}

function askFirst (titleBar, action) {
  titleBar.confirmAction = action
}

function confirmDialog (createElement, titleBar) {
  const action = titleBar.confirmAction
  if (!action) return createElement()
  return createElement(APP_ROOT_LAYER, [
    dialogFrame(createElement, titleBar, () => closeConfirm(titleBar), [
      dialogTitle(createElement, action.askFirst),
      dialogActions(createElement, [
        textButton(createElement, titleBar, { label: 'Cancel', tint: 'primary', onClick: () => closeConfirm(titleBar) }),
        textButton(createElement, titleBar, { label: action.confirmLabel, tint: 'error', onClick: () => confirmHeaderAction(titleBar, action) })
      ])
    ])
  ])
}

function closeConfirm (titleBar) {
  titleBar.confirmAction = null
}

function confirmHeaderAction (titleBar, action) {
  closeConfirm(titleBar)
  sendGcode(tileApi(titleBar), action.command)
}
