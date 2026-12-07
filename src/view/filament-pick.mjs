// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// The Cmd or Ctrl click that picks a tool for Load or Unload, the key release that asks, and the
// confirm that starts the run. Leaving the page drops a pick still being made, since the key
// release then happens elsewhere.

import { NO_PICK, pickAfterClick, pickedCommands, picksSeveral } from '../core/filament-pick.mjs'
import { startRun, toolLabelsOf } from './filament-run.mjs'
import { setupInPlay } from './print-play.mjs'
import { dialogActions, dialogFrame, dialogTitle, sendGcode, textButton, tileApi } from './widgets.mjs'

const PICK_KEYS = Object.freeze(['Meta', 'Control'])

// A click fires on the mouse button's release, so the key held at the press decides; a key let go
// before the button already passed its release, so the pick asks at once.
export function filamentClick (panel, tool, command, event) {
  const pickPress = holdsPickKey(event) || panel.pickPress
  if (!pickPress || !picksSeveral(setupInPlay(panel).printerModule)) return sendGcode(tileApi(panel), command.script)
  const pick = pickAfterClick(panel.filamentPick, command.label, tool.name)
  panel.filamentPick = holdsPickKey(event) ? pick : { ...pick, asking: pick.toolNames.length > 0 }
  return null
}

function holdsPickKey (event) {
  return event.metaKey || event.ctrlKey
}

export function isPicked (panel, label, toolName) {
  return panel.filamentPick.label === label && panel.filamentPick.toolNames.includes(toolName)
}

export function watchPickKeys (panel) {
  const page = panel.$el.ownerDocument.defaultView
  panel.askOnPickKeyRelease = event => askOnKeyRelease(panel, event)
  panel.dropPickOnLeave = () => dropUnaskedPick(panel)
  panel.notePickPress = event => notePickPress(panel, holdsPickKey(event))
  panel.forgetPickPress = () => notePickPress(panel, false)
  page.addEventListener('keyup', panel.askOnPickKeyRelease)
  page.addEventListener('blur', panel.dropPickOnLeave)
  page.addEventListener('mousedown', panel.notePickPress, true)
  page.addEventListener('click', panel.forgetPickPress)
}

export function stopWatchingPickKeys (panel) {
  const page = panel.$el.ownerDocument.defaultView
  page.removeEventListener('keyup', panel.askOnPickKeyRelease)
  page.removeEventListener('blur', panel.dropPickOnLeave)
  page.removeEventListener('mousedown', panel.notePickPress, true)
  page.removeEventListener('click', panel.forgetPickPress)
}

// The press is forgotten once its click is done, so a later click from the keyboard sends plainly.
function notePickPress (panel, pickPress) {
  panel.pickPress = pickPress
}

function askOnKeyRelease (panel, event) {
  if (!PICK_KEYS.includes(event.key) || panel.filamentPick.toolNames.length === 0) return
  panel.filamentPick = { ...panel.filamentPick, asking: true }
}

function dropPick (panel) {
  panel.filamentPick = NO_PICK
}

// An open confirm stays: its key is already let go.
function dropUnaskedPick (panel) {
  if (!panel.filamentPick.asking) dropPick(panel)
}

export function filamentPickDialog (createElement, panel) {
  const pick = panel.filamentPick
  if (!pick.asking) return createElement()
  const commands = commandsPicked(panel)
  return dialogFrame(createElement, panel, () => dropPick(panel), [
    dialogTitle(createElement, pickQuestion(pick.label, commands)),
    dialogActions(createElement, [
      textButton(createElement, panel, { label: 'Cancel', tint: 'primary', onClick: () => dropPick(panel) }),
      commands.length ? textButton(createElement, panel, { label: pick.label, tint: 'primary', onClick: () => runPick(panel) }) : createElement()
    ])
  ])
}

function commandsPicked (panel) {
  const setup = setupInPlay(panel)
  return pickedCommands(tileApi(panel).printer, setup.printerModule, setup.tools, panel.filamentPick)
}

export function pickQuestion (label, commands) {
  if (commands.length === 0) return `No picked tool can ${label} now.`
  return `${label} ${toolLabelsOf(commands)}?`
}

function runPick (panel) {
  const label = panel.filamentPick.label
  const picked = commandsPicked(panel)
  dropPick(panel)
  return startRun(panel, label, picked)
}
