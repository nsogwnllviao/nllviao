"""Compatibility launcher for the production FastAPI service.

Preferred from the project root:
  uvicorn personal_full_run.api:app --host 0.0.0.0 --port 8000

Or run this file directly:
  python "personal full run/api.py"
"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from personal_full_run.api import app  # noqa: E402


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("personal_full_run.api:app", host="0.0.0.0", port=8000, reload=False)
