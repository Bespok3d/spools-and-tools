// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Whether the spool loaded in a tool is the one taken out, by its tag and its Spoolman link.

import { test } from 'node:test'
import assert from 'node:assert/strict'

import { rememberedMarks, spoolMarks, spoolVerdict } from '../../src/core/spool-change.mjs'

const GOLD_TAG = { name: 'Zyoro PLA Silk', material: 'PLA', colours: ['#d3af37'] }
const RAINBOW_TAG = { name: 'eSun PLA Rainbow', material: 'PLA', colours: ['#ff0000', '#00ff00'] }

test('a spool is marked by its tag and its Spoolman spool', () => {
  assert.deepEqual(spoolMarks({ tag: GOLD_TAG }, 7), { spoolId: 7, tagMark: 'Zyoro PLA Silk PLA #d3af37' })
  assert.deepEqual(spoolMarks({ tag: null }, undefined), { spoolId: null, tagMark: null })
})

test('another tag or another Spoolman spool is another spool', () => {
  assert.equal(spoolVerdict(spoolMarks({ tag: GOLD_TAG }, null), spoolMarks({ tag: RAINBOW_TAG }, null)), 'another')
  assert.equal(spoolVerdict(spoolMarks({ tag: null }, 3), spoolMarks({ tag: null }, 4)), 'another')
})

test('the same tag is the same spool', () => {
  assert.equal(spoolVerdict(spoolMarks({ tag: GOLD_TAG }, 3), spoolMarks({ tag: GOLD_TAG }, null)), 'same')
})

test('a mark known on one side only tells nothing', () => {
  assert.equal(spoolVerdict(spoolMarks({ tag: GOLD_TAG }, null), spoolMarks({ tag: null }, 4)), 'unknown')
  assert.equal(spoolVerdict(undefined, spoolMarks({ tag: GOLD_TAG }, 4)), 'unknown')
})

test('a mark seen once stays while the filament is in, and a mark read late joins it', () => {
  const seenMarks = rememberedMarks(undefined, spoolMarks({ tag: null }, 4))
  assert.deepEqual(rememberedMarks(seenMarks, spoolMarks({ tag: GOLD_TAG }, null)), { spoolId: 4, tagMark: 'Zyoro PLA Silk PLA #d3af37' })
})
