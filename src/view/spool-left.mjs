// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// The spool each tool holds and the one it last let go, known by their marks, so a load can tell
// a new spool from the same one put back. A tag read after the load still settles a load kept
// as a reseat: another spool turns it into the swap it was.

import { rememberedMarks, spoolMarks, spoolVerdict } from '../core/spool-change.mjs'
import { spoolIdOf } from '../core/spool-integrations.mjs'
import { tileApi } from './widgets.mjs'

export function toolSpoolMarks (panel, setup) {
  const printer = tileApi(panel).printer
  const loadedTools = setup.tools.filter(tool => tool.filament !== 'empty')
  return Object.fromEntries(loadedTools.map(tool => [tool.name, spoolMarks(tool, spoolIdOf(setup.integrations, printer, tool))]))
}

export function onSpoolMarks (panel, marksNow) {
  rememberSpools(panel, marksNow)
  settleAwaitingLoads(panel)
}

// A tool that reads empty keeps its marks here until the filament watch moves them to the spool left.
function rememberSpools (panel, marksNow) {
  const remembered = Object.entries(marksNow).map(([toolName, marks]) => [toolName, rememberedMarks(panel.spoolsSeen[toolName], marks)])
  panel.spoolsSeen = { ...panel.spoolsSeen, ...Object.fromEntries(remembered) }
}

export function keepSpoolsLeft (panel, emptiedTools) {
  if (emptiedTools.length === 0) return
  panel.spoolsLeft = { ...panel.spoolsLeft, ...Object.fromEntries(emptiedTools.map(toolName => [toolName, panel.spoolsSeen[toolName] ?? null])) }
  panel.spoolsSeen = withoutTools(panel.spoolsSeen, emptiedTools)
  panel.loadsAwaitingSpool = withoutTools(panel.loadsAwaitingSpool, emptiedTools)
}

export function spoolVerdictOf (panel, toolName) {
  return spoolVerdict(panel.spoolsLeft[toolName], panel.spoolsSeen[toolName] ?? {})
}

// A play changed since the load, by a tool change or a newer load, already holds a newer answer.
function settleAwaitingLoads (panel) {
  const settledTools = Object.keys(panel.loadsAwaitingSpool).filter(toolName => spoolVerdictOf(panel, toolName) !== 'unknown')
  if (settledTools.length === 0) return
  const swappedTools = settledTools.filter(toolName => isUntouchedSwap(panel, toolName))
  panel.play = { ...panel.play, ...Object.fromEntries(swappedTools.map(toolName => [toolName, panel.loadsAwaitingSpool[toolName].swap])) }
  panel.loadsAwaitingSpool = withoutTools(panel.loadsAwaitingSpool, settledTools)
}

function isUntouchedSwap (panel, toolName) {
  return spoolVerdictOf(panel, toolName) === 'another' && panel.play[toolName] === panel.loadsAwaitingSpool[toolName].kept
}

function withoutTools (byTool, toolNames) {
  return Object.fromEntries(Object.entries(byTool).filter(([toolName]) => !toolNames.includes(toolName)))
}
