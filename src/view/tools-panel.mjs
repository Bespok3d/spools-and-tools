// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// The tile's body: the tool cards, and the dialogs and menu they open.

import { NO_PICK } from '../core/filament-pick.mjs'
import { fileInPlay } from '../core/print-file.mjs'
import { filamentPickDialog, stopWatchingPickKeys, watchPickKeys } from './filament-pick.mjs'
import { filamentRunBar, stopRunOnLeave } from './filament-run.mjs'
import { toolDialogs } from './spool-dialog.mjs'
import { spoolPickDialog } from './spool-pick-dialog.mjs'
import { attachedToolNames, loadPrintFile, playOnAttach, playOnFilamentChange, setupInPlay, toolFilaments } from './print-play.mjs'
import { onSpoolMarks, toolSpoolMarks } from './spool-left.mjs'
import { spoolmanWarning } from './spoolman-warning.mjs'
import { closeTagMenu, tagMenu } from './tag-menu.mjs'
import { toolGrid } from './tool-card.mjs'
import { tileApi } from './widgets.mjs'

export function toolsPanel (api, spoolmanLink) {
  return {
    name: 'spools-and-tools-panel',
    data: () => ({ choice: null, tagMenu: null, spoolDialogTool: null, fileTools: null, slicedColours: null, play: {}, spoolsSeen: {}, spoolsLeft: {}, loadsAwaitingSpool: {}, filamentPick: NO_PICK, filamentRun: null }),
    render: renderToolsPanel,
    mounted: startPanel,
    beforeDestroy: stopPanel,
    spoolsAndTools: { api, spoolmanLink }
  }
}

function renderToolsPanel (createElement) {
  const setup = setupInPlay(this)
  if (setup.tools.length === 0) return createElement('div', { class: 'text-center text--secondary', style: { padding: '24px 0' } }, 'The printer reports no tools.')
  return createElement('div', [
    spoolmanWarning(createElement, this),
    filamentRunBar(createElement, this),
    toolGrid(createElement, this, setup),
    spoolPickDialog(createElement, this),
    filamentPickDialog(createElement, this),
    tagMenu(createElement, this, setup),
    ...toolDialogs(createElement, this, setup.tools)
  ])
}

function startPanel () {
  closeTagMenuOnWindowResize(this)
  watchPickKeys(this)
  // Before the filament watch, so a tool that reads empty still has its last marks to leave.
  this.stopWatchingSpools = this.$watch(() => toolSpoolMarks(this, setupInPlay(this)), marksNow => onSpoolMarks(this, marksNow), { immediate: true })
  this.stopWatchingFile = this.$watch(() => fileInPlay(tileApi(this).printer), filename => loadPrintFile(this, filename), { immediate: true })
  this.stopWatchingFilament = this.$watch(() => toolFilaments(this), (filamentNow, filamentBefore) => playOnFilamentChange(this, filamentNow, filamentBefore))
  this.stopWatchingAttach = this.$watch(() => attachedToolNames(this), () => playOnAttach(this))
}

function stopPanel () {
  this.$el.ownerDocument.defaultView.removeEventListener('resize', this.closeTagMenuOnResize)
  stopWatchingPickKeys(this)
  stopRunOnLeave(this)
  this.stopWatchingSpools()
  this.stopWatchingFile()
  this.stopWatchingFilament()
  this.stopWatchingAttach()
  this.printFileReads?.abort()
}

// The tag menu's place is worked out from the window when it opens, so a resized window or a
// phone turned on its side closes it, instead of leaving it where its card no longer is.
function closeTagMenuOnWindowResize (panel) {
  panel.closeTagMenuOnResize = () => closeTagMenu(panel)
  panel.$el.ownerDocument.defaultView.addEventListener('resize', panel.closeTagMenuOnResize)
}
