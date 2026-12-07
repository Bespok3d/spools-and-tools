# Changelog

## 0.1.0-pre

- First release. A Spools and Tools panel in Fluidd and Mainsail, for any tool changer. Needs the
  Bespok3d Fluidd or Mainsail plugin.
- One card per tool, with the attached tool marked. Attach, Detach, Load and Unload buttons, off
  while printing. While paused, Load and Unload work; Attach and Detach wait for the print to end.
  A click on a parked card attaches it.
- Cmd or Ctrl click on Load or Unload picks several tools; letting go of the key asks, then
  loads or unloads them one after the other. Off on a printer that only loads the attached tool.
  A bar shows the tool in turn, with Stop to skip the ones still to go. Each step goes to the
  browser console too, on lines starting with 🧵🖋️.
- Each card shows the spool colours, where the filament is, the filament name and the grams left.
  During a print it shows the print tools the file feeds from that tool.
- When a print feeds several print tools from one tool, the card shows all of them from the start.
  The one printing now shows plain; the others are grey. Each has a dot in its sliced colour, taken
  from the file; the one printing now drops it when the spool is that colour. Colours match by the
  nearest one, from the spool's tag and from Spoolman, not by exact digits. After a spool swap
  the chips switch. A spool with another tag or another Spoolman spool than the one taken out is
  a swap, even when the next layers still print the old one; a tag read a moment after the load
  still switches them. A reload of the same spool keeps them as they are. When it is not clear which
  one prints, all stay grey until the print first changes to one of them.
- A click on the spool colour opens the UI's own spool dialog for that tool.
- Works on the Snapmaker U1 and on any Klipper tool changer. The printer is
  found by itself, or picked in the config.
- Spoolman is used when the UI has it. With the Bespok3d Spoolman plugin, each card has a Spool tag
  menu (Add spool, Update spool data, Link spool), and the title bar has Detect spools, Clear active
  and Clear all spools, which asks first.
- When Spoolman does not answer, the panel says so and offers to use the other sources. The config
  can make it use the other sources at once, or keep Spoolman.
- On the Snapmaker U1, a print started from Fluidd, Mainsail or the slicer loads its filament
  itself, the way a print started from the printer's screen does.
- The weight bar is in the spool colour. The stripe on top of the card is blue, or red when the
  spool runs low.
- A card shows the material of its own Spoolman spool, never the one on the tool's tag.
- The AFC panel both UIs carry stays exactly as it is.
- The print screen of Fluidd and Mainsail maps a print's tools to the printer's tools before the
  print starts. On the Snapmaker U1 it sets the printer's own tool map. The stock AFC panel is
  hidden. Cannot be installed together with afc-lite.
