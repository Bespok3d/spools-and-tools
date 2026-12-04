// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Where a U1 tool's filament is: in the nozzle, ready at the extruder, or out.

// The feeder's channel states that mean the filament reaches the nozzle, an unload not yet pulling
// it back included.
const FEED_STATES_AT_THE_NOZZLE = new Set([
  'load_extruding', 'load_flushing', 'load_finish',
  'manual_sta_extruding', 'manual_sta_extrude_finish', 'manual_sta_flushing',
  'manual_sta_flush_finish', 'manual_sta_finish',
  'unload_prepare', 'unload_homing', 'unload_picking', 'unload_heating', 'unload_heat_finish'
])
// A failed load or unload can stop with the filament anywhere, so the toolhead sensor decides.
const FEED_STATE_FAILED_SUFFIX = '_fail'
// An unload leaves the filament tip inside the toolhead sensor, so only the feeder tells an
// unloaded tool from a loaded one. Any other state (a preload, filament pushed in by hand) leaves it
// to the sensor: a preload stops short of it.
const FEED_STATE_UNLOADED = 'unload_finish'
// The left feeder serves the first two tools, the right one the last two.
const FEEDER_OF_TOOL = Object.freeze(['filament_feed left', 'filament_feed left', 'filament_feed right', 'filament_feed right'])

export function u1Filament (printer, index) {
  if (nozzleHoldsFilament(printer, index)) return 'loaded'
  return spoolIsIn(printer, index) ? 'ready' : 'empty'
}

function nozzleHoldsFilament (printer, index) {
  const feederVerdict = feederSaysLoaded(feedChannel(printer, index))
  if (feederVerdict !== null) return feederVerdict
  const detected = printer[`filament_motion_sensor e${index}_filament`]?.filament_detected
  return typeof detected === 'boolean' ? detected : spoolIsIn(printer, index)
}

export function spoolIsIn (printer, index) {
  return printer.print_task_config?.filament_exist?.[index] === true
}

function feedChannel (printer, index) {
  return printer[FEEDER_OF_TOOL[index]]?.[`extruder${index}`] ?? null
}

// Null when the feeder's own state does not settle it, and the toolhead sensor decides.
export function feederSaysLoaded (channel) {
  if (!feederKnowsTheNozzle(channel)) return null
  if (FEED_STATES_AT_THE_NOZZLE.has(channel.channel_state)) return true
  return channel.channel_state === FEED_STATE_UNLOADED ? false : null
}

// A missing feeder module or auto feed turned off leaves filament fed by hand out of the feeder's
// states, and the feeder publishes its channels either way.
function feederKnowsTheNozzle (channel) {
  if (!channel?.module_exist || channel.disable_auto) return false
  return !String(channel.channel_state ?? '').endsWith(FEED_STATE_FAILED_SUFFIX)
}
