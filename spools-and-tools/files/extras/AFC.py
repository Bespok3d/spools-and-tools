# Originally from the Extended Firmware overlay 31-feature-afc-lite (paxx12), GPL-3.0.
# Modified by the Bespok3d project on 2026-12-04: one lane per extruder of any tool changer, built
# here instead of from [AFC_unit] / [AFC_lane] sections, a SET_MAP command, and the flag that hides
# the stock AFC panel.

# ruff: noqa: N802  Klipper registers g-code handlers by method name; they must be cmd_UPPERCASE.
"""The AFC object Spools and Tools gives the Fluidd and Mainsail AFC print screens: every tool of
the printer as a lane, so a print can be mapped to the spools before it starts."""
import base64
import re
from operator import itemgetter
from typing import Any

from .spools_and_tools_afc_lane import UNIT_NAME, ToolLane
from .spools_and_tools_afc_unit import ToolsUnit

# Klipper's extruder sections are [extruder], [extruder1], ...; [extruder_stepper x] is no tool.
EXTRUDER_SECTION = re.compile(r"^extruder(\d*)$")
TOOL_IN_MAP = re.compile(r"^T(\d+)$", re.IGNORECASE)
# The U1 refuses SET_PRINT_EXTRUDER_MAP in these print states.
PRINT_STATES_THAT_LOCK_THE_MAP = ("printing", "paused")
# The U1's print_task_config holds a 32-entry tool map (CONFIG_EXTRUDER 0 to 31).
U1_MAP_SIZE = 32
NOT_ON_THIS_PRINTER = "Tool remapping is not available on this printer"


def extruder_lanes(section_names: list[str]) -> list[tuple[str, int]]:
    """Each extruder section with its tool index: `extruder` is tool 0, `extruderN` tool N."""
    matches = [EXTRUDER_SECTION.match(name) for name in section_names]
    lanes = [(found.group(0), int(found.group(1) or 0)) for found in matches if found]
    return sorted(lanes, key=itemgetter(1))


def tool_index_in_map(map_value: str) -> int | None:
    """The tool a SET_MAP MAP=T<n> names, None when it names none the U1 map holds."""
    found = TOOL_IN_MAP.match(map_value.strip())
    if found is None:
        return None
    tool_index = int(found.group(1))
    return tool_index if tool_index < U1_MAP_SIZE else None


def _decode_name(raw: str) -> str:
    """Base64-decode a pushed filament name (encoded so spaces survive Klipper's gcode parser)."""
    try:
        return base64.b64decode(raw).decode('utf-8', 'replace') if raw else ''
    except ValueError:
        return ''


class AFCState:
    IDLE = "idle"


