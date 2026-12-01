"""A printer with more lanes than extruders, the BMCU case: a second unit whose lanes feed
extruders the first unit's lanes already feed. The extras must load it and list every unit and
every lane, each lane under its own unit. Every lane has its own index; a lane past the printer's
four filament slots reports an empty lane, never another lane's filament, until BMCU support gives
it a source of its own."""
import AFC_lane
from AFC import AFC
from AFC_lane import AFCLane
from AFC_unit import AFCUnit

U1_EXTRUDERS = ("extruder", "extruder1", "extruder2", "extruder3")
U1_LOGICAL_TOOLS = 32
UNIT_LANES = {"U1": ("E0", "E1", "E2", "E3"), "BMCU": ("B0", "B1", "B2", "B3", "B4", "B5")}
UNIT_OF_LANE = {"E0": "U1", "E1": "U1", "E2": "U1", "E3": "U1",
                "B0": "BMCU", "B1": "BMCU", "B2": "BMCU", "B3": "BMCU", "B4": "BMCU", "B5": "BMCU"}
LANE_COUNT = len(UNIT_OF_LANE)


class FakeGcode:
    def register_command(self, *args, **kwargs):
        pass


class FakePrintTaskConfig:
    """The U1's print_task_config: it holds four lanes, one per extruder."""

    def get_status(self, eventtime=None):
        return {"filament_exist": [True] * len(U1_EXTRUDERS),
                "filament_type": ["PLA"] * len(U1_EXTRUDERS),
                "extruder_map_table": [0] * U1_LOGICAL_TOOLS}


class FakeKlipper:
    """Klipper's object registry: config sections become objects by name, and klippy:connect
    runs once every section has loaded."""

    def __init__(self):
        self.objects = {"gcode": FakeGcode(), "print_task_config": FakePrintTaskConfig()}
        self.connect_handlers = []

    def lookup_object(self, name, default=None):
        return self.objects.get(name, default)

    def lookup_objects(self, module):
        return [(name, section_object) for name, section_object in self.objects.items()
                if name.startswith(module + " ")]

    def register_event_handler(self, event, handler):
        if event == "klippy:connect":
            self.connect_handlers.append(handler)

    def connect(self):
        for handler in self.connect_handlers:
            handler()


class FakeSection:
    def __init__(self, klipper, section_name, options):
        self.klipper = klipper
        self.section_name = section_name
        self.options = options

    def get_printer(self):
        return self.klipper

    def get_name(self):
        return self.section_name

    def get(self, option, default=None):
        return self.options.get(option, default)

    def getint(self, option, default=0):
        return int(self.options.get(option, default))


def lane_options(unit_name, lane_index):
    """A BMCU lane feeds whichever extruder its index wraps onto, so several lanes share one."""
    return {"unit": unit_name, "lane": lane_index,
            "extruder": U1_EXTRUDERS[lane_index % len(U1_EXTRUDERS)]}


def load_section(klipper, section_name, extra_class, options):
    klipper.objects[section_name] = extra_class(FakeSection(klipper, section_name, options))


def load_printer():
    klipper = FakeKlipper()
    load_section(klipper, "AFC", AFC, {})
    for unit_name in UNIT_LANES:
        load_section(klipper, f"AFC_unit {unit_name}", AFCUnit, {})
    for lane_index, (lane_name, unit_name) in enumerate(UNIT_OF_LANE.items()):
        load_section(klipper, f"AFC_lane {lane_name}", AFCLane, lane_options(unit_name, lane_index))
    klipper.connect()
    return klipper


def test_afc_reports_every_unit_and_every_lane():
    afc_status = load_printer().objects["AFC"].get_status()
    assert afc_status["units"] == ["unit U1", "unit BMCU"]
    assert len(afc_status["lanes"]) == LANE_COUNT > len(U1_EXTRUDERS)


def test_each_unit_reports_only_its_own_lanes():
    klipper = load_printer()
    for unit_name, lane_names in UNIT_LANES.items():
        unit_status = klipper.objects[f"AFC_unit {unit_name}"].get_status()
        assert unit_status["lanes"] == list(lane_names)


def lane_statuses(monkeypatch, tmp_path):
    monkeypatch.setattr(AFC_lane, "RFID_DATA_FILE", str(tmp_path / "absent.json"))
    klipper = load_printer()
    return {lane_name: klipper.objects[f"AFC_lane {lane_name}"].get_status()
            for lane_name in UNIT_OF_LANE}


def test_every_lane_reports_its_own_unit(monkeypatch, tmp_path):
    statuses = lane_statuses(monkeypatch, tmp_path)
    assert {lane_name: status["unit"] for lane_name, status in statuses.items()} == UNIT_OF_LANE


def test_a_lane_past_the_printers_four_slots_reports_empty(monkeypatch, tmp_path):
    """The fake printer holds PLA in all four of its slots, so a lane that borrowed one would show
    loaded PLA."""
    statuses = lane_statuses(monkeypatch, tmp_path)
    slot_lanes = [status for status in statuses.values() if status["lane"] < len(U1_EXTRUDERS)]
    lanes_past_the_slots = [status for status in statuses.values()
                            if status["lane"] >= len(U1_EXTRUDERS)]
    assert {(status["load"], status["material"]) for status in slot_lanes} == {(True, "PLA")}
    assert len(slot_lanes) == len(U1_EXTRUDERS)
    assert {(status["load"], status["material"]) for status in lanes_past_the_slots} == {
        (False, "NONE")}
