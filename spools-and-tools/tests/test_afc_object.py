# ruff: noqa: PLR2004  Tests assert against literal lane indexes and spool ids.
"""The AFC object Spools and Tools gives the Fluidd and Mainsail AFC print screens."""
import base64

import pytest
from extras.AFC import AFC, NOT_ON_THIS_PRINTER, extruder_lanes, tool_index_in_map

U1_EXTRUDERS = ["extruder", "extruder1", "extruder2", "extruder3"]
NO_FILAMENT_SET = "NONE"


class GcodeRefusalError(Exception):
    pass


class FakeGcode:
    error = GcodeRefusalError

    def __init__(self):
        self.commands = {}
        self.scripts_run = []
        self.refusal = None

    def register_command(self, name, handler, desc=None):
        self.commands[name] = handler

    def run_script_from_command(self, script):
        self.scripts_run.append(script)
        if self.refusal:
            raise GcodeRefusalError(self.refusal)


class FakeStatusObject:
    def __init__(self, status):
        self.status = status

    def get_status(self, eventtime):
        return self.status


class FakePrintStats:
    """The U1's print_stats: get_status computes durations from its time once a print has run."""

    def __init__(self, state):
        self.state = state

    def get_status(self, eventtime):
        if eventtime is None:
            raise TypeError("print_stats.get_status needs the time once a print has run")
        return {"state": self.state}


class FakeMacro:
    def __init__(self, spool_id):
        self.variables = {"spool_id": spool_id}


class FakeExtruder:
    def __init__(self, name):
        self.name = name

    def get_name(self):
        return self.name


class FakeParkedExtruder(FakeExtruder):
    def __init__(self, name, park_state):
        super().__init__(name)
        self.park_state = park_state

    def get_park_detector_status(self):
        return {"state": self.park_state}


class FakeToolhead:
    def __init__(self, extruder):
        self.extruder = extruder

    def get_extruder(self):
        return self.extruder


class FakePrinter:
    def __init__(self, objects=None):
        self.gcode = FakeGcode()
        self.objects = {"gcode": self.gcode, **(objects or {})}

    def lookup_object(self, name, default=None):
        return self.objects.get(name, default)

    def add_object(self, name, obj):
        if name in self.objects:
            raise ValueError(f"Printer object '{name}' already created")
        self.objects[name] = obj


class FakeSection:
    def __init__(self, name):
        self.name = name

    def get_name(self):
        return self.name


class FakeConfig:
    def __init__(self, printer, section_names):
        self.printer = printer
        self.section_names = section_names
        self.read_options = []

    def get(self, option, default):
        self.read_options.append(option)
        return default

    def get_printer(self):
        return self.printer

    def get_prefix_sections(self, prefix):
        return [FakeSection(name) for name in self.section_names if name.startswith(prefix)]


REQUIRED = object()


class FakeGcmd:
    def __init__(self, params):
        self.params = params
        self.replies = []

    def get(self, key, default=REQUIRED):
        if key in self.params:
            return self.params[key]
        if default is REQUIRED:
            raise self.error(f"missing {key}")
        return default

    def get_int(self, key, default=None):
        value = self.params.get(key, default)
        return None if value is None else int(value)

    def respond_info(self, message):
        self.replies.append(message)

    def error(self, message):
        return ValueError(message)


def u1_task_status(**changes):
    status = {
        "extruder_map_table": [0, 1, 2, 3] + [0] * 28,
        "filament_exist": [True, False, True, True],
        "filament_vendor": ["Snapmaker", NO_FILAMENT_SET, "Generic", NO_FILAMENT_SET],
        "filament_type": ["PLA", NO_FILAMENT_SET, "PETG", NO_FILAMENT_SET],
        "filament_sub_type": ["Matte", NO_FILAMENT_SET, NO_FILAMENT_SET, NO_FILAMENT_SET],
        "filament_color_rgba": ["FF0000FF", "FFFFFFFF", "00FF00FF", "0000FFFF"],
        "filament_color_multi": [{}, {}, {"nums": 2, "colors": ["112233FF", "445566FF"]}, {}],
        "auto_replenish_filament": False,
    }
    return {**status, **changes}


def u1_printer(task_status=None, print_state="standby"):
    return FakePrinter({
        "print_task_config": FakeStatusObject(task_status or u1_task_status()),
        "print_stats": FakePrintStats(print_state),
    })


def afc_on(printer, section_names=None):
    return AFC(FakeConfig(printer, U1_EXTRUDERS if section_names is None else section_names))


