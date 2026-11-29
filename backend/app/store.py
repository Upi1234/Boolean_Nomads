"""SQLite persistence: projects and the Locatan response cache. stdlib sqlite3, no ORM."""

from __future__ import annotations

import json
import sqlite3
import threading
import time
from pathlib import Path
from typing import Any, Callable, TypeVar

from . import config
from .models import Project

_lock = threading.Lock()
_conn: sqlite3.Connection | None = None


def _db() -> sqlite3.Connection:
    global _conn
    if _conn is None:
        path = Path(config.DB_PATH)
        path.parent.mkdir(parents=True, exist_ok=True)
        _conn = sqlite3.connect(path, check_same_thread=False)
        _conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS projects (
                id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at REAL NOT NULL);
            CREATE TABLE IF NOT EXISTS locatan_cache (
                key TEXT PRIMARY KEY, data TEXT NOT NULL, fetched_at REAL NOT NULL, complete INTEGER NOT NULL);
            """
        )
    return _conn


def reset(path: str | Path) -> None:
    """Point the store at another database file (tests)."""
    global _conn
    with _lock:
        if _conn is not None:
            _conn.close()
        _conn = None
        config.DB_PATH = Path(path)


# ---------- Projects ----------


def save_project(p: Project) -> None:
    with _lock:
        _db().execute(
            "INSERT INTO projects (id, data, updated_at) VALUES (?, ?, ?) "
            "ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at",
            (p.id, p.model_dump_json(), time.time()),
        )
        _db().commit()


def get_project(pid: str) -> Project | None:
    with _lock:
        row = _db().execute("SELECT data FROM projects WHERE id = ?", (pid,)).fetchone()
    return Project.model_validate_json(row[0]) if row else None


_update_lock = threading.Lock()
T = TypeVar("T")


def update_project(pid: str, change: Callable[[Project], T]) -> tuple[Project, T] | None:
    """Read the latest saved project, change it and save it as one step.

    Every write goes through here, so two requests never overwrite each other's changes (a team
    value entered while an analysis waits for Locatan survives). Keep `change` fast and free of I/O:
    do slow work before, on a copy. If `change` raises, nothing is saved. None if there is no project.
    """
    with _update_lock:
        p = get_project(pid)
        if p is None:
            return None
        out = change(p)
        save_project(p)
        return p, out


# ---------- Locatan cache ----------

# Responses with failed fields are retried after this many seconds; complete ones never expire.
# Short, so "run the analysis again in a minute" after a Locatan hiccup really asks again.
INCOMPLETE_TTL_S = 60


def cache_get(key: str) -> dict[str, Any] | None:
    with _lock:
        row = _db().execute(
            "SELECT data, fetched_at, complete FROM locatan_cache WHERE key = ?", (key,)
        ).fetchone()
    if not row:
        return None
    data, fetched_at, complete = row
    if not complete and time.time() - fetched_at > INCOMPLETE_TTL_S:
        return None
    return json.loads(data)


def cache_put(key: str, data: dict[str, Any], complete: bool) -> None:
    with _lock:
        _db().execute(
            "INSERT INTO locatan_cache (key, data, fetched_at, complete) VALUES (?, ?, ?, ?) "
            "ON CONFLICT(key) DO UPDATE SET data = excluded.data, fetched_at = excluded.fetched_at, "
            "complete = excluded.complete",
            (key, json.dumps(data), time.time(), int(complete)),
        )
        _db().commit()


def cache_all() -> dict[str, dict[str, Any]]:
    with _lock:
        rows = _db().execute("SELECT key, data FROM locatan_cache").fetchall()
    return {k: json.loads(d) for k, d in rows}
