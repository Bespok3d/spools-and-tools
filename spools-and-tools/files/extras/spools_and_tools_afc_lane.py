# Originally from the Extended Firmware overlay 31-feature-afc-lite (paxx12), GPL-3.0.
# Modified by the Bespok3d project on 2026-12-04: one lane per extruder of any tool changer, built
# by Spools and Tools' AFC object instead of an [AFC_lane] section, with the U1 tool map read whole.
"""One AFC lane per tool: the fields the Fluidd and Mainsail print screens read off `AFC_lane E<n>`.
"""
from typing import Any

UNIT_NAME = "Tools"
# What the printer holds for a field no tag and no user has set.
NOTHING_THE_TAG_KNOWS = "NONE"
# The colour the U1 reports for a lane no tag and no user has set: white, opaque.
NO_COLOR_SET = "FFFFFFFF"
RGB_HEX_LENGTH = 6
LANE_STATUS_EMPTY = "empty"


def coerce_spool_id(value: Any) -> int | None:
    try:
        number = int(value)
    except (TypeError, ValueError):
        return None
    return number or None


def lane_colors(color_multi: dict) -> list[str]:
    """Every colour of the reel in a lane, as the printer holds it since firmware 2.0: a reel can
    carry up to five. Empty when the printer gave none, so the caller keeps its single colour."""
    color_count = color_multi.get('nums', 0) if isinstance(color_multi, dict) else 0
    colors = color_multi.get('colors', []) if color_count else []
    return [f"#{color[:RGB_HEX_LENGTH]}" for color in colors[:color_count]
            if isinstance(color, str)]


def name_the_tag_gives(filament: dict) -> str:
    """Brand, material and sub-type as the printer's own tag read gives them. Empty when the reel
    is out or the tag names no material: a brand alone tells nobody what is in the lane."""
    if not filament.get('loaded', False):
        return ""
    if filament.get('type', NOTHING_THE_TAG_KNOWS) == NOTHING_THE_TAG_KNOWS:
        return ""
    words = (filament.get('vendor'), filament.get('type'), filament.get('subtype'))
    return " ".join(word for word in words if word and word != NOTHING_THE_TAG_KNOWS)


def tools_on_lane(extruder_map_table: list[int], lane_index: int) -> list[str]:
    """Every logical tool the U1 feeds from this lane. Both print screens look up a tool as the
    first lane listing it, and only for the tools the file uses, so the whole table is truthful."""
    return [f"T{tool_index}" for tool_index, mapped_lane in enumerate(extruder_map_table)
            if mapped_lane == lane_index]


def lane_value(task_status: dict, key: str, lane_index: int, default: Any) -> Any:
    return dict(enumerate(task_status.get(key, []))).get(lane_index, default)


def u1_color_fields(task_status: dict, lane_index: int) -> dict:
    rgba = lane_value(task_status, 'filament_color_rgba', lane_index, NO_COLOR_SET)
    color = f"#{rgba[:RGB_HEX_LENGTH]}"
    reel_colors = lane_colors(lane_value(task_status, 'filament_color_multi', lane_index, {}))
    return {'color': color, 'colors': reel_colors or [color]}


def u1_filament(task_status: dict, lane_index: int) -> dict:
    """What the U1's print_task_config holds for one lane."""
    return {
        'loaded': lane_value(task_status, 'filament_exist', lane_index, False),
        'vendor': lane_value(task_status, 'filament_vendor', lane_index, NOTHING_THE_TAG_KNOWS),
        'type': lane_value(task_status, 'filament_type', lane_index, NOTHING_THE_TAG_KNOWS),
        'subtype': lane_value(task_status, 'filament_sub_type', lane_index, NOTHING_THE_TAG_KNOWS),
        'map': tools_on_lane(task_status.get('extruder_map_table', []), lane_index),
        'runout_lane': 'AUTO' if task_status.get('auto_replenish_filament') else 'NONE',
        'color_fields': u1_color_fields(task_status, lane_index),
    }


