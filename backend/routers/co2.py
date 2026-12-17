"""
Green Pledge – CO2 router
Species-based CO2 absorption estimates.
"""

from fastapi import APIRouter
from database import get_db
from config import CO2_DISCLAIMER_EN, CO2_DISCLAIMER_TA

router = APIRouter(prefix="/co2", tags=["co2"])


@router.get("/user/{user_id}")
def user_co2(user_id: int):
    with get_db() as conn:
        row = conn.execute(
            """
            SELECT
              COUNT(p.id)              AS tree_count,
              ROUND(SUM(s.co2_kg_per_year), 2) AS co2_kg_per_year,
              GROUP_CONCAT(s.name_en, ',') AS species_list
            FROM plantings p
            JOIN species s ON s.id = p.species_id
            WHERE p.user_id = ? AND p.status = 'completed'
            """,
            (user_id,)
        ).fetchone()

        # Per-species breakdown
        breakdown = conn.execute(
            """
            SELECT
              s.name_en, s.name_ta,
              COUNT(p.id) AS count,
              ROUND(COUNT(p.id) * s.co2_kg_per_year, 2) AS total_co2
            FROM plantings p
            JOIN species s ON s.id = p.species_id
            WHERE p.user_id = ? AND p.status = 'completed'
            GROUP BY s.id
            ORDER BY total_co2 DESC
            """,
            (user_id,)
        ).fetchall()

    return {
        "tree_count":      row["tree_count"] or 0,
        "co2_kg_per_year": row["co2_kg_per_year"] or 0,
        "breakdown":       [dict(b) for b in breakdown],
        "disclaimer_en":   CO2_DISCLAIMER_EN,
        "disclaimer_ta":   CO2_DISCLAIMER_TA,
    }


@router.get("/state")
def state_co2():
    with get_db() as conn:
        row = conn.execute(
            """
            SELECT
              COUNT(p.id) AS total_trees,
              ROUND(SUM(s.co2_kg_per_year), 0) AS total_co2_kg
            FROM plantings p
            JOIN species s ON s.id = p.species_id
            WHERE p.status = 'completed'
            """
        ).fetchone()

        # Top species by CO2
        top_species = conn.execute(
            """
            SELECT
              s.name_en, s.name_ta,
              COUNT(p.id) AS trees_planted,
              ROUND(COUNT(p.id) * s.co2_kg_per_year, 0) AS co2_contribution
            FROM plantings p
            JOIN species s ON s.id = p.species_id
            WHERE p.status = 'completed'
            GROUP BY s.id
            ORDER BY co2_contribution DESC
            LIMIT 10
            """
        ).fetchall()

    return {
        "total_trees":   row["total_trees"] or 0,
        "total_co2_kg":  row["total_co2_kg"] or 0,
        "top_species":   [dict(s) for s in top_species],
        "disclaimer_en": CO2_DISCLAIMER_EN,
        "disclaimer_ta": CO2_DISCLAIMER_TA,
    }