class AFC:
    def __init__(self, config: Any):
        self.printer = config.get_printer()
        # Klipper refuses a section none of whose options was read, unless a lower-case object has
        # its name. [AFC] takes no options and its object is "AFC", so read one with its default.
        config.get("enabled", "True")
        self.gcode = self.printer.lookup_object("gcode")
        section_names = [section.get_name() for section in config.get_prefix_sections('extruder')]
        self.lanes = {lane.name: lane for lane in self._build_lanes(section_names)}
        self.unit = ToolsUnit(list(self.lanes))
        self.printer.add_object(f"AFC_unit {UNIT_NAME}", self.unit)
        self.gcode.register_command("SET_MAP", self.cmd_SET_MAP,
                                    desc="Feed a print's tool from an AFC lane")
        self.gcode.register_command("SET_SPOOL_ID", self.cmd_SET_SPOOL_ID,
                                    desc="Assign a Spoolman spool id to an AFC lane")
        self.gcode.register_command("SET_LANE_FILAMENT_NAME", self.cmd_SET_LANE_FILAMENT_NAME,
                                    desc="Set a lane filament display name by extruder")

    def _build_lanes(self, section_names: list[str]) -> list[ToolLane]:
        lanes = [ToolLane(self.printer, extruder_name, lane_index)
                 for extruder_name, lane_index in extruder_lanes(section_names)]
        for lane in lanes:
            self.printer.add_object(f"AFC_lane {lane.name}", lane)
        return lanes

    def _lane_named(self, gcmd: Any) -> ToolLane | None:
        lane = self.lanes.get(gcmd.get('LANE', ''))
        if lane is None:
            gcmd.respond_info(f"No AFC lane named {gcmd.get('LANE', '')!r}. Lanes: "
                              f"{', '.join(self.lanes)}")
        return lane

    def _map_is_locked(self) -> bool:
        print_stats = self.printer.lookup_object('print_stats', None)
        if print_stats is None:
            return False
        # Not get_status: once a print has run, it computes durations from the time it is given.
        return print_stats.state in PRINT_STATES_THAT_LOCK_THE_MAP

    def cmd_SET_MAP(self, gcmd: Any) -> None:
        lane = self._lane_named(gcmd)
        if lane is None:
            return
        tool_index = tool_index_in_map(gcmd.get('MAP', ''))
        if tool_index is None:
            gcmd.respond_info(f"SET_MAP takes MAP=T<n> with n from 0 to {U1_MAP_SIZE - 1}, not "
                              f"{gcmd.get('MAP', '')!r}. Nothing was changed.")
            return
        if self.printer.lookup_object('print_task_config', None) is None:
            gcmd.respond_info(NOT_ON_THIS_PRINTER)
            return
        if self._map_is_locked():
            gcmd.respond_info("The tool map cannot change while a print runs or is paused."
                              " Nothing was changed.")
            return
        self._set_u1_map(gcmd, tool_index, lane)

    def _set_u1_map(self, gcmd: Any, tool_index: int, lane: ToolLane) -> None:
        # A nested Klipper error goes back to this caller only, so it becomes a console line and
        # never an error the print screen has to handle.
        try:
            self.gcode.run_script_from_command(
                f"SET_PRINT_EXTRUDER_MAP CONFIG_EXTRUDER={tool_index} "
                f"MAP_EXTRUDER={lane.lane_index}")
        except self.gcode.error as refusal:
            gcmd.respond_info(f"The printer did not change the tool map: {refusal}")

    def cmd_SET_SPOOL_ID(self, gcmd: Any) -> None:
        lane_name = gcmd.get('LANE')
        lane = self.lanes.get(lane_name)
        if lane is None:
            raise gcmd.error(f"unknown AFC lane: {lane_name}")
        # Fluidd and Mainsail clear a spool with an empty SPOOL_ID=, which get_int refuses.
        if not gcmd.get('SPOOL_ID', ''):
            lane.spool_id = None
            return
        lane.spool_id = gcmd.get_int('SPOOL_ID')

    def cmd_SET_LANE_FILAMENT_NAME(self, gcmd: Any) -> None:
        extruder = gcmd.get_int('EXTRUDER')
        lane = self._lane_for_extruder(extruder)
        if lane is None:
            raise gcmd.error(f"no AFC lane for extruder index: {extruder}")
        lane.filament_name = _decode_name(gcmd.get('NAME_B64', ''))

    def _lane_for_extruder(self, extruder: int) -> ToolLane | None:
        return next((lane for lane in self.lanes.values() if lane.lane_index == extruder), None)

    def _lane_park_states(self) -> dict[str, dict | None]:
        return {lane_name: self._park_state(lane) for lane_name, lane in self.lanes.items()}

    def _park_state(self, lane: ToolLane) -> dict | None:
        extruder = self.printer.lookup_object(lane.extruder_name, None)
        read_state = getattr(extruder, "get_park_detector_status", None)
        return read_state() if read_state else None

    def _toolhead_lane(self) -> str | None:
        toolhead = self.printer.lookup_object('toolhead', None)
        if toolhead is None:
            return None
        mounted = toolhead.get_extruder().get_name()
        return next((lane_name for lane_name, lane in self.lanes.items()
                     if lane.extruder_name == mounted), None)

    def _get_current_lane(self) -> str | None:
        """The lane whose tool is mounted on the carrier. With park detectors that is the extruder
        reporting ACTIVATE; if none is ACTIVATE nothing is mounted, so return None (no active lane).
        Without detectors, fall back to the live extruder."""
        states = self._lane_park_states()
        active = [name for name, state in states.items()
                  if state and state.get('state') == 'ACTIVATE']
        if active:
            return active[0]
        has_detectors = any(state is not None for state in states.values())
        return None if has_detectors else self._toolhead_lane()

    def get_status(self, eventtime: Any = None) -> dict:
        return {
            'current_load': None,
            'current_lane': self._get_current_lane(),
            'next_lane': None,
            'current_state': AFCState.IDLE,
            'current_toolchange': 0,
            'number_of_toolchanges': 0,
            'spoolman': True,
            'td1_present': False,
            'lane_data_enabled': False,
            'error_state': False,
            'bypass_state': False,
            'quiet_mode': False,
            'position_saved': False,
            'units': [UNIT_NAME],
            'lanes': list(self.lanes),
            'extruders': [],
            'hubs': [],
            'buffers': [],
            'message': "",
            'led_state': "",
            # Spools and Tools shows the spools; the stock AFC panel would show them twice.
            'hide_afc_panel': True,
        }


def load_config(config: Any) -> AFC:
    return AFC(config)
