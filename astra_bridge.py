"""Local Astra Orbit command line for a source checkout. Standard library only."""
from pathlib import Path
import sys


if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parent / "app"))
    from cli_wrapper import run

    raise SystemExit(run())
