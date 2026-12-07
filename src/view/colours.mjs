// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// A spool's colours, from the tag its tool read and from Spoolman, and how they are painted.

// Spoolman keeps a colour as six hex digits, or eight with transparency; a tag gives six.
const HEX_COLOUR = /^#?([0-9a-f]{6}|[0-9a-f]{8})$/i

function hexColours (colours) {
  return colours.filter(colour => HEX_COLOUR.test(String(colour))).map(colour => `#${String(colour).replace('#', '').toLowerCase()}`)
}

// A multi colour spool carries several colours, in Spoolman and on its tag, and maybe none in the
// single colour. Whichever record names more colours is drawn, so one source never flattens a
// multi colour spool; a tie keeps Spoolman's.
export function spoolColours (tool, spool) {
  const coloursOnTag = hexColours(tool.tag?.colours ?? [])
  const coloursInSpoolman = spoolmanColours(spool)
  return coloursOnTag.length > coloursInSpoolman.length ? coloursOnTag : coloursInSpoolman
}

// Matching a spool to a sliced colour weighs every colour it is known by: the tag and Spoolman may
// each name it differently, and either may be the one the slicer wrote.
export function spoolMatchColours (tool, spool) {
  return [...hexColours(tool.tag?.colours ?? []), ...spoolmanColours(spool)]
}

// Both UIs keep Spoolman's own spool record: one colour in color_hex, or several in
// multi_color_hexes as one comma separated text. Only Fluidd's getters add a colors list, so the
// record itself is read.
function spoolmanColours (spool) {
  const filament = spool?.filament ?? {}
  if (filament.multi_color_hexes) return hexColours(filament.multi_color_hexes.split(',').map(hexColour => hexColour.trim()))
  return hexColours(filament.color_hex ? [filament.color_hex] : [])
}

// Two positions per colour give hard stripes instead of a blend between colours.
export function stripeBackground (colours) {
  if (colours.length === 1) return colours[0]
  const stripeWidth = 100 / colours.length
  const stops = colours.map((colour, position) => `${colour} ${position * stripeWidth}% ${(position + 1) * stripeWidth}%`)
  return `linear-gradient(90deg, ${stops.join(', ')})`
}
