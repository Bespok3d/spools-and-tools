# Changelog

## 0.1.0-pre

- First release. A Spools and Tools panel in Fluidd and Mainsail, for any tool changer. Needs the
  Bespok3d Fluidd or Mainsail plugin.
- One card per tool, with the attached tool marked. Attach, Detach, Load and Unload buttons, off
  while printing. While paused, Load and Unload work; Attach and Detach wait for the print to end.
  A click on a parked card attaches it.
- Each card shows the spool colours, where the filament is, the filament name and the grams left.
  During a print it shows the print tools the file feeds from that tool.
- A click on the spool colour opens the UI's own spool dialog for that tool.
- Works on the Snapmaker U1 and on any Klipper tool changer. The printer is
  found by itself, or picked in the config.
- Spoolman is used when the UI has it. With the Bespok3d Spoolman plugin, each card has a Spool tag
  menu (Add spool, Update spool data, Link spool), and the title bar has Detect spools, Clear active
  and Clear all spools, which asks first.
- When Spoolman does not answer, the panel says so and offers to use the other sources. The config
  can make it use the other sources at once, or keep Spoolman.
- The weight bar is in the spool colour. The stripe on top of the card is blue, or red when the
  spool runs low.
- A card shows the material of its own Spoolman spool, never the one on the tool's tag.
- The AFC panel both UIs carry stays exactly as it is.
