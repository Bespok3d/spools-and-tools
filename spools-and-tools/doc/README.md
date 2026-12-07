# Spools and Tools

A **Spools and Tools** panel in Fluidd and Mainsail, for any tool changer. One card per tool shows
what the tool holds and lets you attach it, park it, and load or unload its filament. It needs the
Bespok3d Fluidd or Mainsail plugin, which loads it.

Spools and Tools gives Klipper an AFC object with one lane per tool, so the print screen of Fluidd and Mainsail asks which tool feeds each of the print's tools before
the print starts. The stock AFC panel is hidden, since the Spools and Tools panel already shows the
spools.

## The print screen

When you start a print, Fluidd and Mainsail show their AFC print screen with one lane per tool,
**E0**, **E1** and so on. Picking a lane for a print tool sets the tool map:

- On the Snapmaker U1 it sets the printer's own tool map, the same map the printer's screen sets.
- On another tool changer each lane feeds its own tool, and a change of map says that the printer
  has no tool map.
- While a print runs or is paused the map does not change.

Spools and Tools and the afc-lite plugin both give an AFC object, so only one of them can be
installed.

## Auto-load on the Snapmaker U1

The U1 loads a print's filament itself when the filament is not in the tool yet: put the spool on
and the filament in the tube, and start the print. Started from the printer's screen, the U1 knows
which extruders the print uses. Started from Fluidd, Mainsail or the slicer, it did not, so it
loaded nothing.

Spools and Tools now tells the U1 before the print starts. It reads the print tools from the
file's top, where the slicer lists them, and follows the tool map to the extruders, the map the
print screen sets. A file with no such list starts as before, without the auto-load.

On another printer the print starts as before.

## The panel

One card per tool, in tool order:

- The tool's name, **T0**, **T1** and so on, or the extruder's on a printer that names them,
  **E0**, **E1** on the Snapmaker U1. The attached tool is marked. During a print, the print
  tools the file feeds from this tool come after the name, such as **T0** and **T5**, from the
  start of the print. The one the tool prints now shows plain. The others are grey. Each has a dot
  in the colour the slicer gave it; the one printing now drops its dot when the spool is that
  colour. The spool's colour on its tag and in Spoolman both count, and the nearest colour wins,
  so a spool need not have the slicer's exact colour. When a new spool is loaded, the next two
  layers of the file and the spool's colour tell which print tool it is for, and the chips switch. When it is not clear, all chips stay grey until the print first
  changes to one of them.
- The spool colour, one stripe per colour on a multi colour spool. Click it to change the spool: it
  opens the UI's own spool dialog for that tool. Off without Spoolman.
- Where the filament is: in the nozzle, ready at the extruder, empty, or not known.
- The filament name, linked to its Spoolman page, and the grams left on the spool when Spoolman
  tracks its weight. A bar in the spool colour shows how full the spool is. The stripe on top of
  the card is blue, or red when less than 150 g is left.
- **Attach** picks the tool up; a click on a parked card does the same. **Detach** parks the
  attached tool. Both are off while printing or paused. **Load** and **Unload** move the filament.
  Both are off while printing and work while paused. Load is off on a tool with no filament.
  To Load or Unload several tools at once, hold Cmd (Ctrl on Windows and Linux) and click the button
  on each tool; let go of the key and the panel asks before it runs them, one tool after the other.
  While they run, a bar above the cards shows the tool in turn, and its **Stop** button sends none
  of the tools still to go; the tool in turn finishes first. Leaving the page stops them the same
  way. Load and Unload stay off until the run is over. Each step is also written to the browser
  console, on lines starting with 🧵🖋️.
  This is off on a printer that can only load the attached tool.

A button shows only when the printer has a command for it.

In Fluidd the panel shows up on the dashboard by itself. In Mainsail you may need to add it to the
dashboard layout once, like any other panel.

## Printers

The panel finds the printer by itself, or you pick it in the plugin's config (**Printer**).

| Printer | Tools | Attach / Detach | Load / Unload | Filament |
| --- | --- | --- | --- | --- |
| Snapmaker U1 | its four extruders | `PICK_EXTRUDER` / `PARK_EXTRUDER` | `AUTO_FEEDING` | the feeders, then the motion sensors |
| Generic, a printer with more than one extruder | one per extruder | the `T<n>` macro, else `ACTIVATE_EXTRUDER`; no Detach | both `LOAD_FILAMENT` and `UNLOAD_FILAMENT`, on the attached tool only, so never on several tools at once | a filament sensor named after the extruder |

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
  Integrations and When Spoolman does not answer picked in the config to the panel. It also turns
  on the AFC object and the printer's own needs, such as the U1's auto-load.
- **Klipper extras**: the AFC object with one lane per tool, and the printer's own needs.

Klipper restarts on install so the macro and the extras load.
