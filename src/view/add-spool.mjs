// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Adds a spool to Spoolman from the tag a tool read, and tells the user once the spool is there.

import { spoolIdOf } from '../core/spool-integrations.mjs'
import { configuredIntegrations } from '../setup.mjs'
import { knownSpool, refreshSpoolList } from './spools.mjs'
import { errorText, tileApi } from './widgets.mjs'

// The add is a gcode command and answers nothing. The tool carrying a new spool id is the answer,
// and a tool that never carries one was never added to, so the wait is given up after this long
// rather than left to greet a spool someone puts on that tool much later.
const ADD_ANSWER_WAIT_MS = 30000
// The refreshed spool list is a question to Spoolman, answered in a moment or not at all.
const SPOOL_LIST_WAIT_MS = 5000
const SPOOL_ADDED = 'Spool added'
const SPOOL_ADDED_WITH_NO_WEIGHT = 'Spool added. Its filament has no weight in Spoolman, so what is left on the spool cannot be tracked. Open that filament in Spoolman and give it a weight.'

export function addSpoolFromTag (panel, tool, action) {
  const api = tileApi(panel)
  const readSpoolId = spoolIdOnTool.bind(null, api, tool)
  new Promise(settle => sendWhileWaiting(panel, readSpoolId, settle, `${action.command} CHANNEL=${tool.index}`))
    .then(spoolId => (spoolId == null ? undefined : announceAddedSpool(panel, spoolId)))
}

// The id the printer writes is read whether Spoolman answers or not, so a Spoolman that comes and
// goes during the wait never looks like a new spool.
function spoolIdOnTool (api, tool) {
  return spoolIdOf(configuredIntegrations(api), api.printer, tool)
}

// A send the printer refused added nothing, so the wait ends with it rather than greeting a spool
// someone puts on that tool later.
function sendWhileWaiting (panel, readSpoolId, settle, script) {
  const api = tileApi(panel)
  const wait = startWaiting(panel, readSpoolId, ADD_ANSWER_WAIT_MS, settle)
  api.gcode(script).catch(error => giveUpOnRefusedSend(api, wait, error))
}

function giveUpOnRefusedSend (api, wait, error) {
  api.notify(errorText(error))
  finishWaiting(wait, undefined)
}

// The tool's spool reaches the browser with the refreshed list, a moment after the printer has
// answered, so the message waits for it instead of reading the list from before.
function announceAddedSpool (panel, spoolId) {
  refreshSpoolList(panel)
  const readSpool = knownSpool.bind(null, panel, spoolId)
  const spoolArrives = readSpool() ? Promise.resolve(readSpool()) : waitForNewValue(panel, readSpool, SPOOL_LIST_WAIT_MS)
  return spoolArrives.then(spool => tileApi(panel).notify(spoolAddedMessage(spool)))
}

// Spoolman reports what is left on a spool only when its filament carries a weight.
export function spoolAddedMessage (spool) {
  return spool && spool.remaining_weight == null ? SPOOL_ADDED_WITH_NO_WEIGHT : SPOOL_ADDED
}

// Settles with the first value the watched read changes to, or with undefined once the wait is
// over. Vue runs a watcher after the change, never inside $watch itself, so the record is complete
// by then.
function waitForNewValue (panel, readValue, waitMs) {
  return new Promise(settle => startWaiting(panel, readValue, waitMs, settle))
}

function startWaiting (panel, readValue, waitMs, settle) {
  const wait = { settle, stopWatching: null, givingUp: null }
  wait.stopWatching = panel.$watch(readValue, value => settleOnValue(wait, value))
  wait.givingUp = setTimeout(() => finishWaiting(wait, undefined), waitMs)
  return wait
}

function settleOnValue (wait, value) {
  if (value == null) return
  finishWaiting(wait, value)
}

function finishWaiting (wait, value) {
  clearTimeout(wait.givingUp)
  wait.stopWatching()
  wait.settle(value)
}
