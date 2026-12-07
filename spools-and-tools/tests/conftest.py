"""The Klipper extras import each other as the package `extras`, the way Klipper loads them."""
import sys
import types
from pathlib import Path

EXTRAS_DIR = Path(__file__).resolve().parent.parent / "files" / "extras"

extras_package = types.ModuleType("extras")
extras_package.__path__ = [str(EXTRAS_DIR)]
sys.modules.setdefault("extras", extras_package)