def lane_status(afc, lane_name):
    return afc.printer.lookup_object(f"AFC_lane {lane_name}").get_status(None)


def run_command(afc, command, params):
    gcmd = FakeGcmd(params)
    afc.gcode.commands[command](gcmd)
    return gcmd


def test_every_extruder_section_is_a_tool_in_tool_order():
    sections = ["extruder2", "extruder_stepper belt", "extruder", "extruder10", "extruder1"]
    assert extruder_lanes(sections) == [
        ("extruder", 0), ("extruder1", 1), ("extruder2", 2), ("extruder10", 10)]


def test_the_afc_section_reads_an_option_so_klipper_accepts_it():
    config = FakeConfig(u1_printer(), U1_EXTRUDERS)
    AFC(config)
    assert config.read_options


def test_the_lanes_and_the_unit_are_the_objects_both_print_screens_look_up():
    printer = u1_printer()
    afc_on(printer)
    assert {"AFC_lane E0", "AFC_lane E1", "AFC_lane E2", "AFC_lane E3",
            "AFC_unit Tools"} <= set(printer.objects)
    assert printer.objects["AFC_unit Tools"].get_status(None)["lanes"] == ["E0", "E1", "E2", "E3"]


def test_only_the_commands_the_print_screens_and_spoolman_send_are_registered():
    afc = afc_on(u1_printer())
    assert set(afc.gcode.commands) == {"SET_MAP", "SET_SPOOL_ID", "SET_LANE_FILAMENT_NAME"}


def test_the_afc_object_asks_both_uis_to_hide_their_afc_panel():
    status = afc_on(u1_printer()).get_status(None)
    assert status["hide_afc_panel"] is True
    assert status["units"] == ["Tools"]
    assert status["lanes"] == ["E0", "E1", "E2", "E3"]


def test_a_u1_lane_lists_every_tool_the_printer_feeds_from_it():
    task_status = u1_task_status(extruder_map_table=[2, 1, 2, 3] + [0] * 28)
    afc = afc_on(u1_printer(task_status))
    assert lane_status(afc, "E2")["map"] == ["T0", "T2"]
    assert lane_status(afc, "E0")["map"] == [f"T{tool}" for tool in range(4, 32)]


def test_a_u1_lane_carries_the_reel_the_printer_holds():
    status = lane_status(afc_on(u1_printer()), "E0")
    assert status["load"] is True
    assert status["material"] == "PLA"
    assert status["color"] == "#FF0000"
    assert status["colors"] == ["#FF0000"]
    assert status["filament_name"] == "Snapmaker PLA Matte"
    assert status["runout_lane"] == "NONE"


def test_a_u1_lane_with_a_multi_colour_reel_lists_every_colour():
    status = lane_status(afc_on(u1_printer()), "E2")
    assert status["color"] == "#00FF00"
    assert status["colors"] == ["#112233", "#445566"]


def test_an_empty_u1_lane_names_no_filament():
    status = lane_status(afc_on(u1_printer()), "E1")
    assert status["load"] is False
    assert "filament_name" not in status


def test_a_u1_lane_follows_auto_replenish():
    task_status = u1_task_status(auto_replenish_filament=True)
    assert lane_status(afc_on(u1_printer(task_status)), "E0")["runout_lane"] == "AUTO"


def test_a_lane_on_a_generic_tool_changer_feeds_its_own_tool():
    afc = afc_on(FakePrinter(), ["extruder", "extruder1"])
    status = lane_status(afc, "E1")
    assert status["map"] == ["T1"]
    assert status["load"] is True
    assert status["material"] == ""
    assert "color" not in status
    assert status["extruder"] == "extruder1"


def test_the_motion_sensor_says_whether_the_tool_holds_filament():
    printer = u1_printer()
    printer.objects["filament_motion_sensor e0_filament"] = FakeStatusObject(
        {"filament_detected": False})
    assert lane_status(afc_on(printer), "E0")["tool_loaded"] is False


def test_the_spool_picked_for_the_tool_shows_on_its_lane():
    printer = u1_printer()
    printer.objects["gcode_macro T1"] = FakeMacro(7)
    assert lane_status(afc_on(printer), "E1")["spool_id"] == 7


