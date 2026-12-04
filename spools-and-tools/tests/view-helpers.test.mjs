// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// The pure parts of the panel's look: colours, names, weights, the swatch label and the menu place.

import { test } from 'node:test'
import assert from 'node:assert/strict'

import { spoolAddedMessage } from '../../src/view/add-spool.mjs'
import { APP_ROOT_LAYER, appRootOf } from '../../src/view/app-root-layer.mjs'
import { spoolColours, stripeBackground } from '../../src/view/colours.mjs'
import { filamentDisplayName, shownMaterial, spoolLabel, spoolPage, spoolmanName, tidyFilamentName } from '../../src/view/spool-name.mjs'
import { barWidth, gramsLeft, isLow } from '../../src/view/spool-weight.mjs'
import { refreshSpoolList } from '../../src/view/spools.mjs'
import { colourLuminance, colourOverCard, labelFontSize, materialLines, swatchLabelColour, swatchLabelLook } from '../../src/view/swatch.mjs'
import { menuPlace } from '../../src/view/tag-menu.mjs'
import { columnsPerRow, weightStripeColour } from '../../src/view/tool-card.mjs'
import { NO_ANSWER, errorText, neutralColour } from '../../src/view/widgets.mjs'

const UNTAGGED_TOOL = { tag: null }

function spoolOf (filament, fields) {
  return { id: 3, filament, ...fields }
}

test('the tag colours win only when they list more colours than Spoolman', () => {
  const twoOnTag = { tag: { colours: ['#FF0000', '#00ff00'] } }
  assert.deepEqual(spoolColours(twoOnTag, spoolOf({ color_hex: '0000FF' })), ['#ff0000', '#00ff00'])
  assert.deepEqual(spoolColours({ tag: { colours: ['#ff0000'] } }, spoolOf({ color_hex: '0000FF' })), ['#0000ff'])
})

test('Spoolman multi colours come before its single colour; bad hex is dropped', () => {
  assert.deepEqual(spoolColours(UNTAGGED_TOOL, spoolOf({ multi_color_hexes: 'AA0000,zz,00BB00CC', color_hex: '0000FF' })), ['#aa0000', '#00bb00cc'])
  assert.deepEqual(spoolColours(UNTAGGED_TOOL, undefined), [])
  assert.deepEqual(spoolColours(UNTAGGED_TOOL, spoolOf({ multi_color_hexes: 'AA0000, 00BB00' })), ['#aa0000', '#00bb00'])
})

test('one colour paints plain, more paint stripes', () => {
  assert.equal(stripeBackground(['#ff0000']), '#ff0000')
  assert.equal(stripeBackground(['#ff0000', '#00ff00']), 'linear-gradient(90deg, #ff0000 0% 50%, #00ff00 50% 100%)')
})

test('the shown name is Spoolman first, then the tag, then nothing', () => {
  assert.equal(filamentDisplayName({ tag: { name: 'Tag PLA' } }, spoolOf({ name: 'Red', vendor: { name: 'Acme' } })), 'Acme Red')
  assert.equal(filamentDisplayName({ tag: { name: 'Tag PLA' } }, undefined), 'Tag PLA')
  assert.equal(filamentDisplayName(UNTAGGED_TOOL, undefined), '')
  assert.equal(spoolmanName(undefined), '')
})

test('the vendor is put in front unless the name already starts with it', () => {
  assert.equal(spoolmanName(spoolOf({ name: 'acme Red', vendor: { name: 'Acme' } })), 'acme Red')
  assert.equal(spoolmanName(spoolOf({ name: 'Red' })), 'Red')
})

test('a Spoolman spool shows its own name, never the tag on the tool', () => {
  assert.equal(filamentDisplayName({ tag: { name: 'Generic PETG' } }, spoolOf({ name: 'PLA-Basic', material: 'PLA' })), '')
})

test('a Spoolman spool shows its own material, never the tag on the tool', () => {
  const taggedTool = { tag: { material: 'PETG' } }
  assert.equal(shownMaterial(taggedTool, spoolOf({ material: 'PLA' })), 'PLA')
  assert.equal(shownMaterial(taggedTool, spoolOf({})), undefined)
  assert.equal(shownMaterial(taggedTool, undefined), 'PETG')
})

test('a filament name loses its Basic prefix and separator dashes, not in-word dashes', () => {
  assert.equal(tidyFilamentName('PLA-Basic Jade White', 'PLA'), 'Jade White')
  assert.equal(tidyFilamentName('PLA-Basicly Red', 'PLA'), 'PLA-Basicly Red')
  assert.equal(tidyFilamentName('Silk - Gold  Dual-Colour -> Red', null), 'Silk Gold Dual-Colour -> Red')
})

test('the spool page needs an address and an id', () => {
  assert.equal(spoolPage('http://spoolman.test:7912/', 4), 'http://spoolman.test:7912/spool/show/4')
  assert.equal(spoolPage(undefined, 4), null)
  assert.equal(spoolPage('http://spoolman.test', null), null)
})

test('a spool list line names the id, vendor, name and material', () => {
  assert.equal(spoolLabel(spoolOf({ name: 'Red', vendor: { name: 'Acme' }, material: 'PLA' })), '#3 Acme Red (PLA)')
  assert.equal(spoolLabel({ id: 9 }), '#9')
})

