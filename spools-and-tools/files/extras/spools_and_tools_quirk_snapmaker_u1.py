# SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
# SPDX-License-Identifier: AGPL-3.0-or-later

# ruff: noqa: N802  Klipper registers g-code handlers by method name; they must be cmd_UPPERCASE.
"""The Snapmaker U1 on the Klipper side.

Moonraker starts every print from Fluidd, Mainsail and the slicer with a plain SDCARD_PRINT_FILE.
That leaves the U1 without the list of extruders the print uses, so its auto-load
(SM_PRINT_AUTO_FEED) loads none of them. Before the print starts, this quirk tells the U1 which
extruders the file uses: the file's tools, each through the U1's tool map."""
import os
import re
from typing import Any

# The list of filaments the slicer writes near the file's top, the same line the panel reads.
SLICER_FILAMENT_LIST = re.compile(r"^; filament: *([0-9][0-9, ]*)\r?$", re.MULTILINE)
HEADER_BYTES = 4096
# The U1 refuses SET_PRINT_USED_EXTRUDERS in these print states.
PRINT_STATES_THAT_LOCK_THE_EXTRUDERS = ("printing", "paused")


def detects(printer: Any) -> bool:
    """The U1 is the printer with a print task config; its prints run from the virtual SD card."""
    return (printer.lookup_object("print_task_config", None) is not None
            and printer.lookup_object("virtual_sdcard", None) is not None)


def install(printer: Any) -> None:
    AutoLoadOnPrintStart(printer)


def file_tools(header: str) -> list[int]:
    """The tools a file prints with, from the slicer's 1-based filament list; none without it."""
    filament_list = SLICER_FILAMENT_LIST.search(header)
    if filament_list is None:
        return []
    filament_numbers = [int(entry) for entry in filament_list.group(1).split(",")
                        if entry.strip().isdigit()]
    return sorted({number - 1 for number in filament_numbers if number >= 1})


def used_extruders(tools: list[int], extruder_map_table: list[int]) -> list[int]:
    """The extruders that feed the tools, each tool through the U1's tool map."""
    return sorted({extruder_map_table[tool] for tool in tools if tool < len(extruder_map_table)})


class AutoLoadOnPrintStart:
    """Wraps SDCARD_PRINT_FILE the way a gcode_macro rename_existing does, and leaves the original
    in place untouched."""

    def __init__(self, printer: Any):
        self.printer = printer
        self.gcode = printer.lookup_object("gcode")
        self.start_print_file = self.gcode.register_command("SDCARD_PRINT_FILE", None)
        self.gcode.register_command("SDCARD_PRINT_FILE", self.cmd_SDCARD_PRINT_FILE)

    def cmd_SDCARD_PRINT_FILE(self, gcmd: Any) -> None:
        self._send_used_extruders(gcmd)
        self.start_print_file(gcmd)

    def _send_used_extruders(self, gcmd: Any) -> None:
        if self._extruders_are_locked():
            return
        extruders = self._file_extruders(gcmd.get("FILENAME", ""))
        if not extruders:
            return
        extruder_list = ",".join(str(extruder) for extruder in extruders)
        set_used_extruders = f"SET_PRINT_USED_EXTRUDERS EXTRUDERS={extruder_list}"
        # A refusal leaves the print as it was before this quirk: it starts, without the auto-load.
        try:
            self.gcode.run_script_from_command(set_used_extruders)
        except self.gcode.error as refusal:
            gcmd.respond_info(f"The printer did not take the print's extruders, so it will not "
                              f"load their filament itself: {refusal}")

    def _extruders_are_locked(self) -> bool:
        print_stats = self.printer.lookup_object("print_stats", None)
        if print_stats is None:
            return False
        # Not get_status: once a print has run, it computes durations from the time it is given.
        return print_stats.state in PRINT_STATES_THAT_LOCK_THE_EXTRUDERS

    def _file_extruders(self, filename: str) -> list[int]:
        print_task_config = self.printer.lookup_object("print_task_config")
        return used_extruders(file_tools(self._file_header(filename)),
                              print_task_config.get_extruder_map_table())

    def _file_header(self, filename: str) -> str:
        sdcard_dirname = self.printer.lookup_object("virtual_sdcard").sdcard_dirname
        file_path = os.path.join(sdcard_dirname, filename.removeprefix("/"))
        # A file not found here is left to SDCARD_PRINT_FILE: it also finds a name written in
        # another case, or tells the user it cannot open the file.
        try:
            with open(file_path, "rb") as print_file:
                header = print_file.read(HEADER_BYTES).decode("utf-8", "replace")
        except OSError:
            return ""
        return whole_lines(header)


def whole_lines(header: str) -> str:
    """The header up to its last line break: a line cut at the end would list only some tools."""
    return header[:header.rfind("\n") + 1]