def test_set_spool_id_puts_the_spool_on_the_lane_and_an_empty_id_takes_it_off():
    printer = u1_printer()
    printer.objects["gcode_macro T0"] = FakeMacro(7)
    afc = afc_on(printer)
    run_command(afc, "SET_SPOOL_ID", {"LANE": "E0", "SPOOL_ID": "12"})
    assert lane_status(afc, "E0")["spool_id"] == 12
    run_command(afc, "SET_SPOOL_ID", {"LANE": "E0", "SPOOL_ID": ""})
    assert lane_status(afc, "E0")["spool_id"] is None


def test_set_spool_id_refuses_an_unknown_lane():
    afc = afc_on(u1_printer())
    with pytest.raises(ValueError, match="unknown AFC lane"):
        run_command(afc, "SET_SPOOL_ID", {"LANE": "lane9", "SPOOL_ID": "3"})


def test_the_name_spoolman_pushes_is_the_lane_name():
    afc = afc_on(u1_printer())
    name_b64 = base64.b64encode(b"Polymaker PLA Pro").decode()
    run_command(afc, "SET_LANE_FILAMENT_NAME", {"EXTRUDER": "1", "NAME_B64": name_b64})
    assert lane_status(afc, "E1")["filament_name"] == "Polymaker PLA Pro"


def test_set_map_on_the_u1_sets_the_printers_tool_map():
    afc = afc_on(u1_printer())
    gcmd = run_command(afc, "SET_MAP", {"LANE": "E2", "MAP": "T0"})
    assert afc.gcode.scripts_run == ["SET_PRINT_EXTRUDER_MAP CONFIG_EXTRUDER=0 MAP_EXTRUDER=2"]
    assert gcmd.replies == []


def test_set_map_refusal_from_the_u1_is_a_console_line_not_an_error():
    afc = afc_on(u1_printer())
    afc.gcode.refusal = "extruder map locked"
    gcmd = run_command(afc, "SET_MAP", {"LANE": "E1", "MAP": "T3"})
    assert "extruder map locked" in gcmd.replies[0]


def test_set_map_after_a_finished_print_sets_the_map():
    afc = afc_on(u1_printer(print_state="complete"))
    run_command(afc, "SET_MAP", {"LANE": "E2", "MAP": "T0"})
    assert afc.gcode.scripts_run == ["SET_PRINT_EXTRUDER_MAP CONFIG_EXTRUDER=0 MAP_EXTRUDER=2"]


@pytest.mark.parametrize("print_state", ["printing", "paused"])
def test_set_map_leaves_the_map_alone_while_a_print_runs(print_state):
    afc = afc_on(u1_printer(print_state=print_state))
    gcmd = run_command(afc, "SET_MAP", {"LANE": "E1", "MAP": "T0"})
    assert afc.gcode.scripts_run == []
    assert "Nothing was changed" in gcmd.replies[0]


def test_set_map_on_a_printer_without_a_tool_map_says_so():
    afc = afc_on(FakePrinter(), ["extruder", "extruder1"])
    gcmd = run_command(afc, "SET_MAP", {"LANE": "E1", "MAP": "T0"})
    assert afc.gcode.scripts_run == []
    assert gcmd.replies == [NOT_ON_THIS_PRINTER]


@pytest.mark.parametrize("params", [{"LANE": "lane1", "MAP": "T0"}, {"LANE": "E1", "MAP": "T32"},
                                    {"LANE": "E1", "MAP": "E0"}, {"LANE": "E1"}])
def test_set_map_with_a_lane_or_tool_it_does_not_know_changes_nothing(params):
    afc = afc_on(u1_printer())
    gcmd = run_command(afc, "SET_MAP", params)
    assert afc.gcode.scripts_run == []
    assert len(gcmd.replies) == 1


def test_a_map_names_a_tool_by_its_t_number():
    assert tool_index_in_map("t5") == 5
    assert tool_index_in_map("T31") == 31
    assert tool_index_in_map("T32") is None


def test_the_current_lane_is_the_tool_on_the_carrier():
    printer = u1_printer()
    printer.objects.update({name: FakeParkedExtruder(name, "DEACTIVATE") for name in U1_EXTRUDERS})
    printer.objects["extruder2"] = FakeParkedExtruder("extruder2", "ACTIVATE")
    assert afc_on(printer).get_status(None)["current_lane"] == "E2"


def test_without_park_detectors_the_current_lane_is_the_live_extruder():
    printer = FakePrinter({"toolhead": FakeToolhead(FakeExtruder("extruder1"))})
    assert afc_on(printer, ["extruder", "extruder1"]).get_status(None)["current_lane"] == "E1"
