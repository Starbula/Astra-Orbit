"""Select the same local data folder as the UI without importing Qt."""
import os
from pathlib import Path
import sys

import bridge
import storage


def run():
    if getattr(sys, "frozen", False):
        # The desktop exports the packaged helper into AstraWorkData/tools/.
        storage.ROOT = Path(sys.executable).resolve().parent.parent
    else:
        storage.ROOT = Path(__file__).resolve().parents[1] / "AstraWorkData"
    os.environ.pop("ASTRA_DB", None)
    os.environ.pop("ASTRA_WAIT", None)
    return bridge.main()


if __name__ == "__main__":
    raise SystemExit(run())
