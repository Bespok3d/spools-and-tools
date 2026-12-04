// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// How a spool is named on its card and in the spool list, and where its Spoolman page is.

// A Spoolman spool's name and material come from that spool alone, so a card never mixes them with
// the tag of another spool.
export function filamentDisplayName (tool, spool) {
  return spool ? spoolmanName(spool) : (tool.tag?.name ?? '')
}

export function shownMaterial (tool, spool) {
  return spool ? spool.filament?.material : tool.tag?.material
}

// The vendor and the filament's name, as Spoolman lists them less the material: the swatch shows
// that. A vendor the name already starts with is not said twice.
export function spoolmanName (spool) {
  if (!spool) return ''
  const filament = spool.filament ?? {}
  const vendor = filament.vendor?.name?.trim() ?? ''
  const name = tidyFilamentName(filament.name ?? '', filament.material)
  if (!vendor || name.toLowerCase().startsWith(vendor.toLowerCase())) return name
  return `${vendor} ${name}`.trim()
}

// Spoolman names are typed by hand: "PLA-Basic Light Blue", "StoneFil - Granite", "Snapspeed-  Brown".
// A leading "<material>-Basic" says only the material, and a dash between words is a separator, so
// both go. A dash inside a word (PA612-CF15) or in an arrow (White -> blue) stays.
export function tidyFilamentName (name, material) {
  return withoutBasicPrefix(name, material)
    .replace(/\s*-(?!>)\s+|\s+-(?!>)\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function withoutBasicPrefix (name, material) {
  if (!material) return name
  const prefix = `${material}-Basic`
  const startsWithPrefix = name.slice(0, prefix.length).toLowerCase() === prefix.toLowerCase()
  if (!startsWithPrefix || /\S/.test(name.charAt(prefix.length))) return name
  return name.slice(prefix.length)
}

export function spoolPage (address, spoolId) {
  if (!address || spoolId == null) return null
  return `${address.replace(/\/$/, '')}/spool/show/${spoolId}`
}

export function spoolLabel (spool) {
  const filament = spool.filament ?? {}
  const words = [filament.vendor?.name, filament.name].filter(Boolean).join(' ')
  const material = filament.material ? ` (${filament.material})` : ''
  return `#${spool.id} ${words}${material}`.trim()
}
