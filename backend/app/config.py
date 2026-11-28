"""Settings from backend/.env (git-ignored). Real environment variables win over the file."""

from __future__ import annotations

import os
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
FIXTURES_DIR = BACKEND_DIR / "fixtures"
DATA_DIR = BACKEND_DIR / "data"


def _load_env_file(path: Path) -> dict[str, str]:
    out: dict[str, str] = {}
    if not path.exists():
        return out
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        out[k.strip()] = v.strip().strip('"').strip("'")
    return out


_file = _load_env_file(BACKEND_DIR / ".env")


def get(name: str, default: str = "") -> str:
    return os.environ.get(name) or _file.get(name) or default


LOCATAN_API_KEY = get("LOCATAN_API_KEY")
LOCATAN_BASE_URL = get("LOCATAN_BASE_URL", "https://www.locatan.com")
DEMO_MODE = get("DEMO_MODE", "0") == "1"
DB_PATH = Path(get("SITESCOUT_DB", str(DATA_DIR / "sitescout.db")))
