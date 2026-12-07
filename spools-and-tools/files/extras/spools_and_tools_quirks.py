# SPDX-FileCopyrightText: Copyright (C) 2026 unlucio and the Bespok3d contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""The printer quirks on the Klipper side, one module per printer, the way the panel has one per
printer: the first module that finds its printer changes what that printer needs. A printer no
module finds keeps Klipper's own behaviour."""
from typing import Any

from . import spools_and_tools_quirk_snapmaker_u1

# Most specific first, the same order as the panel's printer modules.
PRINTER_QUIRKS = (spools_and_tools_quirk_snapmaker_u1,)


class PrinterQuirks:
    def __init__(self, config: Any):
        self.printer = config.get_printer()
        # Every object and every command exists only once the whole config is loaded.
        self.printer.register_event_handler("klippy:connect", self.install_printer_quirk)

    def install_printer_quirk(self) -> None:
        printer_quirk = next(
            (quirk for quirk in PRINTER_QUIRKS if quirk.detects(self.printer)), None)
        if printer_quirk is None:
            return
        printer_quirk.install(self.printer)


def load_config(config: Any) -> PrinterQuirks:
    return PrinterQuirks(config)
