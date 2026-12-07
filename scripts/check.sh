#!/usr/bin/env bash
# SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
# This plugin's own gate: it must pass from this repo's root, with no sibling repo cloned except
# lib_bespok3d. Exits non-zero on any failure.
set -uo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# The shared gate helpers and the detectors that enforce a workspace-wide rule live in one place.
# See lib_bespok3d/tooling/README.md. This is the only line that knows where they are.
B3D_TOOLING="${B3D_TOOLING:-$REPO_ROOT/lib_bespok3d/tooling}"
# lib_bespok3d is a submodule. A clone made without it leaves an empty directory here, so say what
# is actually wrong instead of letting every check below fail on a missing file.
if [ ! -f "$B3D_TOOLING/gate-lib.sh" ] || [ ! -f "$B3D_TOOLING/release-trigger-detector.mjs" ] || [ ! -f "$B3D_TOOLING/manifest-origin-detector.mjs" ]; then
    echo "The shared gate helpers are missing or older than the checks this gate runs:" >&2
    echo "the lib_bespok3d submodule is not checked out, or is pinned to an older commit." >&2
    echo "Run this once from the repo root, then try again:" >&2
    echo "  git submodule sync --recursive && git submodule update --init --recursive" >&2
    echo "See CONTRIBUTING.md for the full environment setup." >&2
    exit 1
fi

# shellcheck source=/dev/null
. "$B3D_TOOLING/gate-lib.sh"

cd "$REPO_ROOT" || exit 1

# The build needs esbuild from node_modules. Say so up front, the way the submodule check does.
if [ ! -x "$REPO_ROOT/node_modules/.bin/esbuild" ]; then
    echo "esbuild is not installed: run 'npm ci' once from the repo root, then try again." >&2
    echo "See CONTRIBUTING.md for the full environment setup." >&2
    exit 1
fi

PLUGIN_DIR="$REPO_ROOT/spools-and-tools"

echo ""
echo "spools-and-tools gate"

# b3-builder packs build/spools-and-tools, so the build must leave the manifest and the bundled
# ui-plugin there.
build_fills_package_dir() {
    npm run --silent build &&
        [ -f "$REPO_ROOT/build/spools-and-tools/manifest.json" ] &&
        [ -f "$REPO_ROOT/build/spools-and-tools/files/ui-modules/spools-and-tools.mjs" ]
}

b3d_python_tools

# The Python is the Klipper AFC object (files/extras) and its tests, plus the doc image check.
run_check "pytest"  pytest_in_dir "$PLUGIN_DIR" tests
run_check "ruff"    ruff_in_dir "$PLUGIN_DIR" files tests
run_check "ui-plugin tests" node --test "$PLUGIN_DIR"/tests/*.test.mjs
run_check "build fills build/spools-and-tools" build_fills_package_dir

release_trigger_check "$REPO_ROOT"
manifest_origin_check "$REPO_ROOT"
workflow_pinning_check "$REPO_ROOT"
em_dash_check "$REPO_ROOT"
shellcheck_repo "$REPO_ROOT"

gate_summary || exit 1
