# Spools and Tools

A **Spools and Tools** panel in Fluidd and Mainsail, for any tool changer. One card per tool shows
what the tool holds and lets you attach it, park it, and load or unload its filament. It needs the
Bespok3d Fluidd or Mainsail plugin, which loads it.

The AFC panel both UIs carry stays exactly as it is. Spools and Tools adds no Klipper extras and
wraps no print command.

## The panel

One card per tool, in tool order:

- The tool's name, **T0**, **T1** and so on, or the extruder's on a printer that names them,
  **E0**, **E1** on the Snapmaker U1. The attached tool is marked. During a print, the print
  tools the file feeds from this tool come after the name, such as **T3**.
- The spool colour, one stripe per colour on a multi colour spool. Click it to change the spool: it
  opens the UI's own spool dialog for that tool. Off without Spoolman.
- Where the filament is: in the nozzle, ready at the extruder, empty, or not known.
- The filament name, linked to its Spoolman page, and the grams left on the spool when Spoolman
  tracks its weight. A bar in the spool colour shows how full the spool is. The stripe on top of
  the card is blue, or red when less than 150 g is left.
- **Attach** picks the tool up; a click on a parked card does the same. **Detach** parks the
  attached tool. Both are off while printing or paused. **Load** and **Unload** move the filament.
  Both are off while printing and work while paused. Load is off on a tool with no filament.

A button shows only when the printer has a command for it.

In Fluidd the panel shows up on the dashboard by itself. In Mainsail you may need to add it to the
dashboard layout once, like any other panel.

## Printers

The panel finds the printer by itself, or you pick it in the plugin's config (**Printer**).

| Printer | Tools | Attach / Detach | Load / Unload | Filament |
| --- | --- | --- | --- | --- |
| Snapmaker U1 | its four extruders | `PICK_EXTRUDER` / `PARK_EXTRUDER` | `AUTO_FEEDING` | the feeders, then the motion sensors |
| Generic, a printer with more than one extruder | one per extruder | the `T<n>` macro, else `ACTIVATE_EXTRUDER`; no Detach | both `LOAD_FILAMENT` and `UNLOAD_FILAMENT`, on the attached tool only | a filament sensor named after the extruder |

## Integrations

The panel uses every integration the printer has, or the ones you pick in the plugin's config
(**Integrations**).

**Spoolman.** On when the UI has Spoolman set up. The spool on each tool is the `spool_id` of its
`T<n>` macro, the same one the UI's own spool dialog sets.

When Spoolman does not answer, the plugin's config (**When Spoolman does not answer**) picks what
the panel does:

| Setting | The panel |
| --- | --- |
| `warn` (default) | says "Spoolman does not answer." with a **Use the other sources** button, which shows the spool data the printer reads from the tags |
| `try-others` | shows the spool data from the tags at once |
| `nothing` | keeps Spoolman |

Once Spoolman answers again, the panel goes back to it.

With the Bespok3d Spoolman plugin on the printer, more buttons show, because they are its
commands:

- The tile's title bar has **Detect spools**, **Clear active** and **Clear all spools** (it asks
  first).
- Each card has a **Spool tag** button. Its menu has:
  - **Add spool** makes a new Spoolman spool out of the tag on the tool and puts it on the tool. Off
    once the tool's spool is in Spoolman.
  - **Update spool data** asks you to pick a spool, then writes the tag's data onto it.
  - **Link spool** asks you to pick a spool, then ties the tag to it.

## Adding a spool Spoolman does not know

Spoolman can say what is left on a spool only when its filament carries a weight. When it has none,
**Add spool** says so:

![Spool added. Its filament has no weight in Spoolman, so what is left on the spool cannot be tracked. Open that filament in Spoolman and give it a weight.](images/missing_weight_allert.png)

Open that filament in Spoolman and give it a weight.

## What it installs

- **`spools-and-tools.mjs`**: the panel, as a ui-plugin the Bespok3d Fluidd and Mainsail plugins load.
- **`spools-and-tools.cfg`**: one empty macro, `_SPOOLS_AND_TOOLS`, that carries the Printer,
  Integrations and When Spoolman does not answer picked in the config to the panel.

Klipper restarts on install so the macro loads.
