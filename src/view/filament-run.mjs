// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// A confirmed Load or Unload on several tools: the commands run one after the other, each once the
// one before is done, while a bar above the cards shows the tool in turn and offers Stop. Each step
// goes to the console too. Stop lets the tool in turn finish, since Klipper cannot stop a load
// halfway short of an emergency stop, and sends none of the rest. Leaving the page stops the same
// way, since the bar and its Stop go with it. The first command the printer refuses stops the rest
// as well. While a run goes, Load and Unload stay off, so no second run mixes with it.

import { CONSOLE_MARK } from '../core/console-mark.mjs'
import { pickedCommands } from '../core/filament-pick.mjs'
import { setupInPlay } from './print-play.mjs'
import { errorText, textButton, themeClass, tileApi } from './widgets.mjs'

export const STOP = 'Stop'
const STOPPED_BY_USER = 'the user'
const STOPPED_BY_LEAVING = 'leaving the page'

export function startRun (panel, label, picked) {
  if (picked.length === 0) return logStep(`${label}: no picked tool can ${label} now`)
  logStep(`${label} ${toolLabelsOf(picked)}: start`)
  return sendInTurn(panel, { label, picked, step: 0 })
}

// Bounded by the number of tools, so the recursion stays a few calls deep.
function sendInTurn (panel, run) {
  const stoppedBy = panel.filamentRun?.stoppedBy
  if (run.step === run.picked.length) return endRun(panel, doneText(run.label, stoppedBy))
  if (stoppedBy) return endRun(panel, `${run.label} stopped by ${stoppedBy}; not sent: ${toolLabelsOf(run.picked.slice(run.step))}`)
  const command = commandNow(panel, run)
  if (!command) return skipTool(panel, run)
  return sendCommand(panel, run, command)
}

// Each tool's command is read again just before it goes, so a print started meanwhile stops the rest.
function commandNow (panel, run) {
  const setup = setupInPlay(panel)
  return pickedCommands(tileApi(panel).printer, setup.printerModule, setup.tools, { label: run.label, toolNames: [run.picked[run.step].toolName] })[0]
}

function doneText (label, stoppedBy) {
  if (!stoppedBy) return `${label} done`
  return `${label} done; stopped by ${stoppedBy} with the last tool already sent`
}

function skipTool (panel, run) {
  logStep(`${run.label} ${run.picked[run.step].toolLabel}: skipped, it cannot ${run.label} now`)
  return sendInTurn(panel, { ...run, step: run.step + 1 })
}

function sendCommand (panel, run, command) {
  const api = tileApi(panel)
  panel.filamentRun = { label: run.label, toolLabel: command.toolLabel, step: run.step + 1, steps: run.picked.length, stoppedBy: null }
  logStep(`${run.label} ${command.toolLabel} (${run.step + 1} of ${run.picked.length}): ${command.script}`)
  return api.gcode(command.script).then(() => sendInTurn(panel, { ...run, step: run.step + 1 }), error => failRun(panel, run, command, error))
}

function failRun (panel, run, command, error) {
  const failure = `${run.label} ${command.toolLabel} failed: ${errorText(error)}`
  panel.filamentRun = null
  console.warn(`${CONSOLE_MARK} ${failureLine(failure, run.picked.slice(run.step + 1))}`)
  tileApi(panel).notify(failure)
}

function failureLine (failure, unsent) {
  if (unsent.length === 0) return failure
  return `${failure}; not sent: ${toolLabelsOf(unsent)}`
}

function endRun (panel, message) {
  panel.filamentRun = null
  logStep(message)
}

function logStep (message) {
  console.info(`${CONSOLE_MARK} ${message}`)
}

export function toolLabelsOf (picked) {
  return picked.map(command => command.toolLabel).join(', ')
}

export function runText (run) {
  const progress = `${run.label} ${run.toolLabel}, ${run.step} of ${run.steps}.`
  return run.stoppedBy ? `${progress} Stopping after this one.` : progress
}

export function filamentRunBar (createElement, panel) {
  const run = panel.filamentRun
  if (!run) return createElement()
  return createElement('div', {
    class: ['v-alert v-sheet v-alert--outlined v-alert--dense info--text', themeClass(panel)],
    style: { margin: '12px 12px 0' },
    attrs: { role: 'status' }
  }, [
    createElement('div', { class: 'v-alert__wrapper d-flex align-center justify-space-between', style: { gap: '8px' } }, [
      createElement('div', { class: 'v-alert__content' }, runText(run)),
      run.stoppedBy ? createElement() : textButton(createElement, panel, { label: STOP, tint: 'primary', onClick: () => stopRun(panel, STOPPED_BY_USER) })
    ])
  ])
}

export function stopRunOnLeave (panel) {
  if (panel.filamentRun && !panel.filamentRun.stoppedBy) stopRun(panel, STOPPED_BY_LEAVING)
}

function stopRun (panel, stoppedBy) {
  panel.filamentRun = { ...panel.filamentRun, stoppedBy }
}

export function runOffReason (panel) {
  const run = panel.filamentRun
  return run ? `${run.label} on several tools is under way` : null
}
