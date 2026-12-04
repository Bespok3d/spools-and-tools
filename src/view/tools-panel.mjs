// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// The tile's body: the tool cards, and the dialogs and menu they open.

import { fileInPlay, readFileTools } from '../core/print-file.mjs'
import { currentSetup } from '../setup.mjs'
import { toolDialogs } from './spool-dialog.mjs'
import { spoolPickDialog } from './spool-pick-dialog.mjs'
import { spoolmanWarning } from './spoolman-warning.mjs'
import { closeTagMenu, tagMenu } from './tag-menu.mjs'
import { toolGrid } from './tool-card.mjs'
import { errorText, tileApi, tileSpoolmanLink } from './widgets.mjs'

export function toolsPanel (api, spoolmanLink) {
  return {
    name: 'spools-and-tools-panel',
    data: () => ({ choice: null, tagMenu: null, spoolDialogTool: null, fileTools: null }),
    render: renderToolsPanel,
    mounted: startPanel,
    beforeDestroy: stopPanel,
    spoolsAndTools: { api, spoolmanLink }
  }
}

function renderToolsPanel (createElement) {
  const setup = currentSetup(tileApi(this), this.fileTools, tileSpoolmanLink(this))
  if (setup.tools.length === 0) return createElement('div', { class: 'text-center text--secondary', style: { padding: '24px 0' } }, 'The printer reports no tools.')
  return createElement('div', [
    spoolmanWarning(createElement, this),
    toolGrid(createElement, this, setup),
    spoolPickDialog(createElement, this),
    tagMenu(createElement, this, setup),
    ...toolDialogs(createElement, this, setup.tools)
  ])
}

function startPanel () {
  closeTagMenuOnWindowResize(this)
  this.stopWatchingFile = this.$watch(() => fileInPlay(tileApi(this).printer), filename => loadFileTools(this, filename), { immediate: true })
}

function stopPanel () {
  this.$el.ownerDocument.defaultView.removeEventListener('resize', this.closeTagMenuOnResize)
  this.stopWatchingFile()
  this.fileToolsRead?.abort()
}

// The tag menu's place is worked out from the window when it opens, so a resized window or a
// phone turned on its side closes it, instead of leaving it where its card no longer is.
function closeTagMenuOnWindowResize (panel) {
  panel.closeTagMenuOnResize = () => closeTagMenu(panel)
  panel.$el.ownerDocument.defaultView.addEventListener('resize', panel.closeTagMenuOnResize)
}

// A new file in play drops the answer still coming for the one before, so a slow read never
// shows the tools of a print that is over.
function loadFileTools (panel, filename) {
  panel.fileToolsRead?.abort()
  panel.fileToolsRead = null
  panel.fileTools = null
  if (!filename) return
  const fileToolsRead = new AbortController()
  panel.fileToolsRead = fileToolsRead
  readFileTools(tileApi(panel), filename, fileToolsRead.signal)
    .then(fileTools => keepFileTools(panel, fileToolsRead, fileTools))
    .catch(error => reportFileToolsError(panel, fileToolsRead, error))
}

function keepFileTools (panel, fileToolsRead, fileTools) {
  if (fileToolsRead.signal.aborted) return
  panel.fileTools = fileTools
}

function reportFileToolsError (panel, fileToolsRead, error) {
  if (fileToolsRead.signal.aborted) return
  tileApi(panel).notify(errorText(error))
}
