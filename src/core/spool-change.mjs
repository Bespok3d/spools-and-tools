// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// Whether the spool loaded in a tool is the one taken out. A spool is known by two marks: the
// Spoolman spool it is linked to, and the tag its tool read. Either may come in after the filament
// does, so only a mark known for both spools can tell them apart.

const SPOOL_MARKS = Object.freeze(['spoolId', 'tagMark'])

export function spoolMarks (tool, spoolId) {
  return { spoolId: spoolId ?? null, tagMark: tagMark(tool.tag) }
}

function tagMark (tag) {
  if (!tag) return null
  return [tag.name, tag.material, ...tag.colours].join(' ')
}

// A mark seen once is kept while the filament is in: the tag and the Spoolman link clear as the
// filament leaves, sometimes before the tool reads empty.
export function rememberedMarks (seenMarks, marksNow) {
  return Object.fromEntries(SPOOL_MARKS.map(mark => [mark, marksNow[mark] ?? seenMarks?.[mark] ?? null]))
}

// 'another' when a mark known for both spools differs, 'same' when every such mark agrees, and
// 'unknown' when no mark is known for both.
export function spoolVerdict (marksLeft, marksNow) {
  const sharedMarks = SPOOL_MARKS.filter(mark => marksLeft?.[mark] != null && marksNow[mark] != null)
  if (sharedMarks.length === 0) return 'unknown'
  return sharedMarks.some(mark => marksLeft[mark] !== marksNow[mark]) ? 'another' : 'same'
}
