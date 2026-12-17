"""
Green Pledge – Leaderboard router
Uses SQL window functions (RANK) and GROUP BY for interview demonstration.
"""

from fastapi import APIRouter
from database import get_db

router = APIRouter(prefix="/leaderboard", tags=["leaderboard"])


@router.get("/top-planters")
def top_planters(limit: int = 10):
    """
    Top planters with DENSE_RANK() window function.
    Interview highlight SQL query.
    """
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT
              u.id,
              u.name,
              u.phone,
              u.photo_path,
              d.name  AS district,
              COUNT(p.id) AS trees_planted,
              ROUND(SUM(s.co2_kg_per_year), 1) AS co2_kg_per_year,
              DENSE_RANK() OVER (ORDER BY COUNT(p.id) DESC) AS rank
            FROM users u
            JOIN plantings p  ON p.user_id  = u.id AND p.status = 'completed'
            JOIN districts d  ON d.id       = u.district_id
            JOIN species s    ON s.id       = p.species_id
            GROUP BY u.id
            ORDER BY trees_planted DESC, u.name ASC
            LIMIT ?
            """,
            (limit,)
        ).fetchall()
    result = []
    for r in rows:
        item = dict(r)
        rel = (item.get("photo_path") or "").replace("\\", "/").lstrip("/")
        item["photo_url"] = f"/uploads/{rel}" if rel else None
        result.append(item)
    return result


@router.get("/top-districts")
def top_districts():
    """District-wise totals with GROUP BY – shown on map/chart."""
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT
              d.id,
              d.name,
              d.name_ta,
              COUNT(p.id) AS total_planted,
              SUM(CASE WHEN p.status = 'completed' THEN 1 ELSE 0 END) AS completed_trees,
              SUM(CASE WHEN p.status = 'completed' THEN 1 ELSE 0 END) AS total_trees,
              ROUND(
                COALESCE(SUM(CASE WHEN p.status = 'completed' THEN s.co2_kg_per_year ELSE 0 END), 0),
                1
              ) AS total_co2_kg
            FROM districts d
            LEFT JOIN users u     ON u.district_id = d.id
            LEFT JOIN plantings p ON p.user_id = u.id
            LEFT JOIN species s   ON s.id = p.species_id
            GROUP BY d.id
            ORDER BY total_trees DESC
            """
        ).fetchall()
    return [dict(r) for r in rows]


@router.get("/trees-over-time")
def trees_over_time():
    """Cumulative trees completed per day – for the time-series chart."""
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT
              DATE(planted_at) AS day,
              COUNT(*) AS trees_completed
            FROM plantings
            WHERE status = 'completed'
            GROUP BY DATE(planted_at)
            ORDER BY day
            """
        ).fetchall()
    return [dict(r) for r in rows]


@router.get("/summary")
def summary():
    """State-level totals for the hero banner."""
    with get_db() as conn:
        totals = conn.execute(
            """
            SELECT
              COUNT(*) AS total_plantings,
              SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) AS completed,
              SUM(CASE WHEN status='active'    THEN 1 ELSE 0 END) AS active
            FROM plantings
            """
        ).fetchone()
        user_count = conn.execute(
            "SELECT COUNT(*) AS n FROM users WHERE role='user'"
        ).fetchone()["n"]
        co2 = conn.execute(
            """
            SELECT ROUND(SUM(s.co2_kg_per_year), 0) AS total_co2
            FROM plantings p
            JOIN species s ON s.id = p.species_id
            WHERE p.status = 'completed'
            """
        ).fetchone()["total_co2"] or 0
    return {
        "total_plantings":  totals["total_plantings"],
        "completed_trees":  totals["completed"],
        "active_trees":     totals["active"],
        "total_planters":   user_count,
        "total_co2_kg":     co2,
    }