test('grams left, the bar width and the low mark', () => {
  assert.equal(gramsLeft({ remaining_weight: 123.6 }), '124 g left')
  assert.equal(gramsLeft({}), null)
  assert.equal(gramsLeft({ remaining_weight: -5 }), '0 g left')
  assert.equal(barWidth({ remaining_weight: 250, initial_weight: 500 }), '50%')
  assert.equal(barWidth({ remaining_weight: 250, filament: { weight: 250 } }), '100%')
  assert.equal(barWidth({ remaining_weight: 2000 }), '100%')
  assert.equal(barWidth({ remaining_weight: -5 }), '0%')
  assert.equal(isLow({ remaining_weight: 149 }), true)
  assert.equal(isLow({ remaining_weight: 150 }), false)
})

test('the material label breaks after each dash and shrinks when long', () => {
  assert.deepEqual(materialLines('PLA-CF'), ['PLA-', 'CF'])
  assert.equal(labelFontSize(['PLA']), '11px')
  assert.equal(labelFontSize(['PETG-']), '9px')
  assert.equal(labelFontSize(['PLA-HS']), '8px')
})

test('the label reads dark on a light swatch, light on a dark one, boxed on stripes', () => {
  assert.equal(swatchLabelColour('#ffffff'), '#000000cc')
  assert.equal(swatchLabelColour('#000000'), '#ffffffee')
  assert.equal(colourLuminance('#000000'), 0)
  assert.deepEqual(swatchLabelLook(['#000000']), { color: '#ffffffee' })
  assert.equal(swatchLabelLook(['#000000', '#ffffff']).color, 'oklch(1 0 0)')
  assert.deepEqual(swatchLabelLook([]), {})
})

test('a mid grey swatch gets the dark label, which has more contrast on it', () => {
  assert.equal(swatchLabelColour('#999999', true), '#000000cc')
})

test('a see-through swatch is judged by the card showing through it', () => {
  assert.equal(colourOverCard('#ff000080', true), '#800000')
  assert.equal(colourOverCard('#ff0000', true), '#ff0000')
  assert.equal(swatchLabelColour('#ffffff00', true), '#ffffffee')
  assert.equal(swatchLabelColour('#ffffff00', false), '#000000cc')
})

test('a UI with no Spoolman fetches no spool list', async () => {
  const refreshCalls = []
  const view = { $options: { spoolsAndTools: { api: { spoolman: { installed: false, refresh: () => refreshCalls.push('refresh') } } } } }
  await refreshSpoolList(view)
  assert.deepEqual(refreshCalls, [])
})

test('the tag menu opens below the card when it fits, above when there is more room', () => {
  const buttonBox = { right: 300 }
  assert.deepEqual(menuPlace({ top: 20, bottom: 140 }, buttonBox, 1000, 800), { left: '92px', width: '208px', top: '144px', maxHeight: '648px' })
  assert.deepEqual(menuPlace({ top: 600, bottom: 700 }, buttonBox, 1000, 800), { left: '92px', width: '208px', bottom: '204px', maxHeight: '588px' })
})

test('the tag menu stays inside a narrow window', () => {
  assert.deepEqual(menuPlace({ top: 20, bottom: 140 }, { right: 100 }, 200, 800), { left: '8px', width: '184px', top: '144px', maxHeight: '648px' })
})

test('a card taller than the window leaves the tag menu no room, never a negative height', () => {
  assert.equal(menuPlace({ top: 2, bottom: 798 }, { right: 300 }, 1000, 800).maxHeight, '0px')
})

test('rows of four, or of six when four leaves a gap', () => {
  assert.deepEqual([1, 4, 5, 6, 8].map(columnsPerRow), [4, 4, 6, 6, 4])
})

test('a spool with no weight gets the longer message', () => {
  assert.equal(spoolAddedMessage({ remaining_weight: 900 }), 'Spool added')
  assert.equal(spoolAddedMessage(undefined), 'Spool added')
  assert.match(spoolAddedMessage({ remaining_weight: null }), /has no weight in Spoolman/)
})

test('dialogs go to the Vuetify app root, or the body when there is none', () => {
  const appRoot = { id: 'app' }
  const body = { id: 'body' }
  assert.equal(appRootOf({ querySelector: selector => (selector === '[data-app]' ? appRoot : null), body }), appRoot)
  assert.equal(appRootOf({ querySelector: () => null, body }), body)
})

test('the layer moves its dialog to the app root once mounted, and takes it away when destroyed', () => {
  const appRootChildren = []
  const dialog = { remove: () => appRootChildren.splice(appRootChildren.indexOf(dialog), 1) }
  const page = { querySelector: () => ({ appendChild: child => appRootChildren.push(child) }) }
  const layer = { $el: { firstElementChild: dialog, ownerDocument: page } }
  APP_ROOT_LAYER.mounted.call(layer)
  assert.deepEqual(appRootChildren, [dialog])
  APP_ROOT_LAYER.beforeDestroy.call(layer)
  assert.deepEqual(appRootChildren, [])
})

test('a socket error shows its message, or that the printer did not answer', () => {
  assert.equal(errorText({ code: 400, message: 'Unknown command' }), 'Unknown command')
  assert.equal(errorText(undefined), NO_ANSWER)
  assert.equal(errorText('closed'), 'closed')
})

test('the top stripe is red when the spool runs low, blue when enough is left, grey with no weight', () => {
  const panel = { $vuetify: { theme: { dark: true } } }
  assert.equal(weightStripeColour(panel, { remaining_weight: 149 }), 'var(--v-error-base)')
  assert.equal(weightStripeColour(panel, { remaining_weight: 150 }), 'var(--v-primary-base)')
  assert.equal(weightStripeColour(panel, undefined), neutralColour(panel, 0.2))
})
