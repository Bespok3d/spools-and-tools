# spools-and-tools

[![licence](https://img.shields.io/badge/licence-AGPL--3.0-blue)](LICENSE)
[![release](https://img.shields.io/github/v/release/Bespok3d/spools-and-tools)](https://github.com/Bespok3d/spools-and-tools/releases)
[![version](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2FBespok3d%2Fspools-and-tools%2Fmain%2Fspools-and-tools%2Fmanifest.json&query=%24.version&label=version&color=blue)](spools-and-tools/manifest.json)
![printer](https://img.shields.io/badge/printer-any%20tool%20changer-informational)
![stock firmware](https://img.shields.io/badge/stock%20firmware-no%20flashing-brightgreen)

[Website](https://bespok3d.app/) · [Docs](https://bespok3d.app/docs/) · [Release announcements](https://bespok3d.app/docs/releasA single-plugin Bespok3d repo: a Spools and Tools panel in Fluidd and Mainsail, for any tool
changer. It needs the Bespok3d Fluidd or Mainsail plugin, which loads it.

- `spools-and-tools`: one card per tool, with the attached tool marked, Attach, Detach, Load and
  Unload, the spool on each tool and what is left on it. It works on the Snapmaker U1 and on any
  Klipper tool changer, and uses Spoolman when the UI has it. The print screen maps a print's
  tools to the tools of the printer, and on the Snapmaker U1 a print started from Fluidd, Mainsail
  or the slicer loads its filament itself. It cannot be installed with afc-lite.

What the panel shows and does: [spools-and-tools/doc/README.md](spools-and-tools/doc/README.md).

## Layout

- `src/`: the panel's source. `core/` holds what every printer shares, `printers/` one module per
  printer (`<producer>-<model>[-<variant>]`), `integrations/` one module per integration, `view/`
  the panel itself.
- `spools-and-tools/`: the plugin dir, with its `manifest.json`, `files/`, `doc/` and `tests/`.
- `build/`: made by the build, never edited, not in git.

## Build locally

Needs Node.js 20+. Two steps: the build fills `build/` with the plugin dir, then the shared
`@bespok3d/builder` tool packs it.

```sh
npm install
npm run build
# -> build/spools-and-tools/, the plugin dir with the panel bundled into files/ui-modules/
npm install -g @bespok3d/builder
b3-builder build --source ./build --atom-repo Bespok3d/spools-and-tools
# -> dist/spools-and-tools-<ver>.b3 + dist/spools-and-tools.atom.json
```

Writing a plugin of your own? Start at the plugin documentation:
[Bespok3d/b3-builder/doc](https://github.com/Bespok3d/b3-builder/tree/main/doc).

oc).

## Releasing

Bump a plugin's `manifest.json` `version` and push the tag `plugin-<name>-v<version>` naming that
plugin and that exact number. A push to `main` publishes nothing, and the run is refused if the tag
and the manifest disagree. CI runs the `Bespok3d/b3-builder` Action over the whole repo, which packs
each `.b3`, cuts a release per plugin, assembles this repo's `index.json` sub-list as `Spools and Tools`,
and registers it in `Bespok3d/main-index` (`lists/<repo>.json`). Secrets: `MAIN_INDEX_TOKEN`
(contents:write on main-index) and `REGISTRY_SIGNING_KEY` (the org registry key the `b3-builder`
Action signs each `.b3` and atom with).

## Maintainership

These plugins are published and maintained by the Bespok3d org, and several of them repackage or
build on upstream source material. If you own the source material a plugin is based on and would
rather manage it yourself, you are welcome to contact the org to claim it back. The one condition is
that it stays actively maintained: a claimed plugin left to rot will be reclaimed so users are never
stranded on an abandoned package.

## Licence

Copyright (C) 2026 unlucio and the Bespok3d contributors

This program is free software: you can redistribute it and/or modify it under the terms of the GNU
Affero General Public License as published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without
even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU Affero
General Public License for more details.

You should have received a copy of the GNU Affero General Public License along with this program. If
not, see <https://www.gnu.org/licenses/>. The full text is in [LICENSE](LICENSE).

Bespok3d is a project of the Bespok3d Organisation, which is not a legal entity. Copyright is held by
the individual authors named above.

## Questions and help

Talk about Bespok3d on the [Bespok3d Discord](https://discord.gg/ErHMzNCHrE).
Botspok3d is there: it knows all the docs, answers questions, helps sort issues and reports bugs.
