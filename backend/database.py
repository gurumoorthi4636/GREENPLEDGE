"""
Green Pledge – Database helpers
Raw sqlite3 connections, no ORM. All SQL is explicit.
"""

import sqlite3
import math
from pathlib import Path
from contextlib import contextmanager
from config import DATABASE_URL, LOCATION_CHECK_METRES

DB_PATH = Path(DATABASE_URL)
SCHEMA_PATH = Path(__file__).parent / "schema.sql"


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH), detect_types=sqlite3.PARSE_DECLTYPES)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA journal_mode = WAL")
    return conn


@contextmanager
def get_db():
    conn = get_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def _ensure_columns(conn: sqlite3.Connection, table: str, additions: list[tuple[str, str]]):
    cols = {
        row["name"]
        for row in conn.execute(f"PRAGMA table_info({table})").fetchall()
    }
    for col_name, col_def in additions:
        if col_name not in cols:
            conn.execute(f"ALTER TABLE {table} ADD COLUMN {col_name} {col_def}")


def init_db():
    """Create all tables from schema.sql if they don't exist."""
    sql = SCHEMA_PATH.read_text(encoding="utf-8")
    with get_db() as conn:
        conn.executescript(sql)
        _ensure_columns(conn, "plant_diagnoses", [("result_json", "TEXT")])
        _ensure_columns(conn, "users", [("photo_path", "TEXT")])
        _ensure_columns(conn, "plantings", [("place_name", "TEXT DEFAULT ''")])
        _ensure_columns(conn, "checkpoints", [
            ("place_name", "TEXT DEFAULT ''"),
            ("distance_metres", "REAL"),
            ("verification_status", "TEXT DEFAULT 'VERIFIED'"),
            ("exif_lat", "REAL"),
            ("exif_lng", "REAL"),
            ("exif_distance_metres", "REAL"),
            ("uploaded_by", "INTEGER REFERENCES users(id)"),
            ("captured_at", "TEXT"),
        ])
        _ensure_columns(conn, "checkpoint_analyses", [
            ("same_tree", "TEXT"),
            ("same_tree_confidence", "INTEGER"),
            ("same_tree_reason", "TEXT DEFAULT ''"),
        ])


# ── Haversine distance ─────────────────────────────────────────────────────
def haversine_metres(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Return distance in metres between two GPS points."""
    R = 6_371_000  # Earth radius in metres
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi  = math.radians(lat2 - lat1)
    dlam  = math.radians(lng2 - lng1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlam / 2) ** 2
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def location_ok(planting_lat, planting_lng, photo_lat, photo_lng) -> bool:
    dist = haversine_metres(planting_lat, planting_lng, photo_lat, photo_lng)
    return dist <= LOCATION_CHECK_METRES
