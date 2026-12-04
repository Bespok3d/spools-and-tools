// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Whether Spoolman answers, and which integrations run while it does not, for each config choice.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate as settled } from 'node:timers/promises'

import { whenSpoolmanDown } from '../../src/core/choice.mjs'
import { asksAboutSpoolman, integrationsInUse, watchSpoolman } from '../../src/integrations/spoolman/reachability.mjs'
import { spoolman } from '../../src/integrations/spoolman/index.mjs'

const RFID_SOURCE = { id: 'rfid' }
const BOTH_SOURCES = [spoolman, RFID_SOURCE]

function spoolmanLinkOf (fields) {
  return { isDown: false, othersPicked: false, ...fields }
}

function statusAnswer (isConnected) {
  return { ok: true, json: () => Promise.resolve({ result: { spoolman_connected: isConnected } }) }
}

function fetchAnswering (answer) {
  const askedPaths = []
  return { askedPaths, moonrakerFetch: path => { askedPaths.push(path); return answer } }
}

test('warn is the default when the config says nothing', () => {
  assert.equal(whenSpoolmanDown({}), 'warn')
  assert.equal(whenSpoolmanDown({ 'gcode_macro _SPOOLS_AND_TOOLS': { spoolman_unreachable: 'nothing' } }), 'nothing')
})

test('a config value the setting does not offer falls back to warn', () => {
  assert.equal(whenSpoolmanDown({ 'gcode_macro _SPOOLS_AND_TOOLS': { spoolman_unreachable: 'Warn' } }), 'warn')
  assert.equal(whenSpoolmanDown({ 'gcode_macro _SPOOLS_AND_TOOLS': { spoolman_unreachable: '' } }), 'warn')
})

test('Spoolman runs while it answers, whatever the config picks', () => {
  assert.deepEqual(integrationsInUse(BOTH_SOURCES, spoolmanLinkOf({}), 'try-others'), BOTH_SOURCES)
  assert.equal(asksAboutSpoolman(BOTH_SOURCES, spoolmanLinkOf({}), 'warn'), false)
})

test('Spoolman down: warn keeps it and asks, until the user picks the other sources', () => {
  const down = spoolmanLinkOf({ isDown: true })
  assert.deepEqual(integrationsInUse(BOTH_SOURCES, down, 'warn'), BOTH_SOURCES)
  assert.equal(asksAboutSpoolman(BOTH_SOURCES, down, 'warn'), true)
  const picked = spoolmanLinkOf({ isDown: true, othersPicked: true })
  assert.deepEqual(integrationsInUse(BOTH_SOURCES, picked, 'warn'), [RFID_SOURCE])
  assert.equal(asksAboutSpoolman(BOTH_SOURCES, picked, 'warn'), false)
})

test('Spoolman down: try-others drops it at once, nothing keeps it, neither asks', () => {
  const down = spoolmanLinkOf({ isDown: true })
  assert.deepEqual(integrationsInUse(BOTH_SOURCES, down, 'try-others'), [RFID_SOURCE])
  assert.deepEqual(integrationsInUse(BOTH_SOURCES, down, 'nothing'), BOTH_SOURCES)
  assert.equal(asksAboutSpoolman(BOTH_SOURCES, down, 'try-others'), false)
  assert.equal(asksAboutSpoolman(BOTH_SOURCES, down, 'nothing'), false)
})

test('no question when Spoolman is not among the integrations', () => {
  assert.equal(asksAboutSpoolman([RFID_SOURCE], spoolmanLinkOf({ isDown: true }), 'warn'), false)
})

test('Moonraker saying Spoolman is not connected marks it down; connected again clears the pick', async () => {
  const link = spoolmanLinkOf({ othersPicked: true })
  const downApi = fetchAnswering(Promise.resolve(statusAnswer(false)))
  const stopDown = watchSpoolman(downApi, link, () => true)
  await settled()
  stopDown()
  assert.deepEqual(downApi.askedPaths, ['server/spoolman/status'])
  assert.equal(link.isDown, true)
  const stopUp = watchSpoolman(fetchAnswering(Promise.resolve(statusAnswer(true))), link, () => true)
  await settled()
  stopUp()
  assert.deepEqual(link, { isDown: false, othersPicked: false })
})

test('a Moonraker with no Spoolman marks it down', async () => {
  const notFound = spoolmanLinkOf({})
  const stop = watchSpoolman(fetchAnswering(Promise.resolve({ ok: false })), notFound, () => true)
  await settled()
  stop()
  assert.equal(notFound.isDown, true)
})

test('no answer from Moonraker at all keeps the last answer, up or down', async () => {
  const wasUp = spoolmanLinkOf({})
  const wasDown = spoolmanLinkOf({ isDown: true, othersPicked: true })
  const stopUp = watchSpoolman(fetchAnswering(Promise.reject(new Error('offline'))), wasUp, () => true)
  const stopDown = watchSpoolman(fetchAnswering(Promise.reject(new Error('offline'))), wasDown, () => true)
  await settled()
  stopUp()
  stopDown()
  assert.deepEqual(wasUp, { isDown: false, othersPicked: false })
  assert.deepEqual(wasDown, { isDown: true, othersPicked: true })
})

test('Spoolman not in use is never asked about, and the user pick stays', async () => {
  const link = spoolmanLinkOf({ isDown: true, othersPicked: true })
  const unusedApi = fetchAnswering(Promise.resolve(statusAnswer(false)))
  const stop = watchSpoolman(unusedApi, link, () => false)
  await settled()
  stop()
  assert.deepEqual(unusedApi.askedPaths, [])
  assert.deepEqual(link, { isDown: true, othersPicked: true })
})

test('an answer that comes after the watch stopped is dropped', async () => {
  const link = spoolmanLinkOf({})
  const lateAnswer = Promise.withResolvers()
  const stop = watchSpoolman(fetchAnswering(lateAnswer.promise), link, () => true)
  stop()
  lateAnswer.resolve(statusAnswer(false))
  await settled()
  assert.equal(link.isDown, false)
})
