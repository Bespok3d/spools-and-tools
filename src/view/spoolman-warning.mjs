// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// The warning above the tool cards while Spoolman does not answer, with the button that leaves it
// for the other spool sources: the tags the printer reads.

import { asksToLeaveSpoolman } from '../setup.mjs'
import { textButton, themeClass, tileApi, tileSpoolmanLink } from './widgets.mjs'

export const SPOOLMAN_DOWN = 'Spoolman does not answer.'
export const USE_OTHER_SOURCES = 'Use the other sources'

export function spoolmanWarning (createElement, panel) {
  const spoolmanLink = tileSpoolmanLink(panel)
  if (!asksToLeaveSpoolman(tileApi(panel), spoolmanLink)) return createElement()
  return createElement('div', {
    class: ['v-alert v-sheet v-alert--outlined v-alert--dense warning--text', themeClass(panel)],
    style: { margin: '12px 12px 0' },
    attrs: { role: 'alert' }
  }, [
    createElement('div', { class: 'v-alert__wrapper d-flex align-center justify-space-between', style: { gap: '8px' } }, [
      createElement('div', { class: 'v-alert__content' }, SPOOLMAN_DOWN),
      textButton(createElement, panel, { label: USE_OTHER_SOURCES, tint: 'primary', onClick: () => pickOtherSources(spoolmanLink) })
    ])
  ])
}

function pickOtherSources (spoolmanLink) {
  spoolmanLink.othersPicked = true
}
