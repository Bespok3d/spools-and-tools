# Originally from the Extended Firmware overlay 31-feature-afc-lite (paxx12), GPL-3.0.
# Modified by the Bespok3d project on 2026-12-04: one unit holding every tool's lane, built by
# Spools and Tools' AFC object instead of an [AFC_unit] section.
"""The one AFC unit holding every tool's lane: Klipper object `AFC_unit Tools`."""
from typing import Any


class ToolsUnit:
    def __init__(self, lane_names: list[str]):
        self.lane_names = lane_names

    def get_status(self, eventtime: Any = None) -> dict:
        return {'lanes': list(self.lane_names), 'extruders': [], 'hubs': [], 'buffers': []}
