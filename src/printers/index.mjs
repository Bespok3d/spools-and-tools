// SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
// The printer modules, most specific first: the first one that detects its printer runs.

import { generic } from './generic.mjs'
import { snapmakerU1 } from './snapmaker-u1/index.mjs'

export const PRINTER_MODULES = Object.freeze([snapmakerU1, generic])
