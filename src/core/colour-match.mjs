// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// How near a spool's colour is to a colour the slicer gave. The tag, Spoolman and the slicer seldom
// write the same digits for the same filament, so the nearest colour wins, never an exact match nor
// a threshold. Nearness is measured in OKLab, where equal steps look equally different to the eye
// (the space and its matrices: https://bottosson.github.io/posts/oklab/).

const HEX_DIGITS_PER_CHANNEL = 2
const RED_GREEN_BLUE_STARTS = [1, 3, 5]
const CHANNEL_MAX = 255
const SRGB_LINEAR_KNEE = 0.04045
const SRGB_LINEAR_SLOPE = 12.92
const SRGB_OFFSET = 0.055
const SRGB_GAMMA = 2.4
const LINEAR_RGB_TO_CONES = [
  [0.4122214708, 0.5363325363, 0.0514459929],
  [0.2119034982, 0.6806995451, 0.1073969566],
  [0.0883024619, 0.2817188376, 0.6299787005]
]
const CONES_TO_OKLAB = [
  [0.2104542553, 0.7936177850, -0.0040720468],
  [1.9779984951, -2.4285922050, 0.4505937099],
  [0.0259040371, 0.7827717662, -0.8086757660]
]

// A colour is '#rrggbb', a spool's maybe with transparency after; only the six digits are seen.
export function colourDistance (spoolColour, slicedColour) {
  const spoolLab = oklab(spoolColour)
  const slicedLab = oklab(slicedColour)
  return Math.hypot(...spoolLab.map((spoolAxis, axis) => spoolAxis - slicedLab[axis]))
}

// A spool of several colours is as near as its nearest one.
export function spoolDistance (spoolColours, slicedColour) {
  return Math.min(...spoolColours.map(spoolColour => colourDistance(spoolColour, slicedColour)))
}

// The spool is in a print tool's colour when each is the other's nearest: of the file's colours,
// that one is the nearest to the spool, and of the spools loaded, this one is the nearest to it.
// The loaded spools still tell a file of one colour, which leaves the file nothing to compare.
export function spoolIsSlicedColour (spoolColours, slicedColour, fileColours, loadedSpoolsColours) {
  if (!slicedColour || spoolColours.length === 0) return false
  const distance = spoolDistance(spoolColours, slicedColour)
  const nearestFileColour = Math.min(...fileColours.filter(Boolean).map(fileColour => spoolDistance(spoolColours, fileColour)))
  const nearestSpool = Math.min(...loadedSpoolsColours.filter(colours => colours.length > 0).map(colours => spoolDistance(colours, slicedColour)))
  return distance === nearestFileColour && distance === nearestSpool
}

function oklab (hexColour) {
  const linearRgb = RED_GREEN_BLUE_STARTS.map(start => linearChannel(parseInt(hexColour.slice(start, start + HEX_DIGITS_PER_CHANNEL), 16) / CHANNEL_MAX))
  const cones = timesMatrix(LINEAR_RGB_TO_CONES, linearRgb).map(Math.cbrt)
  return timesMatrix(CONES_TO_OKLAB, cones)
}

function linearChannel (channel) {
  if (channel <= SRGB_LINEAR_KNEE) return channel / SRGB_LINEAR_SLOPE
  return ((channel + SRGB_OFFSET) / (1 + SRGB_OFFSET)) ** SRGB_GAMMA
}

function timesMatrix (matrix, vector) {
  return matrix.map(row => row.reduce((sum, weight, column) => sum + weight * vector[column], 0))
}
