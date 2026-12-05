"""
AIRFLOW Desktop Entry Point
Launches the AIRFLOW background gesture control application cleanly.
"""

from __future__ import annotations

import sys
from pathlib import Path

# Support launching directly via `python airflow/main.py` or PyInstaller frozen bundle
if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from airflow.core.application import AirflowApplication


def main() -> int:
    app = AirflowApplication()
    return app.run()


if __name__ == "__main__":
    raise SystemExit(main())
