// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// What is left on a spool, as Spoolman reports it.

// Under this much left, the card's top stripe turns to the theme's error colour.
const LOW_SPOOL_GRAMS = 150
// A spool whose full weight nobody recorded is drawn against a common 1 kg spool.
const DEFAULT_SPOOL_GRAMS = 1000

// Spoolman knows what is left on a spool only when its filament carries a weight, and lets it go
// under zero.
export function isWeighed (spool) {
  return typeof spool?.remaining_weight === 'number'
}

export function gramsLeft (spool) {
  if (!isWeighed(spool)) return null
  return `${Math.max(0, Math.round(spool.remaining_weight))} g left`
}

// Spoolman lets what is left go under zero, and a spool may be heavier than its filament's weight.
export function barWidth (spool) {
  const fullWeight = spool.initial_weight || spool.filament?.weight || DEFAULT_SPOOL_GRAMS
  const share = Math.min(100, Math.max(0, (spool.remaining_weight / fullWeight) * 100))
  return `${share}%`
}

export function isLow (spool) {
  return spool.remaining_weight < LOW_SPOOL_GRAMS
}
