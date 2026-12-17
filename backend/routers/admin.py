"""
Green Pledge – Admin router
Admin dashboard: stats, user management, demo controls.
"""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from database import get_db

router = APIRouter(prefix="/admin", tags=["admin"])


def require_admin(conn, admin_id: int):
    user = conn.execute(
        "SELECT role FROM users WHERE id=?", (admin_id,)
    ).fetchone()
    if not user or user["role"] != "admin":
        raise HTTPException(403, "Admin access required")


@router.get("/stats")
def admin_stats(admin_id: int):
    with get_db() as conn:
        require_admin(conn, admin_id)
        stats = {
            "users": conn.execute("SELECT COUNT(*) FROM users WHERE role='user'").fetchone()[0],
            "plantings": conn.execute("SELECT COUNT(*) FROM plantings").fetchone()[0],
            "completed": conn.execute("SELECT COUNT(*) FROM plantings WHERE status='completed'").fetchone()[0],
            "active": conn.execute("SELECT COUNT(*) FROM plantings WHERE status='active'").fetchone()[0],
            "flagged": conn.execute("SELECT COUNT(*) FROM plantings WHERE status='flagged'").fetchone()[0],
            "pending_vouchers": conn.execute("SELECT COUNT(*) FROM vouchers WHERE status='pending'").fetchone()[0],
            "approved_vouchers": conn.execute("SELECT COUNT(*) FROM vouchers WHERE status='approved'").fetchone()[0],
        }
    return stats


@router.get("/users")
def list_users(admin_id: int, limit: int = 50):
    with get_db() as conn:
        require_admin(conn, admin_id)
        rows = conn.execute(
            """
            SELECT u.id, u.name, u.phone, u.role, u.created_at,
                   d.name AS district,
                   COUNT(p.id) AS total_plantings,
                   SUM(CASE WHEN p.status='completed' THEN 1 ELSE 0 END) AS completed
            FROM users u
            LEFT JOIN districts d ON d.id=u.district_id
            LEFT JOIN plantings p ON p.user_id=u.id
            GROUP BY u.id
            ORDER BY completed DESC
            LIMIT ?
            """,
            (limit,)
        ).fetchall()
    return [dict(r) for r in rows]


class SlabUpdate(BaseModel):
    trees_needed: int
    rupees: int


@router.put("/slabs/{slab_id}")
def update_slab(slab_id: int, body: SlabUpdate, admin_id: int):
    with get_db() as conn:
        require_admin(conn, admin_id)
        conn.execute(
            "UPDATE reward_slabs SET trees_needed=?, rupees=? WHERE id=?",
            (body.trees_needed, body.rupees, slab_id)
        )
    return {"message": "Slab updated"}


@router.get("/flagged")
def flagged_plantings(admin_id: int):
    with get_db() as conn:
        require_admin(conn, admin_id)
        rows = conn.execute(
            """
            SELECT p.id, p.lat, p.lng, p.planted_at, p.status,
                   u.name AS user_name, u.phone,
                   s.name_en AS species,
                   d.name AS district
            FROM plantings p
            JOIN users u ON u.id=p.user_id
            JOIN species s ON s.id=p.species_id
            JOIN districts d ON d.id=p.district_id
            WHERE p.status='flagged'
            ORDER BY p.planted_at DESC
            """
        ).fetchall()
    return [dict(r) for r in rows]