def generic_filament(lane_index: int) -> dict:
    """Klipper holds no filament data on a generic tool changer: one tool per extruder, counted as
    loaded so the print screens offer the lane, with no material and no colour."""
    return {'loaded': True, 'type': '', 'map': [f"T{lane_index}"], 'runout_lane': 'NONE',
            'color_fields': {}}


class ToolLane:
    """Klipper object `AFC_lane E<n>`. Holds the spool and filament name pushed onto it, which
    change over its lifetime; everything else is read live from the printer."""

    def __init__(self, printer: Any, extruder_name: str, lane_index: int):
        self.printer = printer
        self.name = f"E{lane_index}"
        self.unit_name = UNIT_NAME
        self.lane_index = lane_index
        self.extruder_name = extruder_name
        self.spool_id_from_spoolman: Any = None
        self.spoolman_has_spoken_for_this_lane = False
        self.filament_name = ""

    @property
    def spool_id(self) -> Any:
        """The spool the Spoolman helper (or SET_SPOOL_ID) put on this lane, None once taken off."""
        return self.spool_id_from_spoolman

    @spool_id.setter
    def spool_id(self, spool_id: Any) -> None:
        """Once Spoolman has spoken for a lane it is the only word on it, taking a spool off
        included, so "clear all spools" leaves no older pick showing."""
        self.spool_id_from_spoolman = spool_id
        self.spoolman_has_spoken_for_this_lane = True
        if coerce_spool_id(spool_id) is None:
            self.filament_name = ""

    def _filament(self, eventtime: Any) -> dict:
        task = self.printer.lookup_object('print_task_config', None)
        if task is None:
            return generic_filament(self.lane_index)
        return u1_filament(task.get_status(eventtime), self.lane_index)

    def _tool_loaded(self, loaded: bool, eventtime: Any) -> bool:
        sensor = self.printer.lookup_object(
            f"filament_motion_sensor e{self.lane_index}_filament", None)
        if sensor is None:
            return loaded
        return sensor.get_status(eventtime).get('filament_detected', True)

    def _macro_spool_id(self) -> int | None:
        macro = self.printer.lookup_object(f"gcode_macro T{self.lane_index}", None)
        if macro is None:
            return None
        return coerce_spool_id(getattr(macro, "variables", {}).get("spool_id"))

    def _resolve_spool_id(self) -> int | None:
        """Spoolman's word is final for a lane it has spoken for; else the spool picked for the
        lane's tool in the UI's spool dialog, which lands on the T<n> macro."""
        if self.spoolman_has_spoken_for_this_lane:
            return coerce_spool_id(self.spool_id_from_spoolman)
        return self._macro_spool_id()

    def _mounted_field(self) -> dict:
        """True when this lane's tool is the one parked on the carrier; left out when the lane has
        no park detector, where 'mounted' means nothing."""
        extruder = self.printer.lookup_object(self.extruder_name, None)
        read_state = getattr(extruder, "get_park_detector_status", None)
        if read_state is None:
            return {}
        return {'mounted': read_state().get('state') == 'ACTIVATE'}

    def _filament_name_field(self, filament: dict) -> dict:
        """A name the Spoolman helper pushed wins over the tag's three words. Left out when there
        is none, so the UI falls back to its own spool name."""
        name = self.filament_name or name_the_tag_gives(filament)
        return {'filament_name': name} if name else {}

    def get_status(self, eventtime: Any = None) -> dict:
        filament = self._filament(eventtime)
        return {
            'name': self.name, 'unit': self.unit_name, 'lane': self.lane_index,
            'extruder': self.extruder_name, 'map': filament['map'],
            'load': filament['loaded'], 'prep': filament['loaded'],
            'tool_loaded': self._tool_loaded(filament['loaded'], eventtime),
            'loaded_to_hub': False, 'material': filament['type'],
            'spool_id': self._resolve_spool_id(), 'runout_lane': filament['runout_lane'],
            'filament_status': 'unknown', 'filament_status_led': 'gray',
            'status': LANE_STATUS_EMPTY,
            **filament['color_fields'], **self._mounted_field(),
            **self._filament_name_field(filament),
        }
