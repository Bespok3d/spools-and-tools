// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Whether Spoolman answers, as Moonraker's own Spoolman link reports it, and which integrations run
// while it does not: all of them, the others at once, or the others once the user picks them.

import { WHEN_SPOOLMAN_DOWN } from '../../core/choice.mjs'
import { CONSOLE_MARK } from '../../core/console-mark.mjs'
import { spoolman } from './index.mjs'

const STATUS_PATH = 'server/spoolman/status'
const STATUS_POLL_MS = 10000

export function newSpoolmanLink (vue) {
  return vue.observable({ isDown: false, othersPicked: false })
}

export function integrationsInUse (integrations, spoolmanLink, whenDown) {
  if (!spoolmanLink.isDown || whenDown === WHEN_SPOOLMAN_DOWN.nothing) return integrations
  if (whenDown === WHEN_SPOOLMAN_DOWN.warn && !spoolmanLink.othersPicked) return integrations
  return integrations.filter(integration => !isSpoolman(integration))
}

export function asksAboutSpoolman (integrations, spoolmanLink, whenDown) {
  if (!spoolmanLink.isDown || spoolmanLink.othersPicked) return false
  return whenDown === WHEN_SPOOLMAN_DOWN.warn && integrations.some(isSpoolman)
}

export function isSpoolman (integration) {
  return integration.id === spoolman.id
}

// Asks now and every STATUS_POLL_MS while isWatched says Spoolman is in use; returns the stop
// function.
export function watchSpoolman (api, spoolmanLink, isWatched) {
  const statusWatch = { read: new AbortController(), pollTimer: null }
  const askStatus = askSpoolmanStatus.bind(null, api, spoolmanLink, isWatched, statusWatch)
  askStatus()
  statusWatch.pollTimer = setInterval(askStatus, STATUS_POLL_MS)
  return stopWatchingSpoolman.bind(null, statusWatch)
}

// A new ask drops the answer still coming for the one before, so a late answer never overwrites a
// newer one. Only Moonraker's answer moves the link: with no answer at all the UI has lost Moonraker
// itself, which it shows on its own, so the last answer stands.
function askSpoolmanStatus (api, spoolmanLink, isWatched, statusWatch) {
  statusWatch.read.abort()
  if (!isWatched()) return
  const read = new AbortController()
  statusWatch.read = read
  api.moonrakerFetch(STATUS_PATH, { signal: read.signal })
    .then(statusOfResponse)
    .then(status => keepSpoolmanAnswer(spoolmanLink, read.signal, status?.result?.spoolman_connected === true))
    .catch(warnUnlessDropped.bind(null, read.signal))
}

function warnUnlessDropped (signal, error) {
  if (signal.aborted) return
  console.warn(`${CONSOLE_MARK} Spoolman status read failed`, error)
}

// A Moonraker with no Spoolman set up answers 404: Spoolman cannot answer through it either.
function statusOfResponse (response) {
  return response.ok ? response.json() : null
}

// Spoolman back up asks again the next time it goes down.
function keepSpoolmanAnswer (spoolmanLink, signal, isConnected) {
  if (signal.aborted) return
  spoolmanLink.isDown = !isConnected
  if (isConnected) spoolmanLink.othersPicked = false
}

function stopWatchingSpoolman (statusWatch) {
  clearInterval(statusWatch.pollTimer)
  statusWatch.read.abort()
}
