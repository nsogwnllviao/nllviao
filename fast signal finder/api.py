"""Compatibility launcher for the Fast Signal Finder API.

From the project root, prefer:
  uvicorn fast_signal_finder.api:app --host 0.0.0.0 --port 8001
"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from fast_signal_finder.api import app  # noqa: E402

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("fast_signal_finder.api:app", host="0.0.0.0", port=8001, reload=False)
