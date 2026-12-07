// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// The buttons at the foot of a tool card: attach or detach, load or unload, and the spool tag menu.

import { picksSeveral } from '../core/filament-pick.mjs'
import { toolActionsOf } from '../core/spool-integrations.mjs'
import { attachCommand, filamentCommands } from '../core/tool-commands.mjs'
import { filamentClick, isPicked } from './filament-pick.mjs'
import { runOffReason } from './filament-run.mjs'
import { toggleTagMenu } from './tag-menu.mjs'
import { dividerColour, iconButton, neutralColour, sendGcode, tileApi } from './widgets.mjs'

const COMMAND_ICONS = Object.freeze({ Attach: 'plugZap', Detach: 'unplug', Load: 'arrowDownToLine', Unload: 'arrowUpFromLine' })
// Narrow cards shrink their footer buttons instead of pushing the last one out of the card.
const FOOTER_BUTTON_STYLE = Object.freeze({ flex: '0 1 32px', minWidth: 0, height: 'auto', aspectRatio: '1' })

export function cardFooter (createElement, panel, setup, tool) {
  return createElement('div', {
    class: 'd-flex align-center',
    style: { marginTop: 'auto', padding: '4px', borderTop: `1px solid ${dividerColour(panel)}`, borderRadius: '0 0 3px 3px', background: neutralColour(panel, 0.03) }
  }, [
    attachButton(createElement, panel, attachCommand(tileApi(panel).printer, setup.printerModule, tool), tool),
    ...filamentCommands(tileApi(panel).printer, setup.printerModule, tool).map(command => filamentButton(createElement, panel, setup, command, tool)),
    ...tagControls(createElement, panel, setup, tool)
  ])
}

function attachButton (createElement, panel, command, tool) {
  if (!command) return createElement()
  return commandButton(createElement, panel, command, { tint: tool.attached ? 'primary' : null, onClick: () => sendGcode(tileApi(panel), command.script) })
}

// A Cmd or Ctrl click picks the tool for Load or Unload on several tools, and marks its button.
// Both stay off while a run on several tools goes.
function filamentButton (createElement, panel, setup, command, tool) {
  const isOn = picksSeveral(setup.printerModule) ? isPicked(panel, command.label, tool.name) : undefined
  const offReason = command.offReason || runOffReason(panel)
  return commandButton(createElement, panel, command, { isOn, offReason, onClick: event => filamentClick(panel, tool, command, event) })
}

function commandButton (createElement, panel, command, look) {
  return iconButton(createElement, panel, {
    label: command.label,
    icon: COMMAND_ICONS[command.label],
    offReason: command.offReason,
    style: FOOTER_BUTTON_STYLE,
    ...look
  })
}

function tagControls (createElement, panel, setup, tool) {
  if (toolActionsOf(setup.integrations, tileApi(panel).printer).length === 0) return []
  const tagRead = Boolean(tool.tag)
  return [iconButton(createElement, panel, {
    label: 'Spool tag',
    hint: tagRead ? 'Spool tag read' : 'No tag read',
    icon: 'nfc',
    tint: tagRead ? 'primary' : 'muted',
    isOn: panel.tagMenu?.toolName === tool.name,
    style: { ...FOOTER_BUTTON_STYLE, marginLeft: 'auto' },
    onClick: event => toggleTagMenu(panel, tool, event)
  })]
}
